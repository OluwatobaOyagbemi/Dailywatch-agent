/*
 * Daily Watch — creator picker.
 *
 * Type a name ("myles", "ted", "money") and pick from suggestions, or paste a channel link /
 * @handle. Picked creators show as removable tags with their real name. Creators that aren't
 * in the built-in list are checked against YouTube (via the helper) so typos are caught early.
 * Exposes window.DWPicker.create(opts) -> { el, input, handles(), problems() }.
 */
(function () {
  "use strict";

  var HANDLE_RE = /^[A-Za-z0-9._-]{3,30}$/;
  var MAX = 10;
  var lookups = {};   // handle(lowercase) -> Promise<{found,title}>
  var uid = 0;

  function parseHandle(raw) {
    var s = String(raw || "").trim();
    var m = s.match(/youtube\.com\/@([A-Za-z0-9._-]+)/i);
    if (m) s = m[1];
    s = s.replace(/^@/, "");
    return HANDLE_RE.test(s) ? s : null;
  }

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

  function lookup(handle, helperUrl) {
    var key = handle.toLowerCase();
    if (!lookups[key]) {
      lookups[key] = !helperUrl ? Promise.resolve({ found: null }) :
        fetch(helperUrl + "/channel?handle=" + encodeURIComponent(handle))
          .then(function (r) { return r.ok ? r.json() : { found: null }; })
          .catch(function () { return { found: null }; });
    }
    return lookups[key];
  }

  /** opts: { id, initial: [handles], helperUrl, onChange() } */
  function create(opts) {
    var C = window.DWCatalog;
    var listId = "picker-list-" + (++uid);
    var chips = [];   // { handle, label, status: "ok" | "checking" | "missing" | "unknown" }
    var active = -1, options = [];

    var tagsEl = h("span", { class: "picker__tags" });
    var input = h("input", {
      type: "text", id: opts.id, class: "picker__input", autocomplete: "off", autocapitalize: "off",
      autocorrect: "off", spellcheck: "false", role: "combobox", "aria-autocomplete": "list",
      "aria-expanded": "false", "aria-controls": listId, placeholder: "Type a name, e.g. Myles Munroe or TED"
    });
    var list = h("ul", { class: "picker__list", id: listId, role: "listbox", hidden: "hidden" });
    var box = h("div", { class: "picker" }, tagsEl, input);
    var el = h("div", { class: "picker__wrap" }, box, list);
    box.addEventListener("click", function (e) { if (e.target === box || e.target === tagsEl) input.focus(); });

    function changed() { if (opts.onChange) opts.onChange(); }

    function renderChips() {
      tagsEl.textContent = "";
      chips.forEach(function (c, i) {
        var remove = h("button", { type: "button", class: "picker__remove", "aria-label": "Remove " + c.label });
        remove.textContent = "×";
        remove.addEventListener("click", function () { chips.splice(i, 1); renderChips(); changed(); input.focus(); });
        var title = c.status === "missing" ? "@" + c.handle + " wasn't found on YouTube" : "@" + c.handle;
        tagsEl.appendChild(h("span", { class: "picker__tag picker__tag--" + c.status, title: title },
          c.status === "ok" ? h("span", { class: "picker__ok", "aria-hidden": "true", text: "✓" }) : null,
          h("span", { class: "picker__name", text: c.label }),
          c.status === "missing" ? h("span", { class: "picker__warn", text: "not found" }) : null,
          remove));
      });
      input.placeholder = chips.length ? (chips.length >= MAX ? "That's the maximum (10)" : "Add another") : "Type a name, e.g. Myles Munroe or TED";
      input.disabled = chips.length >= MAX;
    }

    function add(handle, knownLabel) {
      if (!handle || chips.length >= MAX) return;
      if (chips.some(function (c) { return c.handle.toLowerCase() === handle.toLowerCase(); })) return;
      var known = C && C.byHandle(handle);
      var chip = { handle: known ? known.handle : handle, label: knownLabel || (known ? known.name : "@" + handle), status: known ? "ok" : "checking" };
      chips.push(chip);
      renderChips(); changed();
      if (!known) {
        lookup(handle, opts.helperUrl).then(function (r) {
          if (chips.indexOf(chip) === -1) return;
          if (r.found === true) { chip.status = "ok"; chip.label = r.title || chip.label; chip.handle = r.handle || chip.handle; }
          else if (r.found === false) chip.status = "missing";
          else chip.status = "unknown";      // couldn't check (offline): keep it, the daily list will tell
          renderChips(); changed();
        });
      }
    }

    function close() {
      list.hidden = true; list.textContent = ""; options = []; active = -1;
      input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant");
    }

    function show() {
      var text = input.value.trim();
      var picked = chips.map(function (c) { return c.handle; });
      var found = C ? C.suggest(text, picked, 6) : [];
      options = found.map(function (c) { return { handle: c.handle, label: c.name, sub: "@" + c.handle }; });
      var typed = parseHandle(text);
      if (typed && !options.some(function (o) { return o.handle.toLowerCase() === typed.toLowerCase(); }) &&
          picked.map(function (p) { return p.toLowerCase(); }).indexOf(typed.toLowerCase()) === -1) {
        options.push({ handle: typed, label: "Add @" + typed, sub: "Check this channel on YouTube", custom: true });
      }
      list.textContent = "";
      if (!options.length || !text) { close(); return; }
      options.forEach(function (o, i) {
        var li = h("li", { class: "picker__option" + (i === active ? " is-active" : ""), role: "option", id: listId + "-" + i, "aria-selected": String(i === active) },
          h("span", { class: "picker__optname", text: o.label }), h("span", { class: "picker__optsub", text: o.sub }));
        li.addEventListener("mousedown", function (e) { e.preventDefault(); choose(i); });
        list.appendChild(li);
      });
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
      if (active >= 0) input.setAttribute("aria-activedescendant", listId + "-" + active); else input.removeAttribute("aria-activedescendant");
    }

    function choose(i) {
      var o = options[i];
      if (!o) return;
      add(o.handle, o.custom ? null : o.label);
      input.value = ""; close();
    }

    function commitTyped() {
      var parts = input.value.split(/[,\s]+/).filter(Boolean);
      var leftover = [];
      parts.forEach(function (p) { var hd = parseHandle(p); if (hd) add(hd); else leftover.push(p); });
      input.value = leftover.join(" ");
      close();
    }

    input.addEventListener("input", function () { active = -1; show(); });
    input.addEventListener("focus", show);
    input.addEventListener("blur", function () { setTimeout(close, 120); });
    input.addEventListener("paste", function () { setTimeout(function () { if (/[,\s]/.test(input.value.trim())) commitTyped(); }, 0); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" && options.length) { e.preventDefault(); active = (active + 1) % options.length; show(); }
      else if (e.key === "ArrowUp" && options.length) { e.preventDefault(); active = (active - 1 + options.length) % options.length; show(); }
      else if (e.key === "Enter") {
        if (!input.value.trim()) return;           // let the form submit
        e.preventDefault();
        if (active >= 0) choose(active); else if (options.length && !options[0].custom) choose(0); else commitTyped();
      }
      else if (e.key === "," ) { e.preventDefault(); commitTyped(); }
      else if (e.key === "Escape") close();
      else if (e.key === "Backspace" && !input.value && chips.length) { chips.pop(); renderChips(); changed(); }
    });

    (opts.initial || []).forEach(function (hd) { add(hd); });

    return {
      el: el,
      input: input,
      /** Picked handles plus anything still typed in the box (so nothing is lost on save). */
      handles: function () {
        var out = chips.map(function (c) { return c.handle; });
        input.value.split(/[,\s]+/).filter(Boolean).forEach(function (p) { var hd = parseHandle(p); if (hd) out.push(hd); });
        return out;
      },
      /** Plain-language problems, or "" when everything is fine. */
      problems: function () {
        var typedBad = input.value.split(/[,\s]+/).filter(Boolean).filter(function (p) { return !parseHandle(p); });
        if (typedBad.length) return "\"" + typedBad[0].slice(0, 40) + "\" isn't a YouTube channel. Pick from the suggestions, or paste a link like youtube.com/@TED.";
        var missing = chips.filter(function (c) { return c.status === "missing"; });
        if (missing.length) return "@" + missing[0].handle + " wasn't found on YouTube. Remove it or check the spelling.";
        return "";
      }
    };
  }

  window.DWPicker = { create: create };
})();
