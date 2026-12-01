// Daily Watch helper service (Cloudflare Worker).
//
// GET /session?creators=TED,marktilbury&q=public+speaking&age=60&min=4
//   -> { videos: [...], notices: [...] }
//
// Videos come from each creator's public RSS feed, which uses no API quota. The YouTube
// Data API (key kept as a Worker secret, never sent to browsers) is used only for:
//   - handle -> channel lookups (1 unit, cached for 30 days)
//   - video lengths, to drop Shorts (1 unit per 50 videos)
//   - a theme search of older videos when a creator has nothing recent on the theme
//     (100 units, cached for a day, at most MAX_SEARCHES per request)
// Responses are cached at the edge for an hour, so repeat visits cost nothing.

import {
  CHANNEL_ID_RE, ValidationError, keywordsOf, onThemeRecent, parseFeed, parseSessionParams,
  publicVideo, roundRobin, isoDurationToMinutes, cleanText, VIDEO_ID_RE,
  parseReminderParams, buildReminderIcs, parseHandle, titleKey,
} from "./lib.js";

const YT = "https://www.googleapis.com/youtube/v3";
const MAX_SEARCHES = 3;
const SESSION_TTL = 3600;          // 1 hour
const HANDLE_TTL = 30 * 86400;     // 30 days
const SEARCH_TTL = 86400;          // 1 day

class QuotaError extends Error {}

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, cors);

    const url = new URL(request.url);
    if (url.pathname === "/health") return json({ ok: true }, 200, cors);
    if (url.pathname === "/reminder.ics") return reminderFeed(url, env);
    if (url.pathname !== "/session" && url.pathname !== "/channel") return json({ error: "Not found." }, 404, cors);
    if (!env.YOUTUBE_API_KEY) return json({ error: "The helper isn't configured yet." }, 503, cors);
    if (url.pathname === "/channel") return channelInfo(url, env, ctx, cors);

    let params;
    try {
      params = parseSessionParams(url.searchParams);
    } catch (e) {
      if (e instanceof ValidationError) return json({ error: e.message }, 400, cors);
      throw e;
    }

    // Edge cache keyed on the normalised request, so the same plan shares one result for an hour.
    const cacheKey = new Request(`https://cache.dailywatch/session2?${new URLSearchParams({
      c: params.creators.map((c) => c.toLowerCase()).join(","), q: params.keywords.toLowerCase(),
      a: params.maxAgeDays, m: params.minMinutes, f: params.fill ? 1 : 0,
    })}`);
    const cache = caches.default;
    const hit = await cache.match(cacheKey);
    if (hit) return withHeaders(hit, { ...cors, "Cache-Control": "no-store" });

    try {
      const body = await buildSession(params, env, ctx);
      const res = json(body, 200, { "Cache-Control": `public, max-age=${SESSION_TTL}` });
      ctx.waitUntil(cache.put(cacheKey, res.clone()));
      return withHeaders(res, { ...cors, "Cache-Control": "no-store" });
    } catch (e) {
      // Never echo upstream errors: they can contain the API key in a URL.
      if (e instanceof QuotaError) return json({ error: "Daily video limit reached. Please try again tomorrow." }, 503, cors);
      return json({ error: "Couldn't load videos right now. Please try again in a minute." }, 502, cors);
    }
  },
};

async function buildSession(params, env, ctx) {
  const words = keywordsOf(params.keywords);
  const notices = [];
  const theme = params.keywords.length > 40 ? params.keywords.slice(0, 40) + "…" : params.keywords;
  const cutoff = Date.now() - params.maxAgeDays * 86400000;
  let searches = 0;

  // 1) channels and their public feeds (no API quota for feeds)
  const creators = await Promise.all(params.creators.map(async (handle) => {
    const channelId = await resolveHandle(handle, env, ctx).catch((e) => { if (e instanceof QuotaError) throw e; return null; });
    if (!channelId) return { handle, missing: true, feed: [] };
    const [feed, uploads] = await Promise.all([
      fetchFeed(channelId).catch(() => []),
      fetchUploads(channelId, env).catch((e) => { if (e instanceof QuotaError) throw e; return []; }),
    ]);
    // The free feed only lists the latest 15 uploads, which for music channels can all be Shorts.
    // The uploads list goes deeper (30 videos, 1 API unit); the feed still tells us which are Shorts.
    const byId = new Map();
    for (const v of uploads) byId.set(v.id, { ...v, fromFeed: false });
    for (const v of feed) byId.set(v.id, { ...(byId.get(v.id) || {}), ...v, fromFeed: true });
    const all = [...byId.values()].sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
    return { handle, channelId, feed: all };
  }));

  // 2) lengths for every feed video in one go, so each fallback below is judged on real, playable videos
  const details = {};
  const addDetails = async (vids) => {
    const ids = vids.map((v) => v.id).filter((id) => !(id in details));
    for (let i = 0; i < ids.length; i += 50) {
      Object.assign(details, await videoDetails(ids.slice(i, i + 50), env).catch((e) => { if (e instanceof QuotaError) throw e; return {}; }));
    }
  };
  await addDetails(creators.flatMap((c) => c.feed));
  const playable = (v) => {
    if (v.short) return false;                            // marked as a Short in the feed
    const d = details[v.id];
    if (!d) return false;
    v.minutes = d.minutes;
    v.embeddable = d.embeddable;
    // Videos the feed didn't cover could be Shorts (up to 3 min); most are under 2 min.
    const floor = v.fromFeed ? params.minMinutes : Math.max(params.minMinutes, 2);
    return d.minutes >= floor;                           // default 1 min: drops clips, keeps songs
  };

  // 3) per creator: recent on-theme -> older on-theme -> (optional) latest uploads
  const seen = new Set();
  const fresh = (list) => list.filter((v) => {
    const keys = [v.id, "t:" + titleKey(v.title)];
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  });
  const perCreator = [];
  for (const c of creators) {
    if (c.missing) { notices.push(`@${c.handle} wasn't found on YouTube. Check the name in Edit plan.`); continue; }
    let picks = onThemeRecent(c.feed, words, params.maxAgeDays).filter(playable);
    if (!picks.length) {
      picks = onThemeRecent(c.feed, words, 36500).filter(playable)
        .map((v) => ({ ...v, older: Date.parse(v.published) < cutoff }));
    }
    if (!picks.length && searches < MAX_SEARCHES) {
      searches += 1;
      const older = await searchOlder(c.channelId, params.keywords, env, ctx).catch(() => []);
      await addDetails(older);
      picks = older.filter(playable).map((v) => ({ ...v, older: Date.parse(v.published) < cutoff }));
    }
    if (!picks.length && params.fill) {
      picks = c.feed.filter(playable).slice(0, 3).map((v) => ({ ...v, latest: true }));
      if (picks.length) notices.push(`Nothing about "${theme}" from @${c.handle} lately, so their latest videos are included.`);
    }
    picks = fresh(picks);
    if (!picks.length) notices.push(`@${c.handle} has no recent full-length videos that fit "${theme}".`);
    perCreator.push(picks.slice(0, 6));
  }
  return { videos: roundRobin(perCreator).slice(0, 20).map(publicVideo), notices };
}

// Calendar feed for "Subscribe in Outlook" (fetched by calendar servers, so no CORS needed).
// The link always points at the configured site, never at a URL from the request.
function reminderFeed(url, env) {
  let params;
  try {
    params = parseReminderParams(url.searchParams);
  } catch (e) {
    if (e instanceof ValidationError) return new Response(e.message, { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    throw e;
  }
  const site = /^https:\/\/[A-Za-z0-9.-]+\/[A-Za-z0-9._~\/-]*$/.test(env.SITE_URL || "") ? env.SITE_URL : "https://oluwatobaoyagbemi.github.io/Dailywatch-agent/";
  return new Response(buildReminderIcs(params, site), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="daily-watch.ics"',
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// GET /channel?handle=TED -> { found, handle, title, thumb }. Lets the planner confirm a creator
// exists and show their real name. 1 API unit, cached for 30 days per handle.
async function channelInfo(url, env, ctx, cors) {
  const handle = parseHandle(url.searchParams.get("handle") || "");
  if (!handle) return json({ error: "That isn't a YouTube handle." }, 400, cors);
  try {
    const info = await cached(`channel/${handle.toLowerCase()}`, HANDLE_TTL, ctx, async () => {
      const data = await ytApi("channels", { part: "snippet", forHandle: handle }, env);
      const it = data?.items?.[0];
      if (!it || !CHANNEL_ID_RE.test(it.id || "")) return { found: false, handle };
      const thumb = it?.snippet?.thumbnails?.default?.url || "";
      return {
        found: true,
        handle: (it?.snippet?.customUrl || "@" + handle).replace(/^@/, ""),
        title: cleanText(decodeEntities(it?.snippet?.title), 80),
        thumb: /^https:\/\/yt3\.(ggpht|googleusercontent)\.com\//.test(thumb) ? thumb : "",
      };
    });
    return json(info, 200, { ...cors, "Cache-Control": "public, max-age=86400" });
  } catch (e) {
    if (e instanceof QuotaError) return json({ error: "Daily limit reached. Please try again tomorrow." }, 503, cors);
    return json({ error: "Couldn't check that creator right now." }, 502, cors);
  }
}

// ── upstream calls ─────────────────────────────────────────────────────────

async function cached(key, ttl, ctx, produce) {
  const req = new Request(`https://cache.dailywatch/${key}`);
  const hit = await caches.default.match(req);
  if (hit) return hit.json();
  const value = await produce();
  ctx.waitUntil(caches.default.put(req, new Response(JSON.stringify(value), {
    headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${ttl}` },
  })));
  return value;
}

async function ytApi(path, params, env) {
  const url = `${YT}/${path}?${new URLSearchParams({ ...params, key: env.YOUTUBE_API_KEY })}`;
  const r = await fetch(url);
  if (r.status === 403) {
    const body = await r.json().catch(() => ({}));
    const reason = body?.error?.errors?.[0]?.reason || "";
    if (reason === "quotaExceeded" || reason === "dailyLimitExceeded") throw new QuotaError();
  }
  if (!r.ok) throw new Error(`YouTube API ${r.status}`);
  return r.json();
}

async function resolveHandle(handle, env, ctx) {
  return cached(`handle/${handle.toLowerCase()}`, HANDLE_TTL, ctx, async () => {
    const data = await ytApi("channels", { part: "id", forHandle: handle }, env);
    const id = data?.items?.[0]?.id;
    return CHANNEL_ID_RE.test(id || "") ? id : null;
  });
}

async function fetchFeed(channelId) {
  const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, {
    cf: { cacheTtl: 1800, cacheEverything: true },
  });
  if (!r.ok) return [];
  return parseFeed(await r.text());
}

async function searchOlder(channelId, keywords, env, ctx) {
  return cached(`search2/${channelId}/${encodeURIComponent(keywords.toLowerCase())}`, SEARCH_TTL, ctx, async () => {
    const data = await ytApi("search", {
      part: "snippet", channelId, q: keywords, type: "video", order: "date", maxResults: "25",
      videoDuration: "medium",   // 4–20 min: skips Shorts, which crowd out songs on music channels
    }, env);
    return (data?.items || []).map((it) => ({
      id: it?.id?.videoId,
      title: cleanText(decodeEntities(it?.snippet?.title), 150) || "(untitled)",
      channel: cleanText(decodeEntities(it?.snippet?.channelTitle), 80),
      published: it?.snippet?.publishedAt || "",
      description: "",
    })).filter((v) => VIDEO_ID_RE.test(v.id || ""));
  });
}

async function fetchUploads(channelId, env) {
  // Every channel's uploads playlist is its ID with "UC" swapped for "UU".
  const data = await ytApi("playlistItems", { part: "snippet", playlistId: "UU" + channelId.slice(2), maxResults: "30" }, env);
  return (data?.items || []).map((it) => ({
    id: it?.snippet?.resourceId?.videoId,
    title: cleanText(decodeEntities(it?.snippet?.title), 150) || "(untitled)",
    channel: cleanText(decodeEntities(it?.snippet?.channelTitle), 80),
    published: it?.snippet?.publishedAt || "",
    description: cleanText(decodeEntities(it?.snippet?.description), 500),
  })).filter((v) => VIDEO_ID_RE.test(v.id || "") && Number.isFinite(Date.parse(v.published)));
}

async function videoDetails(ids, env) {
  const unique = [...new Set(ids)].slice(0, 50);
  if (!unique.length) return {};
  const data = await ytApi("videos", { part: "contentDetails,status", id: unique.join(",") }, env);
  const out = {};
  for (const it of data?.items || []) {
    if (!VIDEO_ID_RE.test(it?.id || "")) continue;
    out[it.id] = {
      minutes: isoDurationToMinutes(it?.contentDetails?.duration),
      embeddable: it?.status?.embeddable !== false,
    };
  }
  return out;
}

function decodeEntities(s) {
  return String(s || "").replace(/&(amp|lt|gt|quot|#39);/g, (m, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[e]);
}

// ── responses ──────────────────────────────────────────────────────────────

function corsHeaders(request, env) {
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const origin = request.headers.get("Origin") || "";
  const ok = allowed.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return ok ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET, OPTIONS", Vary: "Origin" } : { Vary: "Origin" };
}

function json(body, status, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff", ...headers },
  });
}

function withHeaders(res, headers) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(headers)) out.headers.set(k, v);
  return out;
}
