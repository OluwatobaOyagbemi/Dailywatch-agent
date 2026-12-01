/*
 * Daily Watch — share a weekly plan as a link.
 *
 * The plan travels in the part of the link after "#", which browsers never send to any
 * server. It's compressed when the browser supports it. Only the plan is included
 * (themes, creators, keywords, tasks and settings), never watch history or progress.
 * Opening a link checks it with the same rules as the planner before anything is shown.
 * Exposes window.DWShare for app.js.
 */
(function () {
  "use strict";

  var P = window.DWPlanner;
  var CODES = { monday: "mo", tuesday: "tu", wednesday: "we", thursday: "th", friday: "fr", saturday: "sa", sunday: "su" };
  var MAX_LINK_CHARS = 6000;
  var PREFIX = "#share=";

  function cap(s, n) {
    s = String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim();
    return s.slice(0, n);
  }

  // ── encoding ──────────────────────────────────────────────────────────────

  function toB64url(bytes) {
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function fromB64url(s) {
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function pipe(bytes, stream) {
    return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  var canZip = typeof CompressionStream === "function" && typeof DecompressionStream === "function";

  /** Compact form: day codes as keys, each day as [theme, "creator,creator", keywords, task]. */
  function pack(plan, meta) {
    var d = {};
    P.DAYS.forEach(function (day) {
      var x = plan.days[day];
      if (x) d[CODES[day]] = [x.theme, x.creators.join(","), x.keywords || "", x.task || ""];
    });
    return { v: 1, n: cap(meta && meta.name, 60), f: cap(meta && meta.from, 60), s: [plan.perDay, plan.budget, plan.fill ? 1 : 0], d: d };
  }

  function unpack(o) {
    if (!o || typeof o !== "object" || o.v !== 1 || !o.d || typeof o.d !== "object") return null;
    var s = Array.isArray(o.s) ? o.s : [];
    var raw = { perDay: s[0], budget: s[1], fill: s[2] !== 0, days: {} };
    P.DAYS.forEach(function (day) {
      var x = o.d[CODES[day]];
      if (!Array.isArray(x)) return;
      raw.days[day] = { theme: x[0], creators: String(x[1] || "").split(","), keywords: x[2], task: x[3] };
    });
    var plan = P.normalize(raw);      // same rules as the planner: handles, lengths, max creators
    if (!plan) return null;
    return { plan: plan, name: cap(o.n, 60), from: cap(o.f, 60) };
  }

  /** Returns a Promise of the full share link. */
  function link(plan, meta) {
    var json = new TextEncoder().encode(JSON.stringify(pack(plan, meta)));
    var base = location.origin + location.pathname;
    var make = canZip
      ? pipe(json, new CompressionStream("deflate-raw")).then(function (z) { return "1z" + toB64url(z); })
      : Promise.resolve("1j" + toB64url(json));
    return make.then(function (code) { return base + PREFIX + code; });
  }

  /** Returns a Promise of {plan, name, from} or null if the link is missing, too long or invalid. */
  function read(hash) {
    if (!hash || hash.indexOf(PREFIX) !== 0) return Promise.resolve(null);
    var code = hash.slice(PREFIX.length);
    if (code.length > MAX_LINK_CHARS || !/^1[zj][A-Za-z0-9_-]+$/.test(code)) return Promise.resolve(null);
    var bytes;
    try { bytes = fromB64url(code.slice(2)); } catch (e) { return Promise.resolve(null); }
    var json = code[1] === "z"
      ? (canZip ? pipe(bytes, new DecompressionStream("deflate-raw")) : Promise.reject(new Error("unsupported")))
      : Promise.resolve(bytes);
    return json.then(function (b) {
      if (b.length > 20000) return null;
      return unpack(JSON.parse(new TextDecoder().decode(b)));
    }).catch(function () { return null; });
  }

  // ── small DOM helper ──────────────────────────────────────────────────────

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "text") el.textContent = attrs[k];
      else if (k === "class") el.className = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) el.appendChild(arguments[i]);
    return el;
  }
  function titleCase(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  // ── share panel ───────────────────────────────────────────────────────────

  var lastFocus = null;

  function openDialog(plan) {
    var meta = {};
    try { meta = JSON.parse(localStorage.getItem("dw:share-meta") || "{}") || {}; } catch (e) { meta = {}; }

    var name = h("input", { type: "text", id: "share-name", maxlength: "60", placeholder: "e.g. Faith & Growth week" });
    var from = h("input", { type: "text", id: "share-from", maxlength: "60", placeholder: "e.g. RCCG Youth, or your name" });
    name.value = meta.name || ""; from.value = meta.from || "";
    var out = h("input", { type: "text", id: "share-link", readonly: "readonly", "aria-label": "Share link" });
    var copy = h("button", { class: "btn btn--primary btn--sm", type: "button", text: "Copy link" });
    var wa = h("a", { class: "btn btn--outline btn--sm", target: "_blank", rel: "noopener noreferrer", text: "WhatsApp" });
    var native = navigator.share ? h("button", { class: "btn btn--outline btn--sm", type: "button", text: "Share…" }) : null;
    var close = h("button", { class: "icon-btn share__close", type: "button", "aria-label": "Close" });
    close.textContent = "×";

    function message(url) {
      var label = cap(name.value, 60) ? "\"" + cap(name.value, 60) + "\"" : "my weekly plan";
      return "Here's " + label + " on Daily Watch: a short list of videos for each day, then you're done. Tap to use it: " + url;
    }
    function update() {
      try { localStorage.setItem("dw:share-meta", JSON.stringify({ name: cap(name.value, 60), from: cap(from.value, 60) })); } catch (e) { /* ok */ }
      return link(plan, { name: name.value, from: from.value }).then(function (url) {
        out.value = url;
        wa.href = "https://wa.me/?text=" + encodeURIComponent(message(url));
        return url;
      });
    }
    var timer = null;
    [name, from].forEach(function (el) { el.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(update, 250); }); });

    copy.addEventListener("click", function () {
      update().then(function (url) {
        var done = function () { copy.textContent = "Copied"; setTimeout(function () { copy.textContent = "Copy link"; }, 2000); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { out.select(); });
        else out.select();
      });
    });
    if (native) native.addEventListener("click", function () {
      update().then(function (url) {
        navigator.share({ title: "Daily Watch plan", text: message(url).replace(url, "").trim(), url: url }).catch(function () { /* cancelled */ });
      });
    });
    out.addEventListener("focus", function () { out.select(); });

    var panel = h("div", { class: "share__panel", role: "dialog", "aria-modal": "true", "aria-labelledby": "share-title" },
      h("div", { class: "share__head" }, h("h2", { class: "share__title", id: "share-title", text: "Share your plan" }), close),
      h("p", { class: "share__lead", text: "Anyone with the link can see your week and use it as their own plan. Your progress and watch history aren't included." }),
      h("div", { class: "pf" }, h("label", { class: "pf__label", for: "share-name", text: "Plan name (optional)" }), name),
      h("div", { class: "pf" }, h("label", { class: "pf__label", for: "share-from", text: "From (optional)" }), from),
      h("div", { class: "pf" }, h("label", { class: "pf__label", for: "share-link", text: "Link" }), out),
      h("div", { class: "reminder__actions" }, copy, wa, native));
    var overlay = h("div", { class: "share", id: "share-dialog" }, panel);

    function dismiss() {
      overlay.remove();
      document.removeEventListener("keydown", onKey);
      if (lastFocus) lastFocus.focus();
    }
    function onKey(e) { if (e.key === "Escape") dismiss(); }
    close.addEventListener("click", dismiss);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) dismiss(); });
    document.addEventListener("keydown", onKey);

    lastFocus = document.activeElement;
    document.body.appendChild(overlay);
    update();
    name.focus();
  }

  // ── preview of a shared plan ──────────────────────────────────────────────

  /** opts: { onUse(plan), onCustomize(plan), onCancel() } */
  function renderPreview(root, shared, opts) {
    root.textContent = "";
    var plan = shared.plan;
    var days = h("ol", { class: "shared__days" });
    P.DAYS.forEach(function (d) {
      var x = plan.days[d];
      days.appendChild(h("li", { class: "shared__day" + (x ? "" : " shared__day--rest") },
        h("span", { class: "shared__dayname", text: titleCase(d) }),
        h("span", { class: "shared__detail" },
          h("span", { class: "shared__theme", text: x ? x.theme : "Rest day" }),
          x ? h("span", { class: "shared__creators", text: x.creators.map(function (c) { return "@" + c; }).join(" · ") }) : null,
          x && x.task ? h("span", { class: "shared__task", text: "Try this: " + x.task }) : null)));
    });

    var hasOwn = !!P.load();
    var use = h("button", { class: "btn btn--primary", type: "button", text: "Use this plan" });
    var custom = h("button", { class: "btn btn--outline", type: "button", text: "Customise first" });
    var cancel = h("button", { class: "link-btn", type: "button", text: hasOwn ? "Keep my current plan" : "Not now" });
    use.addEventListener("click", function () {
      if (hasOwn && !window.confirm("Replace your current plan with this one?")) return;
      opts.onUse(plan);
    });
    custom.addEventListener("click", function () { opts.onCustomize(plan); });
    cancel.addEventListener("click", opts.onCancel);

    root.appendChild(h("section", { class: "planner__intro" },
      h("p", { class: "planner__eyebrow", text: "Shared plan" }),
      h("h1", { class: "planner__title", text: shared.name || "A weekly plan was shared with you" }),
      shared.from ? h("p", { class: "shared__from", text: "From " + shared.from }) : null,
      h("p", { class: "planner__lead", text: "Daily Watch gives you a short list of videos for each day's theme, only from the creators in the plan. Watch them, try the small task, and you're done. No feed, no autoplay." })));
    root.appendChild(h("div", { class: "shared__card" }, days));
    root.appendChild(h("div", { class: "planner__actions" }, use, custom, cancel));
    root.appendChild(h("p", { class: "planner__privacy", text: "No account needed. The plan is saved only in this browser, and you can change it anytime." }));
    root.appendChild(h("p", { class: "shared__made" },
      document.createTextNode("Made with "),
      h("a", { href: location.origin + location.pathname + "#plan", text: "Daily Watch" }),
      document.createTextNode(". Plan your own week of learning in a minute.")));
    use.focus();
  }

  window.DWShare = { link: link, read: read, openDialog: openDialog, renderPreview: renderPreview, PREFIX: PREFIX };
})();
