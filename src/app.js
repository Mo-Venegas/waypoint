/* Waypoint: a wall for ideas. Data lives in a store (the artifact database inside Claude,
   or this browser's storage when run from a folder). This file holds no project data. */
(function () {
"use strict";

/* ---------- state ---------- */
var LS = "waypoint:v1";
/* v8.8 (the owner, Dec 2: "lean more toward the sharpness of the original"): the default look is Night terminal. */
var LOOK = "terminal.night.periwinkle";
var COLS = ["cards", "pages", "notes", "log", "meta"];
var S = { cards: {}, pages: {}, notes: {}, log: {}, meta: {} };
var st = { mode: "boot", ready: false, slow: false, seeding: "", fail: "", note: "", downloads: null, themed: false };
var U = { view: "wall", group: "", q: "", off: {}, nkind: "", ninbox: false, ndone: false, exp: "", nbt: "", nbc: "", nbpop: false };
var P = null, undo = [], db = null, loaded = {}, confirmed = {}, chains = {}, toastT = 0;
/* Design = a look, a background and an accent, kept as "look.background.accent". */
var STYLES = [["chart", "Chart"], ["blueprint", "Blueprint"], ["terminal", "Terminal"], ["glow", "Glow"], ["print", "Print"]];
var BASES = [["night", "Night", "#0f111a"], ["navy", "Navy", "#0c2a4d"], ["pine", "Pine black", "#070a08"], ["ember", "Ember", "#141011"], ["slate", "Slate", "#111315"], ["plum", "Plum", "#15101a"], ["paper", "Paper", "#f4f1ea"]];
var ACCENTS = [["periwinkle", "Periwinkle", "#a9b4ff"], ["gold", "Gold", "#ffd866"], ["green", "Green", "#6dff9c"], ["orange", "Orange", "#ff9a62"], ["rose", "Rose", "#ff8fa8"], ["teal", "Teal", "#5fd9d0"], ["sky", "Sky", "#7cc4ff"]];
var PRESETS = [["Night chart", "chart.night.periwinkle"], ["Blueprint", "blueprint.navy.gold"], ["Terminal", "terminal.pine.green"], ["Ember", "glow.ember.orange"], ["Paper", "print.paper.sky"],
  ["Night terminal", "terminal.night.periwinkle"], ["Ember terminal", "terminal.ember.orange"], ["Amber console", "terminal.slate.gold"], ["Plum glow", "glow.plum.rose"], ["Slate blueprint", "blueprint.slate.teal"]];
var LEGACY = { night: "chart.night.periwinkle", blueprint: "blueprint.navy.gold", terminal: "terminal.pine.green", ember: "glow.ember.orange", paper: "print.paper.sky" };
function design(v) {
  var p = String(LEGACY[v] || v || "").split(".");
  function ok(list, x, d) { return list.some(function (i) { return i[0] === x; }) ? x : d; }
  return { style: ok(STYLES, p[0], "chart"), base: ok(BASES, p[1], "night"), accent: ok(ACCENTS, p[2], "periwinkle") };
}
function designKey(d) { return d.style + "." + d.base + "." + d.accent; }
function curDesign() { var r = document.documentElement; return design([r.getAttribute("data-style"), r.getAttribute("data-base"), r.getAttribute("data-accent")].join(".")); }
var VIEWS = [["wall", "Wall"], ["list", "List"], ["notes", "Notes"]];
var KINDS = ["review", "note", "idea", "question", "decision", "debt"];
var TEMPLATES = {
  blank: ["Blank", ""],
  brief: ["Brief", "## What it is\n\n## Why it matters\n\n## Done looks like\n\n## Out of scope\n"],
  pitch: ["Pitch", "## Problem\n\n## Appetite\nHow much time is this worth?\n\n## Solution\n\n## Rabbit holes\n\n## No-gos\n"],
  decisions: ["Decision log", "## Decisions\n\n- YYYY-MM-DD: what was decided, and why\n"],
  session: ["Session notes", "## What we did\n\n## What is left\n\n## Next step\n"]
};

/* ---------- helpers ---------- */
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
function now() { return new Date().toISOString(); }
function today() { return now().slice(0, 10); }
function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function slug(s) { s = String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32); return s || "card"; }
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } }
function W() { return S.meta.main || null; }
function daysAgo(iso) { if (!iso) return null; var d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5); return isNaN(d) ? null : d; }
function rel(iso) { var d = daysAgo(iso); if (d == null) return ""; return d <= 0 ? "today" : d === 1 ? "yesterday" : d < 60 ? d + "d ago" : Math.round(d / 30) + "mo ago"; }
function dimById(id) { return (W().dims || []).filter(function (d) { return d.id === id; })[0]; }
function primary() { return W().dims[0] || { id: "_", label: "Lane", opts: [] }; }
function optOf(dim, id) { return dim ? dim.opts.filter(function (o) { return o.id === id; })[0] : null; }
function cv(c, dimId) { return (c.dims || {})[dimId] || ""; }
function allCards(withArchived) {
  return Object.keys(S.cards).map(function (id) { return Object.assign({ id: id }, S.cards[id]); })
    .filter(function (c) { return withArchived || !c.archived; })
    .sort(function (a, b) { return (a.order || 0) - (b.order || 0) || String(a.n).localeCompare(String(b.n)); });
}
function pagesOf(cid) {
  return Object.keys(S.pages).filter(function (k) { return S.pages[k].card === cid; })
    .map(function (k) { return Object.assign({ id: k }, S.pages[k]); }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
}
function allNotes() {
  return Object.keys(S.notes).map(function (k) { return Object.assign({ id: k }, S.notes[k]); })
    .sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
}
function notesOf(cid) { return allNotes().filter(function (n) { return (n.card || "") === cid; }); }
function touched(c) {
  var t = c.updated || c.created || "";
  notesOf(c.id).forEach(function (n) { if (n.at > t) t = n.at; });
  pagesOf(c.id).forEach(function (p) { if (p.updated > t) t = p.updated; });
  return t;
}
function isRest(c) { var o = optOf(primary(), cv(c, primary().id)); return !!(o && o.rest); }
function who(by) { return by === "claude" ? "Claude" : ((W() && W().settings.owner) || "me"); }
function setPath(o, path, v) { var ks = path.split("."), i; for (i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = v; }

/* Tiny markdown: headings, lists, bold, italic, code, fenced code, quotes, rules, http links. */
function inl(s) {
  s = esc(s);
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>");
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  return s;
}
function md(src) {
  var out = [], para = [], list = [], code = null;
  function fp() { if (para.length) { out.push("<p>" + inl(para.join(" ")) + "</p>"); para = []; } }
  function fl() { if (list.length) { out.push("<ul>" + list.map(function (x) { return "<li>" + inl(x) + "</li>"; }).join("") + "</ul>"); list = []; } }
  String(src || "").split("\n").forEach(function (line) {
    if (code) { if (/^```/.test(line)) { out.push("<pre>" + esc(code.join("\n")) + "</pre>"); code = null; } else code.push(line); return; }
    if (/^```/.test(line)) { fp(); fl(); code = []; return; }
    var m = line.match(/^(#{1,3}) (.*)$/);
    if (m) { fp(); fl(); out.push("<h" + m[1].length + ">" + inl(m[2]) + "</h" + m[1].length + ">"); return; }
    if (/^---+\s*$/.test(line)) { fp(); fl(); out.push("<hr>"); return; }
    m = line.match(/^> ?(.*)$/);
    if (m) { fp(); fl(); out.push("<blockquote>" + inl(m[1]) + "</blockquote>"); return; }
    m = line.match(/^\s*(?:-|\d+\.) (.*)$/);
    if (m) { fp(); list.push(m[1]); return; }
    if (!line.trim()) { fp(); fl(); return; }
    if (list.length) { list[list.length - 1] += " " + line.trim(); return; }
    para.push(line.trim());
  });
  if (code) out.push("<pre>" + esc(code.join("\n")) + "</pre>");
  fp(); fl();
  return out.join("");
}

/* ---------- store: Claude's artifact database, or this browser ---------- */
function chainW(key, fn) { var p = (chains[key] || Promise.resolve()).then(fn, fn); chains[key] = p.catch(function () {}); return p; }
function saveLocal() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { /* storage unavailable */ } }
function put(c, id, d) { if (db) return chainW(c + "/" + id, function () { return db.doc(c + "/" + id).set(d); }); saveLocal(); return Promise.resolve(); }
function del(c, id) { if (db) return chainW(c + "/" + id, function () { return db.doc(c + "/" + id).delete(); }); saveLocal(); return Promise.resolve(); }

/* One user action = one commit. It keeps the card index in step, records an undo, saves, and redraws. */
function commit(label, ops, noUndo) {
  var cardsTouched = ops.some(function (o) { return o.c === "cards"; });
  if (cardsTouched) {
    var next = {};
    Object.keys(S.cards).forEach(function (k) { next[k] = S.cards[k]; });
    ops.forEach(function (o) { if (o.c === "cards") { if (o.d === null) delete next[o.id]; else next[o.id] = o.d; } });
    var idx = {};
    Object.keys(next).forEach(function (k) { if (!next[k].archived) idx[k] = next[k].n; });
    if (JSON.stringify(idx) !== JSON.stringify((S.meta.index || {}).cards || {})) ops.push({ c: "meta", id: "index", d: { cards: idx } });
  }
  var inv = ops.map(function (o) { var prev = S[o.c][o.id]; return { c: o.c, id: o.id, d: prev ? clone(prev) : null }; });
  ops.forEach(function (o) {
    var t = Object.assign({}, S[o.c]);
    if (o.d === null) delete t[o.id]; else t[o.id] = o.d;
    S[o.c] = t;
  });
  if (!noUndo) { undo.push({ label: label, inv: inv }); if (undo.length > 20) undo.shift(); }
  Promise.all(ops.map(function (o) { return o.d === null ? del(o.c, o.id) : put(o.c, o.id, o.d); }))
    .catch(function (e) { toast("Couldn't save (" + ((e && e.code) || "error") + "). Your change may not be kept."); });
  render();
  if (label) toast(label, !noUndo);
}
function saveCard(id, patch, label, noUndo) {
  var c = Object.assign(clone(S.cards[id]) || {}, patch, { updated: now() });
  commit(label, [{ c: "cards", id: id, d: c }], noUndo);
}
function saveWs(patch, label) { commit(label, [{ c: "meta", id: "main", d: Object.assign(clone(W()), patch) }], true); }

function blankSeed() {
  var t = now();
  return { meta: { main: { app: "waypoint", v: 1, name: "My planner", tagline: "Everything in flight.", reviewedAt: "",
    dims: [{ id: "h", label: "Horizon", opts: [
      { id: "now", label: "Now", d: "In progress.", c: "#6fcf97" }, { id: "next", label: "Next", d: "Up soon.", c: "#8fa2ff" },
      { id: "later", label: "Later", d: "Under consideration.", c: "#e8c06a" }, { id: "someday", label: "Someday", d: "No commitment.", c: "#8b8fa3", rest: true }] },
    { id: "size", label: "Appetite", opts: [{ id: "small", label: "Small", d: "A sitting or two.", days: 3 }, { id: "medium", label: "Medium", d: "A few weeks.", days: 21 }, { id: "large", label: "Large", d: "Open-ended." }] }],
    threads: [], settings: { owner: "", focusLimit: 3, staleDays: 30, theme: LOOK, density: "m", link: "", preamble: "" } }, index: { cards: {} } },
    cards: {}, pages: {}, notes: {}, log: { "l-start": { text: "Planner created.", by: "me", at: t } } };
}
/* Import merges by id and never deletes. meta/main is written last so a half-finished setup is retried. */
function importData(data, progress) {
  var jobs = [];
  ["cards", "pages", "notes", "log"].forEach(function (c) {
    Object.keys(data[c] || {}).forEach(function (id) { jobs.push([c, id, data[c][id]]); });
  });
  var merged = Object.assign({}, S.cards, data.cards || {}), idx = {};
  Object.keys(merged).forEach(function (k) { if (!merged[k].archived) idx[k] = merged[k].n; });
  var tail = [["meta", "index", { cards: idx }]];
  if (data.meta && data.meta.main) tail.push(["meta", "main", data.meta.main]);
  var total = jobs.length + tail.length, done = 0;
  function one(j) {
    var t = Object.assign({}, S[j[0]]); t[j[1]] = j[2]; S[j[0]] = t;
    return put(j[0], j[1], j[2]).then(function () { done++; if (progress) progress(done, total); });
  }
  function pool(list, n) {
    var i = 0;
    function worker() { if (i >= list.length) return Promise.resolve(); return one(list[i++]).then(worker); }
    var ws = []; while (n--) ws.push(worker());
    return Promise.all(ws);
  }
  return pool(jobs, db ? 3 : 1).then(function () { return pool(tail, 1); });
}
function exportData() { return { app: "waypoint", v: 1, exported: now(), meta: clone(S.meta), cards: clone(S.cards), pages: clone(S.pages), notes: clone(S.notes), log: clone(S.log) }; }
function seedFromFile() {
  if (st.seeding) return;
  st.seeding = "Setting up your planner…"; renderMain();
  fetch("seed.json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (sd) {
    if (!sd || !sd.meta || !sd.meta.main) sd = blankSeed();
    return importData(sd, function (i, n) { st.seeding = "Setting up your planner: " + i + " of " + n; renderMain(); });
  }).then(function () { st.seeding = ""; onData(); }, function (e) {
    st.seeding = ""; st.fail = "Setup stopped partway (" + ((e && e.code) || "error") + "). Reload the page to continue."; renderMain();
  });
}
function onData() {
  if (!S.meta.main) {
    if (st.seeding) return;
    if (!db) { seedFromFile(); return; }
    /* Ask the store directly before filling an empty database, so a cached empty view never triggers setup. */
    if (st.asking) return; st.asking = true;
    db.doc("meta/main").get().then(function (snap) {
      st.asking = false;
      if (S.meta.main) return;
      if (snap.exists) { refill(); return; }
      if (snap.metadata && snap.metadata.fromCache) { setTimeout(onData, 2500); return; }
      seedFromFile();
    }, function () { st.asking = false; setTimeout(onData, 4000); });
    return;
  }
  st.ready = true; st.slow = false;
  if (!st.themed) { st.themed = true; var s = W().settings || {}; applyTheme(lsGet("wp_theme") || s.theme || LOOK, lsGet("wp_density") || s.density || "m", true); }
  render();
}
/* Fallback: read every collection once, in case live updates are slow to arrive. */
function refill() {
  Promise.all(COLS.map(function (c) { return db.collection(c).get().then(function (snap) { var o = {}; snap.docs.forEach(function (d) { if (d.exists) o[d.id] = d.data(); }); if (Object.keys(o).length) S[c] = o; }); }))
    .then(function () { if (S.meta.main) onData(); }, function () {});
}
function startLocal(note) {
  st.mode = "local"; st.note = note || "";
  try { var raw = JSON.parse(localStorage.getItem(LS) || "null"); if (raw && raw.meta) COLS.forEach(function (c) { S[c] = raw[c] || {}; }); } catch (e) { /* start empty */ }
  onData();
}
function subscribe() {
  COLS.forEach(function (c) {
    db.collection(c).onSnapshot(function (snap) {
      var o = {};
      snap.docs.forEach(function (d) { if (d.exists) o[d.id] = d.data(); });
      S[c] = o; loaded[c] = true; confirmed[c] = !snap.metadata.fromCache;
      if (COLS.every(function (k) { return loaded[k]; })) onData();
    }, function (e) { st.fail = "The saved data stopped answering (" + ((e && e.code) || "error") + "). Reload to reconnect."; renderBanner(); });
  });
}
function boot() {
  applyTheme(lsGet("wp_theme") || LOOK, lsGet("wp_density") || "m", true);
  renderChrome(); renderMain();
  if (window.claude && typeof window.claude.use === "function") {
    st.mode = "connecting";
    setTimeout(function () { if (!st.ready && !st.seeding) { st.slow = true; renderBanner(); } }, 10000);
    window.claude.use("db").then(function (d) {
      if (!d) { startLocal("This view can't reach the planner's saved data, so it shows a copy kept in this browser. Changes made here stay here."); return; }
      db = d; st.mode = "cloud"; subscribe();
      window.claude.use("downloads").then(function (x) { st.downloads = x; }, function () {});
    }, function () { startLocal("This view can't reach the planner's saved data, so it shows a copy kept in this browser."); });
  } else startLocal("");
}

/* ---------- small actions ---------- */
function toast(msg, canUndo) {
  $("toastmsg").textContent = msg; $("toastundo").style.display = canUndo ? "" : "none";
  $("toast").classList.add("on"); clearTimeout(toastT);
  toastT = setTimeout(function () { $("toast").classList.remove("on"); }, canUndo ? 5000 : 1900);
}
function copyText(txt, label) {
  function fb() {
    var ta = document.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand("copy"); } catch (e) { /* blocked */ }
    document.body.removeChild(ta); toast(ok ? label + " copied" : "Copy was blocked by the browser");
  }
  try { if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(function () { toast(label + " copied"); }, fb); else fb(); } catch (e) { fb(); }
}
function saveFile(name, text) {
  if (st.downloads) {
    st.downloads.save({ filename: name, data: text }).then(function () { toast("Saved " + name); }, function (e) {
      if (e && e.code === "declined") return;
      copyText(text, "Saving isn't available here, so the text was");
    });
  } else if (!window.claude) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a); toast("Saved " + name);
  } else copyText(text, "Saving isn't available here, so the text was");
}
function applyTheme(skin, density, quiet) {
  var r = document.documentElement;
  var d = design(skin); skin = designKey(d);
  r.setAttribute("data-style", d.style); r.setAttribute("data-base", d.base); r.setAttribute("data-accent", d.accent); r.setAttribute("data-density", density);
  /* Only a viewer's own pick is kept in this browser. Loading (quiet) used to store the default here,
     which then hid the planner's saved Design from every new browser (v8.8). */
  if (quiet) return;
  lsSet("wp_theme", skin); lsSet("wp_density", density);
  if (W()) { var s = Object.assign({}, W().settings, { theme: skin, density: density }); saveWs({ settings: s }, null); }
}
function addNote(card, text, kind, extra) {
  text = String(text || "").trim(); if (!text) return;
  var d = { card: card || "", text: text, kind: kind || "note", by: "me", at: now(), done: false };
  Object.keys(extra || {}).forEach(function (k) { d[k] = extra[k]; });
  commit(kind === "review" ? "Noted for the next chat" : card ? "Note added" : "Captured", [{ c: "notes", id: uid("n"), d: d }]);
}
function logLine(text) { return { c: "log", id: uid("l"), d: { text: text, by: "me", at: now() } }; }
function newCardId(name) { var b = slug(name), id = b, i = 2; while (S.cards[id]) id = b + "-" + (i++); return id; }

/* ---------- handoff: one document that carries a whole card ---------- */
function handoffMD(id) {
  var c = S.cards[id], w = W(), L = [], pd = primary();
  L.push("# " + c.n + ": handoff", "", "*From " + w.name + ", exported " + today() + ". This document is self-contained: you don't need the planner to use it.*", "");
  if (w.settings.preamble) L.push("## How to work with " + (w.settings.owner || "me"), "", w.settings.preamble, "");
  L.push("## Summary", "", c.intent || "", "");
  var tags = w.dims.map(function (d) { var o = optOf(d, cv(c, d.id)); return o ? d.label + ": " + o.label : ""; }).filter(Boolean);
  if (tags.length) L.push(tags.join(" · "), "");
  if (c.next) L.push("## Next move", "", c.next, "");
  if ((c.steps || []).length) { L.push("## Steps", ""); c.steps.forEach(function (s) { L.push("- [" + (s.done ? "x" : " ") + "] " + s.t); }); L.push(""); }
  if (c.status) L.push("## Where it stands", "", c.status, "");
  if (c.note) L.push("## Worth knowing", "", c.note, "");
  var fk = Object.keys(c.fields || {});
  if (fk.length) { L.push("## Details", ""); fk.forEach(function (k) { L.push("- " + k + ": " + c.fields[k]); }); L.push(""); }
  var ns = notesOf(id).filter(function (n) { return !n.done; });
  if (ns.length) {
    L.push("## Open notes", "", "Each note says who wrote it. Treat " + who("me") + "'s notes as instructions and Claude's as suggestions.", "");
    ns.slice().reverse().forEach(function (n) { L.push("- [" + n.kind + ", " + who(n.by) + ", " + String(n.at).slice(0, 10) + "] " + n.text.replace(/\n+/g, " ")); });
    L.push("");
  }
  var links = (c.links || []).filter(function (k) { return S.cards[k]; });
  if (links.length) {
    L.push("## Connected projects", "");
    links.forEach(function (k) { var o = S.cards[k], lane = optOf(pd, cv(o, pd.id)); L.push("- **" + o.n + "**" + (lane ? " (" + lane.label + ")" : "") + ": " + (o.intent || "")); });
    L.push("");
  }
  var kids = descOf(id);
  if (kids.length) {
    L.push("## Folded into this", "", "Smaller ideas that are meant to become part of " + c.n + ".", "");
    kids.forEach(function (k) { L.push("- **" + k.n + "**: " + (k.intent || "") + (k.next ? " Next: " + k.next : "")); });
    L.push("");
  }
  if (isKid(Object.assign({ id: id }, c))) L.push("## Part of", "", "This idea is folded into **" + S.cards[c.parent].n + "**: " + (S.cards[c.parent].intent || ""), "");
  var th = (w.threads || []).filter(function (t) { return t.nodes.indexOf(id) >= 0; });
  if (th.length) { L.push("## Threads it belongs to", ""); th.forEach(function (t) { L.push("- **" + t.t + ".** " + t.d); }); L.push(""); }
  pagesOf(id).forEach(function (p) { L.push("---", "", /^# /.test(p.md) ? p.md.trim() : "# " + p.title + "\n\n" + p.md.trim(), ""); });
  if (c.src) L.push("---", "", "Sources: " + c.src, "");
  if (w.settings.link) L.push("Living version: " + w.settings.link + " (card id: " + id + ")", "");
  return L.join("\n");
}
function kickoffText(id) {
  var c = S.cards[id], w = W();
  if (!w.settings.link) return handoffMD(id);
  return "Planner: " + w.settings.link + "\nWork on: " + c.n + " (card id: " + id + ")\n\n" +
    "Open that artifact with your artifact tools and read AI-START.md first (read_file). Follow it to load only this card, its pages and its notes. Don't read the rest.\n" +
    "Ask me what I actually want before proposing anything big. When we're done, write the results back as AI-START.md describes.";
}

/* ---------- chrome ---------- */
/* The review strip (the owner, Nov 20): pinned under the header. Notes of kind "review" are things the owner wants the next chat to look at;
   a chat that handles one marks it done and answers with a note of its own. */
/* The notes bar (the owner, Nov 20): where Find used to be. Type a note for the next chat, pick what it's about, Add.
   The expand button opens a taller box with the open notes for whatever is picked. */
function reviewOpen(card) { return allNotes().filter(function (n) { return n.kind === "review" && !n.done && (card === undefined || (n.card || "") === card); }); }
function notesFor(card) {
  var r = reviewOpen(card);
  return card ? r.concat(notesOf(card).filter(function (n) { return !n.done && n.kind !== "review"; })) : r;
}
function refLine(n) { var t = n.ref && S.notes[n.ref]; return t ? '<span class="rf">On: ' + esc(t.text.length > 60 ? t.text.slice(0, 60) + "…" : t.text) + "</span>" : ""; }
function renderReview() {
  var el = $("nbar"); if (!el) return;
  if (!W() || !st.ready) { el.innerHTML = ""; return; }
  var a = document.activeElement, fid = a && (a.id === "nbin" || a.id === "nbbig") ? a.id : "", ss = fid ? a.selectionStart : 0;
  var total = reviewOpen().length, list = notesFor(U.nbc);
  var sel = cardSelect("nbcard", 'id="nbcard"', "General").replace('value="' + U.nbc + '"', 'value="' + U.nbc + '" selected');
  el.innerHTML = '<input class="in" id="nbin" data-enter="nbadd" placeholder="Note for the next chat…" aria-label="Note for the next chat">' + sel +
    '<button class="btn pri" data-act="nbadd">Add</button><button class="btn" data-act="nbpop" aria-pressed="' + U.nbpop + '" title="Open the notes box">⤢ <span class="tok">' + total + "</span></button>" +
    (U.nbpop ? '<div class="nbpop"><textarea class="in" id="nbbig" data-enter="nbadd" placeholder="Note for the next chat… (Ctrl+Enter)"></textarea><div class="nbh"><b>' + (U.nbc && S.cards[U.nbc] ? esc(S.cards[U.nbc].n) : "General") + '</b><span class="tok">' + list.length + '</span><span class="hint">' + (U.nbc ? "Open notes on this idea, review notes first" : "Review notes not tied to an idea") + '</span><span class="sp"></span><button class="btn pri" data-act="nbadd">Add</button></div><div class="nblist">' +
      (list.length ? list.map(function (n) {
        return '<div class="nbi k-' + esc(n.kind) + '"><i class="kd"></i><div class="nbt">' + refLine(n) + esc(n.text) + '<div class="nbm">' + esc(n.kind) + " · " + esc(who(n.by)) + " · " + rel(n.at) + '</div></div><button class="btn" data-act="notedone" data-id="' + n.id + '">Done</button></div>';
      }).join("") : '<p class="hint">Nothing open here.</p>') + "</div></div>" : "");
  var i1 = $("nbin"), i2 = $("nbbig");
  if (i1) i1.value = U.nbt; if (i2) i2.value = U.nbt;
  var f = fid && $(fid); if (f) { f.focus(); try { f.setSelectionRange(ss, ss); } catch (x) { /* fine */ } }
}
/* The pinned top area's height, so the side panel and the wall fit under it. */
function topHeight() { var t = $("top"); if (t) document.documentElement.style.setProperty("--toph", t.offsetHeight + "px"); }
function renderBanner() {
  var m = st.fail || (st.slow ? "The saved data hasn't answered yet. What you see may be out of date." : "") || st.note;
  $("banner").innerHTML = m ? "<div>" + esc(m) + "</div>" : "";
}
function renderChrome() {
  var w = W();
  $("wsname").textContent = w ? w.name : "Planner";
  $("sub").textContent = w ? (w.tagline || "") : "";
  document.title = w ? w.name : "Planner";
  var loose = w ? looseNotes().length : 0;
  $("views").innerHTML = VIEWS.map(function (v) {
    return '<button data-act="view" data-v="' + v[0] + '" class="' + (U.view === v[0] ? "on" : "") + '">' + v[1] + (v[0] === "notes" && loose ? '<span class="n">' + loose + "</span>" : "") + "</button>";
  }).join("");
  var cardViews = { wall: 1, list: 1 };
  $("tools").style.display = w && cardViews[U.view] ? "" : "none";
  if (w && cardViews[U.view]) {
    var opts = w.dims.map(function (d) { return [d.id, d.label]; }), a;
    if (U.view === "list") a = 'Group by <select class="in" data-ch="group">' + opts.map(function (d) { return '<option value="' + d[0] + '"' + ((U.group || primary().id) === d[0] ? " selected" : "") + ">" + esc(d[1]) + "</option>"; }).join("") + "</select>";
    else a = '<select class="in" data-ch="wtidy" aria-label="Tidy the wall"><option value="">Tidy by…</option>' + opts.map(function (d) { return '<option value="' + d[0] + '">' + esc(d[1]) + "</option>"; }).join("") + "</select>" +
      '<button class="btn" data-act="wladd">+ Label</button><button class="lane" data-act="wlines" aria-pressed="' + (U.lines ? "true" : "false") + '" title="Show every connection, or only the ones for the idea you point at">Lines</button><span class="zoom"><button class="btn" data-act="wzout" aria-label="Zoom out">−</button><span class="tok" id="wzoom">' + (wv ? Math.round(wv.z * 100) : 100) + '%</span><button class="btn" data-act="wzin" aria-label="Zoom in">+</button><button class="btn" data-act="wfit">Fit</button></span><button class="btn" data-act="walign" title="Close up the gaps inside each section">Align</button>';
    $("toolsA").innerHTML = a;
    var shown = visibleCards().length, total = wallCards().length, lanesOn = U.view === "list" || Object.keys(U.off).some(function (k) { return U.off[k]; }), dflt = !U.q && !Object.keys(U.off).some(function (k) { return U.off[k]; });
    $("toolsB").innerHTML = (lanesOn ? primary().opts : []).map(function (o) {
      return '<button class="lane" data-act="lane" data-h="' + o.id + '" aria-pressed="' + (U.off[o.id] ? "false" : "true") + '" title="Show or hide ' + esc(o.label) + '"><i class="dot" style="background:' + esc(o.c || "") + '"></i>' + esc(o.label) + "</button>";
    }).join("") + (U.view === "wall" && dflt ? "" : '<span class="count"><span class="tok">' + shown + '</span> of <span class="tok">' + total + '</span></span><button class="btn" data-act="reset"' + (dflt ? " disabled" : "") + ">Reset</button>");
  }
  var cur = curDesign(), key = designKey(cur), den = document.documentElement.getAttribute("data-density");
  function col(list, id) { return list.filter(function (x) { return x[0] === id; })[0][2]; }
  function sws(list, k) {
    return '<div class="row">' + list.map(function (x) { return '<button class="swb' + (cur[k] === x[0] ? " on" : "") + '" data-act="dpart" data-k="' + k + '" data-v="' + x[0] + '" style="background:' + x[2] + '" title="' + x[1] + '" aria-label="' + x[1] + '" aria-pressed="' + (cur[k] === x[0]) + '"></button>'; }).join("") + "</div>";
  }
  $("menu").innerHTML = "<h4>Look</h4>" + '<div class="row">' + STYLES.map(function (x) { return '<button class="opt' + (cur.style === x[0] ? " on" : "") + '" data-act="dpart" data-k="style" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div>" +
    "<h4>Background</h4>" + sws(BASES, "base") + "<h4>Accent</h4>" + sws(ACCENTS, "accent") +
    "<h4>Presets</h4>" + PRESETS.map(function (t) {
      var d = design(t[1]);
      return '<button data-act="theme" data-v="' + t[1] + '" class="' + (key === t[1] ? "on" : "") + '"><i class="sw" style="background:linear-gradient(135deg,' + col(BASES, d.base) + " 55%," + col(ACCENTS, d.accent) + ' 55%)"></i>' + t[0] + "</button>";
    }).join("") + "<h4>List card size</h4>" + '<div class="row">' + [["s", "Short"], ["m", "Medium"], ["l", "Tall"]].map(function (d) {
      return '<button class="opt' + (den === d[0] ? " on" : "") + '" data-act="density" data-v="' + d[0] + '">' + d[1] + "</button>";
    }).join("") + "</div>";
  renderBanner();
}
function visibleCards() {
  var q = U.q.trim().toLowerCase(), pd = primary();
  return wallCards().filter(function (c) {
    if (U.off[cv(c, pd.id)]) return false;
    if (!q) return true;
    return [c.n, c.intent, c.status, c.next, c.note].join(" ").toLowerCase().indexOf(q) >= 0;
  });
}

/* ---------- views ---------- */
function chip(dim, c) { var o = optOf(dim, cv(c, dim.id)); if (!o) return ""; return '<span class="tg">' + (o.c ? '<i class="dot" style="background:' + esc(o.c) + '"></i>' : "") + esc(o.label) + "</span>"; }
function stepsHTML(c, editable) {
  var s = c.steps || [];
  return '<ul class="steps">' + s.map(function (x, i) {
    return '<li class="' + (x.done ? "done" : "") + '"><input type="checkbox" data-act="steptoggle" data-id="' + c.id + '" data-i="' + i + '"' + (x.done ? " checked" : "") + ' aria-label="Done"><span>' + esc(x.t) + "</span>" +
      (editable ? '<button class="x" data-act="stepdel" data-id="' + c.id + '" data-i="' + i + '" aria-label="Remove step">✕</button>' : "") + "</li>";
  }).join("") + "</ul>";
}
function cardHTML(c) {
  var w = W(), s = c.steps || [], sd = s.filter(function (x) { return x.done; }).length, nn = notesOf(c.id).filter(function (n) { return !n.done; }).length, pn = pagesOf(c.id).length;
  var h = '<article class="card' + (P && P.id === c.id ? " sel" : "") + '" id="p-' + c.id + '" draggable="true" data-card="' + c.id + '">' +
    '<div class="ctop"><h3 data-act="open" data-id="' + c.id + '">' + esc(c.n) + "</h3>" +
    '<button class="ic" data-act="open" data-id="' + c.id + '" title="Details" aria-label="Details for ' + esc(c.n) + '">⤢</button></div>' +
    '<div class="meta">' + w.dims.slice(0, 3).map(function (d) { return chip(d, c); }).join("") + "</div>" +
    '<p class="intent">' + esc(c.intent) + '</p><div class="cbody">';
  if (c.next) h += '<div class="nx">' + esc(c.next) + "</div>";
  if (c.status) h += "<p><b>Status</b> " + esc(c.status) + "</p>";
  var kids = descOf(c.id);
  if (kids.length) h += '<div class="kids">' + kids.map(function (k) { return '<button class="kid" data-act="open" data-id="' + k.id + '">' + esc(k.n) + "</button>"; }).join("") + "</div>";
  h += '</div><div class="cfoot">';
  if (c.note) h += '<span class="flg" title="Has a note worth knowing">⚑</span>';
  if (s.length) h += '<span title="Steps done">✓ ' + sd + "/" + s.length + "</span>";
  if (nn) h += '<span title="Open notes">✎ ' + nn + "</span>";
  if (pn) h += '<span title="Pages">▤ ' + pn + "</span>";
  return h + '<span class="sp"></span><span>' + rel(touched(c)) + "</span></div></article>";
}
/* List rows (the owner, Nov 20): two lines only. The title is front-loaded and set in a readable face, a one-line summary sits under it,
   and a few tags line up in the same place on every row so they can be compared down a column. Everything else lives in the panel. */
function rowHTML(c, laneDim) {
  var w = W(), o = optOf(laneDim, cv(c, laneDim.id)), nn = notesOf(c.id).filter(function (n) { return !n.done; }).length, pn = pagesOf(c.id).length, kids = descOf(c.id);
  var tags = w.dims.filter(function (d) { return d.id !== laneDim.id; }).slice(0, 2).map(function (d) { var x = optOf(d, cv(c, d.id)); return '<span class="rt" title="' + esc(d.label) + '">' + (x ? esc(x.label) : "") + "</span>"; }).join("");
  var counts = (nn ? '<span title="Open notes">✎' + nn + "</span>" : "") + (pn ? '<span title="Pages">▤' + pn + "</span>" : "") + (kids.length ? '<span title="Folded in: ' + esc(kids.map(function (k) { return k.n; }).join(", ")) + '">⊕' + kids.length + "</span>" : "");
  var open = U.exp === c.id;
  return '<article class="row' + (open ? " open" : "") + (P && P.id === c.id ? " sel" : "") + '" id="p-' + c.id + '" draggable="true" data-card="' + c.id + '" data-act="rowexp" data-id="' + c.id + '" style="--c:' + esc((o && o.c) || "var(--line2)") + '">' +
    '<div class="r1"><h3>' + esc(c.n) + (c.note ? ' <span class="flg" title="Has a note worth knowing">⚑</span>' : "") + '</h3><span class="rtags">' + tags + '</span><button class="ic xp" data-act="open" data-id="' + c.id + '" title="Open the full window" aria-label="Open ' + esc(c.n) + '">⤢</button></div>' +
    '<div class="r2"><p>' + esc(c.intent || c.next || "") + '</p><span class="rc">' + counts + "<i>" + rel(touched(c)) + "</i></span></div>" + (open ? expandHTML(c) : "") + "</article>";
}
/* Whole sentences only (the owner, Nov 20: no cut-off paragraphs). Falls back to this when a card has no Claude-written summary. */
function sentences(t, max) {
  t = String(t || "").trim(); if (!t) return "";
  var parts = t.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [t], out = "";
  for (var i = 0; i < parts.length; i++) { if (out && (out + parts[i]).length > max) break; out += parts[i]; }
  out = out.trim();
  if (out.length > max + 60) { out = out.slice(0, max); out = out.slice(0, out.lastIndexOf(" ")) + "…"; }
  return out;
}
/* What an idea shows when you click it: a short summary, two columns, then one row of actions. The full detail lives in the window.
   sum.now and sum.next are one-sentence summaries a Claude chat keeps current. */
function expandHTML(c) {
  var sm = c.sum || {}, now = sm.now || sentences(c.status, 150), nx = sm.next !== undefined && sm.now ? sm.next : sentences(c.next, 150);
  var ns = notesOf(c.id).filter(function (n) { return !n.done; }).length, pg = pagesOf(c.id).length;
  return '<div class="xb"><div class="xg"><div><h5>Now</h5><p>' + esc(now || "Nothing written yet.") + "</p></div><div><h5>Next</h5><p>" + esc(nx || "Nothing planned.") + "</p></div></div>" +
    '<p class="xs">' + (ns ? ns + (ns === 1 ? " open note" : " open notes") : "No open notes") + " · " + pg + (pg === 1 ? " page" : " pages") + (c.note ? " · has a worth-knowing note" : "") + (stale(c) ? ' · <span class="stl" title="Its Where it stands page was rewritten after this summary. Ask its chat to update the plan.">summary older than Where it stands</span>' : "") + "</p>" +
    '<div class="xf"><button class="btn pri" data-act="open" data-id="' + c.id + '">Open full window</button>' + xnLine(c.id) + "</div></div>";
}
/* A card whose Where it stands page is a day or more newer than the card itself: the chat updated the page but not the card. */
function stale(c) { var w = S.pages[c.id + ".where-it-stands"], cu = c.updated || c.created || ""; return !!(w && w.updated && cu && daysAgo(cu) - daysAgo(w.updated) >= 1); }
function xnLine(k) { return '<input class="in" data-xn="' + esc(k) + '" data-enter="xnadd" data-k="' + esc(k) + '" placeholder="Note on this for the next chat…"><button class="btn" data-act="xnadd" data-k="' + esc(k) + '">Add</button>'; }
function xnBar(k) { return '<div class="xf">' + xnLine(k) + "</div>"; }
function viewBoard() {
  var dim = dimById(U.group) || primary(), vis = visibleCards(), all = wallCards();
  var keys = dim.opts.map(function (o) { return o.id; });
  if (all.some(function (c) { return keys.indexOf(cv(c, dim.id)) < 0; })) keys.push("");
  var html = keys.map(function (k) {
    var o = optOf(dim, k) || { label: "Not set", d: "" };
    var inAll = all.filter(function (c) { return k ? cv(c, dim.id) === k : keys.indexOf(cv(c, dim.id)) < 0 || !cv(c, dim.id); });
    var items = vis.filter(function (c) { return inAll.some(function (x) { return x.id === c.id; }); });
    return '<section class="group" data-drop="' + dim.id + ":" + k + '"><div class="gh">' +
      (o.c ? '<i class="dot" style="width:9px;height:9px;background:' + esc(o.c) + '"></i>' : "") + "<h2>" + esc(o.label) + '</h2><span class="tok">' + items.length + (items.length !== inAll.length ? " of " + inAll.length : "") + '</span><span class="rule"></span></div>' +
      (o.d ? '<p class="gdesc">' + esc(o.d) + "</p>" : "") +
      (items.length ? '<div class="rows">' + items.map(function (c) { return rowHTML(c, dim); }).join("") + "</div>" : '<div class="none">Nothing here' + (inAll.length ? " with this filter" : " yet. Drag a card in.") + "</div>") + "</section>";
  }).join("");
  if (!all.length) html = '<div class="box" style="max-width:560px;margin-top:16px"><h3>Nothing here yet</h3><p>Add your first idea with <b>+ Idea</b>, capture a thought in the box at the top, or bring in a saved planner from <b>Settings → Data → Import</b>.</p></div>';
  return '<div class="groups">' + html + "</div>";
}
/* ---------- wall: a freeform board. Positions live in one doc (meta/wall), so moving things never edits an idea. ---------- */
var SW = 196, SH = 118, NW = 236, NH = 104, OLDNX = -234, GRID = 12, CX = 216, CY = 156, NX = 252, NY = 108;
function snap(v) { return Math.round(v / GRID) * GRID; }
var drag = null, pop = null, wv = null, wvT = 0, wHover = "";
function isKid(c) { return !!(c.parent && c.parent !== c.id && S.cards[c.parent] && !S.cards[c.parent].archived); }
function topOf(id) { var seen = {}; while (S.cards[id] && isKid(Object.assign({ id: id }, S.cards[id])) && !seen[id]) { seen[id] = 1; id = S.cards[id].parent; } return id; }
function descOf(id) { return allCards().filter(function (c) { return c.id !== id && isKid(c) && topOf(c.id) === id; }); }
function wallCards() { return allCards().filter(function (c) { return !isKid(c); }); }
function looseNotes() { return allNotes().filter(function (n) { return !n.card && !n.done && n.kind !== "review"; }); }
function linked(a, b) { return ((S.cards[a] || {}).links || []).indexOf(b) >= 0 || ((S.cards[b] || {}).links || []).indexOf(a) >= 0; }
/* Tidy lays the sections side by side and picks how tall they are so the whole wall matches the screen's shape (the owner, Nov 20: use the width). */
function tidy(dimId) {
  var dim = dimById(dimId) || primary(), cs = wallCards(), pos = {}, np = {}, labels = {}, x = 0, n = 0, GAP = 56;
  var groups = dim.opts.map(function (o) { return o.id; }).concat([""]).map(function (k) {
    return { k: k, items: cs.filter(function (c) { return (optOf(dim, cv(c, dim.id)) ? cv(c, dim.id) : "") === k; }) };
  }).filter(function (g) { return g.items.length; });
  var box = $("wall"), aspect = box && box.clientHeight > 200 ? box.clientWidth / box.clientHeight : 2.2, per = 6, best = 1e9;
  var ns = looseNotes().length;
  for (var r = 2; r <= 12; r++) {
    var wd = groups.reduce(function (a, g) { return a + Math.ceil(g.items.length / r) * CX - 14; }, 0) + GAP * Math.max(groups.length - 1, 0);
    var strip = ns ? Math.ceil(ns / Math.max(3, Math.floor((wd + 14) / NX))) * NY + 72 : 0;
    var sc = Math.abs(Math.log((wd / (44 + r * CY + strip)) / aspect));
    if (sc < best) { best = sc; per = r; }
  }
  groups.forEach(function (g) {
    var o = optOf(dim, g.k);
    labels["a" + (n++)] = { t: o ? o.label : "Not set", x: x, y: 0, auto: true, ids: g.items.map(function (c) { return c.id; }) };
    g.items.forEach(function (c, j) { pos[c.id] = { x: x + Math.floor(j / per) * CX, y: 48 + (j % per) * CY }; });
    x += Math.ceil(g.items.length / per) * CX - 20 + GAP;
  });
  var L = { pos: pos, np: np, labels: labels };
  noteStrip(L, looseNotes().reverse());
  return L;
}
/* Loose thoughts sit in a wide strip across the top of the wall, as many to a row as the ideas below are wide (the owner, Nov 20: use the width, not the height). */
function noteStrip(L, ns) {
  if (!ns.length) { if (L.labels.aN && L.labels.aN.auto) delete L.labels.aN; return; }
  var ks = Object.keys(L.pos), x0 = 0, x1 = 4 * NX, y0 = 0;
  if (ks.length) {
    x0 = Math.min.apply(null, ks.map(function (k) { return L.pos[k].x; }));
    x1 = Math.max.apply(null, ks.map(function (k) { return L.pos[k].x + SW; }));
  }
  Object.keys(L.labels).forEach(function (k) { if (k !== "aN" && L.labels[k].y < y0) y0 = L.labels[k].y; });
  var per = Math.max(3, Math.floor((x1 - x0 + 14) / NX)), rows = Math.ceil(ns.length / per), top = snap(y0 - 36 - rows * NY);
  L.labels.aN = { t: "Loose thoughts", x: x0, y: top - 36, auto: true, nids: ns.map(function (n) { return n.id; }) };
  ns.forEach(function (n, i) { L.np[n.id] = { x: x0 + (i % per) * NX, y: top + Math.floor(i / per) * NY }; });
}
/* Which section a new idea belongs in: one titled like one of its labels (sections are often named after homes), else one where most ideas share its home. "" when nothing fits. */
function homeLabel(L, id) {
  var c = S.cards[id] || {}, d = c.dims || {}, names = {}, best = "", bs = 0;
  (W().dims || []).forEach(function (dm) { var o = optOf(dm, d[dm.id]); if (o) names[String(o.label).trim().toLowerCase()] = 1; });
  var ks = Object.keys(L.labels).filter(function (k) { return k !== "aN"; });
  var hit = ks.filter(function (k) { return names[String(L.labels[k].t || "").trim().toLowerCase()]; })[0];
  if (hit) return hit;
  if (!d.home) return "";
  ks.forEach(function (k) {
    var ids = L.labels[k].ids || [], same = ids.filter(function (x) { return ((S.cards[x] || {}).dims || {}).home === d.home; }).length;
    if (same > bs && same * 2 >= ids.length) { bs = same; best = k; }
  });
  return best;
}
/* Put an idea under the shortest column of a section, spaced like the ideas already there. */
function dropIn(L, k, id) {
  var l = L.labels[k], mem = (l.ids ? l.ids.filter(function (x) { return L.pos[x]; }) : Object.keys(L.pos).filter(function (x) { var p = L.pos[x]; return p.x >= l.x - 20 && p.x < l.x + SW && p.y >= l.y; })).map(function (x) { return L.pos[x]; });
  if (!mem.length) { L.pos[id] = { x: l.x, y: l.y + 48 }; }
  else {
    var cols = [];
    mem.forEach(function (p) { var c = cols.filter(function (q) { return Math.abs(q.x - p.x) < SW / 2; })[0]; if (c) c.ys.push(p.y); else cols.push({ x: p.x, ys: [p.y] }); });
    cols.forEach(function (c) { c.ys.sort(function (a, b) { return a - b; }); });
    var col = cols.sort(function (a, b) { return a.ys.length - b.ys.length || a.x - b.x; })[0], n = col.ys.length;
    var step = n > 1 ? col.ys[n - 1] - col.ys[n - 2] : 120;
    L.pos[id] = { x: col.x, y: col.ys[n - 1] + Math.max(step, SH) };
  }
  if (l.ids && l.ids.indexOf(id) < 0) l.ids = l.ids.concat([id]);
}
/* Where everything sits right now. A new idea goes into its section (homeLabel); anything else without a saved spot gets a row under the rest. */
function wallLayout() {
  var w = S.meta.wall;
  if (!w) return tidy(primary().id);
  var L = { pos: {}, np: {}, labels: clone(w.labels || {}) }, miss = [], any = false, minX = 0, maxY = 0;
  function see(p, h) { if (!any) { minX = p.x; maxY = p.y + h; any = true; } else { if (p.x < minX) minX = p.x; if (p.y + h > maxY) maxY = p.y + h; } }
  wallCards().forEach(function (c) { var p = (w.pos || {})[c.id]; if (p) { L.pos[c.id] = p; see(p, SH); } else miss.push(["pos", c.id]); });
  /* Loose thoughts keep whatever spot they were given (the owner, Nov 20: he wants to line them up himself). Only new ones, and ones
     still in the old left-hand column, get placed: in a strip above the wall, or at the end of the Loose thoughts row once it exists. */
  var aN = L.labels.aN, oldCol = !!(aN && aN.x === OLDNX), fresh = [];
  looseNotes().reverse().forEach(function (n) {
    var p = (w.np || {})[n.id];
    if (p && !(oldCol && p.x === OLDNX)) { L.np[n.id] = p; see(p, NH); } else fresh.push(n);
  });
  /* A new idea (often made by a Claude Code chat, which never touches meta/wall) goes into the section it belongs to,
     under the shortest column there. Only ideas that match no section get the row under the rest. */
  var left = [];
  miss.forEach(function (m) { var k = homeLabel(L, m[1]); if (k) dropIn(L, k, m[1]); else left.push(m); });
  left.forEach(function (m, i) { L[m[0]][m[1]] = { x: minX + (i % 6) * CX, y: (any ? maxY + 44 : 0) + Math.floor(i / 6) * CY }; });
  var row = aN && !oldCol ? (aN.nids || []).filter(function (id) { return L.np[id]; }) : [];
  if (fresh.length && row.length) {
    var last = row.map(function (id) { return L.np[id]; }).sort(function (a, b) { return b.x - a.x; })[0];
    fresh.forEach(function (n, i) { L.np[n.id] = { x: last.x + (i + 1) * NX, y: last.y }; aN.nids = (aN.nids || []).concat([n.id]); });
  } else if (fresh.length) noteStrip(L, oldCol ? looseNotes().reverse() : fresh);
  groupsInit(L);
  snapAll(L);
  return L;
}
function wallSave(label, fn, noUndo) {
  var L = wallLayout(); fn(L);
  commit(label, [{ c: "meta", id: "wall", d: { pos: L.pos, np: L.np, labels: L.labels } }], noUndo);
}
function wallBounds(L) {
  var xs = [], ys = [];
  Object.keys(L.pos).forEach(function (k) { xs.push(L.pos[k].x, L.pos[k].x + SW); ys.push(L.pos[k].y, L.pos[k].y + SH); });
  Object.keys(L.np).forEach(function (k) { xs.push(L.np[k].x, L.np[k].x + NW); ys.push(L.np[k].y, L.np[k].y + NH); });
  Object.keys(L.labels).forEach(function (k) { xs.push(L.labels[k].x, L.labels[k].x + 120); ys.push(L.labels[k].y, L.labels[k].y + 20); });
  if (!xs.length) return null;
  return { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ys) };
}
/* Sections own their ideas (v7.4). A label's ids are its ideas and nids its loose thoughts. Tidy fills them in; a wall from before
   7.4 gets them once from where things sit (the band from each automatic label to the next). New labels start empty. */
function groupsInit(L) {
  var ys = Object.keys(L.pos).map(function (k) { return L.pos[k].y; }), cardTop = ys.length ? Math.min.apply(null, ys) : 0, taken = {};
  var lab = Object.keys(L.labels).filter(function (k) { return k !== "aN" && L.labels[k].auto && !L.labels[k].ids; }).map(function (k) { return L.labels[k]; }).sort(function (a, b) { return a.x - b.x; });
  Object.keys(L.labels).forEach(function (k) { (L.labels[k].ids || []).forEach(function (id) { taken[id] = 1; }); });
  lab.forEach(function (l, i) {
    var end = i + 1 < lab.length ? lab[i + 1].x - 20 : 1e9;
    l.ids = Object.keys(L.pos).filter(function (id) { var p = L.pos[id]; return !taken[id] && p.x >= l.x - 20 && p.x < end && p.y >= l.y; });
    l.ids.forEach(function (id) { taken[id] = 1; });
  });
  var aN = L.labels.aN;
  if (aN && !aN.nids) aN.nids = Object.keys(L.np).filter(function (id) { var p = L.np[id]; return p.y >= aN.y - 10 && p.y < cardTop - 20; });
  Object.keys(L.labels).forEach(function (k) {
    var l = L.labels[k];
    if (l.ids) l.ids = l.ids.filter(function (id) { return L.pos[id] && S.cards[id] && !S.cards[id].archived; });
    if (l.nids) l.nids = l.nids.filter(function (id) { return L.np[id]; });
  });
}
function snapAll(L) {
  ["pos", "np"].forEach(function (c) { Object.keys(L[c]).forEach(function (k) { L[c][k] = { x: snap(L[c][k].x), y: snap(L[c][k].y) }; }); });
  Object.keys(L.labels).forEach(function (k) { var l = L.labels[k]; l.x = snap(l.x); l.y = snap(l.y); delete l.box; });
}
/* Who sits inside a rectangle: anything whose centre is in it. */
function inside(L, r) {
  var ids = [], nids = [];
  Object.keys(L.pos).forEach(function (id) { var p = L.pos[id], cx = p.x + SW / 2, cy = p.y + SH / 2; if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) ids.push(id); });
  Object.keys(L.np).forEach(function (id) { var p = L.np[id], cx = p.x + NW / 2, cy = p.y + NH / 2; if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) nids.push(id); });
  return { ids: ids, nids: nids };
}
function groupOf(L, kind, id) { return Object.keys(L.labels).filter(function (k) { return ((kind === "c" ? L.labels[k].ids : L.labels[k].nids) || []).indexOf(id) >= 0; })[0] || ""; }
function hiddenSet(L) { var h = {}; Object.keys(L.labels).forEach(function (k) { var l = L.labels[k]; if (l.min) { (l.ids || []).forEach(function (id) { h["c:" + id] = 1; }); (l.nids || []).forEach(function (id) { h["n:" + id] = 1; }); } }); return h; }
/* Sections: every automatic label gets a faint frame around the ideas sitting in its band (from its own x to the next label's x),
   so the lanes read as groups. The Loose thoughts strip gets one too. Frames follow the cards; they are drawn, never saved. */
function wallFrames(L, skip) {
  var out = [];
  Object.keys(L.labels).forEach(function (k) {
    var l = L.labels[k]; if (l.min) return;
    var ids = (l.ids || []).filter(function (id) { return id !== skip; }), nids = (l.nids || []).filter(function (id) { return id !== skip; });
    if (!ids.length && !nids.length && !l.box) return;
    var x0 = l.x, y0 = l.y, x1 = l.x + 150, y1 = l.y + 24;
    if (l.box) { x0 = Math.min(x0, l.box.x + 14); y0 = Math.min(y0, l.box.y + 12); x1 = Math.max(x1, l.box.x + l.box.w - 14); y1 = Math.max(y1, l.box.y + l.box.h - 14); }
    ids.forEach(function (id) { var p = L.pos[id]; x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + SW); y1 = Math.max(y1, p.y + SH); });
    nids.forEach(function (id) { var p = L.np[id]; x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + NW); y1 = Math.max(y1, p.y + NH - 8); });
    out.push({ k: k, x: x0 - 14, y: y0 - 12, w: x1 - x0 + 28, h: y1 - y0 + 26, loose: k === "aN" });
  });
  return out;
}
/* Soft bounds: the centre of the view always stays over the wall's own area, at any zoom, so you can't scroll away from your stuff. */
var wB = null;
function wallClamp() {
  var box = $("wall"); if (!box || !wv || !wB) return;
  var bw = box.clientWidth, bh = box.clientHeight, z = wv.z, pad = 60;
  function cl(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  wv.x = cl(wv.x, bw / 2 - (wB.x1 + pad) * z, bw / 2 - (wB.x0 - pad) * z);
  wv.y = cl(wv.y, bh / 2 - (wB.y1 + pad) * z, bh / 2 - (wB.y0 - pad) * z);
}
/* Mini-map: the whole wall in a small box, with a frame for what you can see. Click or drag in it to move there. */
var MW = 320, MH = 210;
function miniScale() { if (!wB) return null; var s = Math.min(MW / Math.max(wB.x1 - wB.x0 + 80, 1), MH / Math.max(wB.y1 - wB.y0 + 80, 1)); return { s: s, ox: wB.x0 - 40, oy: wB.y0 - 40 }; }
function miniHTML(L) {
  var m = miniScale(); if (!m) return "";
  var pd = primary(), h = "";
  function r(x, y, w, hh, cls, col) { return '<i class="' + cls + '" style="left:' + ((x - m.ox) * m.s).toFixed(1) + "px;top:" + ((y - m.oy) * m.s).toFixed(1) + "px;width:" + Math.max(2, w * m.s).toFixed(1) + "px;height:" + Math.max(2, hh * m.s).toFixed(1) + "px" + (col ? ";background:" + esc(col) : "") + '"></i>'; }
  wallFrames(L).forEach(function (f) { h += r(f.x, f.y, f.w, f.h, "mf"); });
  wallCards().forEach(function (c) { var p = L.pos[c.id], o = optOf(pd, cv(c, pd.id)); if (p) h += r(p.x, p.y, SW, SH, "mc", (o && o.c) || ""); });
  Object.keys(L.np).forEach(function (k) { var p = L.np[k]; h += r(p.x, p.y, NW, NH - 10, "mn"); });
  return '<div class="wmini" id="wmini" style="width:' + Math.ceil((wB.x1 - wB.x0 + 80) * m.s) + "px;height:" + Math.ceil((wB.y1 - wB.y0 + 80) * m.s) + 'px" title="Click or drag to move around the wall">' + h + '<b id="wmview"></b></div>';
}
function miniView() {
  var v = $("wmview"), box = $("wall"), m = miniScale(); if (!v || !box || !m || !wv) return;
  var x0 = -wv.x / wv.z, y0 = -wv.y / wv.z, w = box.clientWidth / wv.z, h = box.clientHeight / wv.z;
  v.style.left = ((x0 - m.ox) * m.s) + "px"; v.style.top = ((y0 - m.oy) * m.s) + "px"; v.style.width = (w * m.s) + "px"; v.style.height = (h * m.s) + "px";
}
function miniGo(e) {
  var el = $("wmini"), box = $("wall"), m = miniScale(); if (!el || !box || !m) return;
  var r = el.getBoundingClientRect(), wx = (e.clientX - r.left) / m.s + m.ox, wy = (e.clientY - r.top) / m.s + m.oy;
  wv.x = box.clientWidth / 2 - wx * wv.z; wv.y = box.clientHeight / 2 - wy * wv.z; wallKeep(); wallApply();
}
function wallKeep() { clearTimeout(wvT); wvT = setTimeout(function () { lsSet("wp_wall", JSON.stringify(wv)); }, 300); }
function wallApply() {
  var pl = $("wplane"), box = $("wall"); if (!pl || !wv) return;
  wallClamp();
  pl.style.transform = "translate(" + Math.round(wv.x) + "px," + Math.round(wv.y) + "px) scale(" + wv.z + ")";
  box.style.backgroundPosition = Math.round(wv.x) + "px " + Math.round(wv.y) + "px";
  box.style.backgroundSize = (24 * wv.z) + "px " + (24 * wv.z) + "px";
  var z = $("wzoom"); if (z) z.textContent = Math.round(wv.z * 100) + "%";
  miniView();
}
/* whole = true shows everything; otherwise start readable, at the top left of what's there. */
function wallFit(whole) {
  var box = $("wall"); if (!box) return;
  var b = wallBounds(wallLayout()), bw = box.clientWidth, bh = box.clientHeight;
  if (!b) wv = { x: 60, y: 60, z: 1 };
  else {
    var fit = Math.min((bw - 70) / Math.max(b.x1 - b.x0, 1), (bh - 70) / Math.max(b.y1 - b.y0, 1));
    var z = whole ? Math.max(0.3, Math.min(1, fit)) : Math.max(0.8, Math.min(1, fit));
    var wide = (b.x1 - b.x0) * z;
    wv = { z: z, x: (wide < bw - 60 ? (bw - wide) / 2 : 30) - b.x0 * z, y: 34 - b.y0 * z };
  }
  wallKeep(); wallApply();
}
function wallZoom(f, cx, cy) {
  var box = $("wall"); if (!box || !wv) return;
  var r = box.getBoundingClientRect(); cx = cx == null ? r.width / 2 : cx - r.left; cy = cy == null ? r.height / 2 : cy - r.top;
  var z = Math.max(0.3, Math.min(1.8, wv.z * f));
  wv.x = cx - (cx - wv.x) * (z / wv.z); wv.y = cy - (cy - wv.y) * (z / wv.z); wv.z = z;
  wallKeep(); wallApply();
}
function wallLines() {
  var svg = $("wlines"); if (!svg) return;
  var ctr = {}, seen = {}, h = "", hot = (drag && !drag.pan && drag.ws.charAt(0) === "c" ? drag.ws.slice(2) : "") || wHover || (P && P.kind === "card" ? topOf(P.id) : "");
  document.querySelectorAll("#wplane .stick").forEach(function (el) { ctr[el.getAttribute("data-ws").slice(2)] = [el.offsetLeft + el.offsetWidth / 2, el.offsetTop + el.offsetHeight / 2]; });
  allCards().forEach(function (c) {
    (c.links || []).forEach(function (k) {
      if (!S.cards[k] || S.cards[k].archived) return;
      var a = topOf(c.id), b = topOf(k), key = a < b ? a + "|" + b : b + "|" + a;
      if (a === b || seen[key] || !ctr[a] || !ctr[b]) return; seen[key] = 1;
      h += '<line class="ln' + (hot && (hot === a || hot === b) ? " on" : "") + '" x1="' + ctr[a][0] + '" y1="' + ctr[a][1] + '" x2="' + ctr[b][0] + '" y2="' + ctr[b][1] + '"/>';
    });
  });
  svg.innerHTML = h;
}
function popHTML() {
  if (!pop) return "";
  var box = $("wall"), r = box ? box.getBoundingClientRect() : { left: 0, top: 0, width: 900, height: 600 }, h = "";
  if (pop.kind === "drop") {
    var a = S.cards[pop.a], b = S.cards[pop.b]; if (!a || !b) { pop = null; return ""; }
    h = "<p><b>" + esc(a.n) + "</b> onto <b>" + esc(b.n) + '</b></p><div class="flow">' +
      '<button class="btn pri" data-act="wconnect" data-a="' + pop.a + '" data-b="' + pop.b + '">' + (linked(pop.a, pop.b) ? "Disconnect them" : "Connect them") + "</button>" +
      '<button class="btn" data-act="wfold" data-a="' + pop.a + '" data-b="' + pop.b + '">Fold into ' + esc(b.n) + '</button><button class="btn" data-act="wclose">Just move it</button></div>' +
      '<p class="hint">Connect draws a line between two ideas. Fold makes this one a part of the other; you can pull it back out any time.</p>';
  } else if (pop.kind === "note") {
    var n = S.notes[pop.id]; if (!n || n.card || n.done) { pop = null; return ""; }
    h = '<div class="m"><span class="kind ' + esc(n.kind) + '">' + esc(n.kind) + '</span><span class="kind ' + (n.by === "claude" ? "claude" : "") + '">' + esc(who(n.by)) + "</span><span>" + rel(n.at) + '</span></div><div class="txt">' + esc(n.text) + '</div><div class="flow">' +
      '<button class="btn pri" data-act="notecard" data-id="' + pop.id + '">Make it an idea</button>' + cardSelect("noteassign", 'data-id="' + pop.id + '"', "File under…") +
      '<button class="btn" data-act="notedone" data-id="' + pop.id + '">Done</button><button class="btn" data-act="notedel" data-id="' + pop.id + '">Delete</button></div>' +
      '<p class="hint">Or drag this note onto an idea to file it there.</p>';
  } else if (pop.kind === "label") {
    var l = (wallLayout().labels || {})[pop.id]; if (!l) { pop = null; return ""; }
    var cn = (l.ids || []).length, tn = (l.nids || []).length;
    h = '<div class="addrow"><input class="in" id="wlin" data-enter="wlsave" data-id="' + pop.id + '" value="' + esc(l.t) + '" aria-label="Section name"><button class="btn pri" data-act="wlsave" data-id="' + pop.id + '">Save</button></div>' +
      '<p class="hint">' + (cn || tn ? (cn ? cn + (cn === 1 ? " idea" : " ideas") : "") + (cn && tn ? " and " : "") + (tn ? tn + (tn === 1 ? " thought" : " thoughts") : "") + " in this section. Drag the name to move them all; drop an idea inside a frame to add it." : "Nothing in this section yet. Drop ideas inside its frame, or use it as a plain heading.") + "</p>" +
      '<div class="flow"><button class="btn" data-act="wlmin" data-id="' + pop.id + '">' + (l.min ? "Expand" : "Minimize") + '</button><button class="btn" data-act="wldel" data-id="' + pop.id + '">Remove section name</button></div>';
  }
  return '<div class="wpop" id="wpop" style="left:' + Math.round(Math.max(8, Math.min(pop.x - r.left - 20, r.width - 292))) + "px;top:" + Math.round(Math.max(8, Math.min(pop.y - r.top + 10, r.height - 210))) + 'px">' + h + "</div>";
}
function viewWall() {
  var L = wallLayout(), pd = primary(), q = U.q.trim().toLowerCase(), h = "";
  wB = wallBounds(L);
  var xp = "";
  if (U.exp && U.exp.indexOf("n:") !== 0 && S.cards[U.exp] && L.pos[U.exp]) {
    var xc = allCards().filter(function (c) { return c.id === U.exp; })[0] || Object.assign({ id: U.exp }, S.cards[U.exp]), xpo = L.pos[U.exp], xo = optOf(pd, cv(xc, pd.id));
    xp = '<div class="xpop" id="xpop" style="left:' + (xpo.x - 10) + "px;top:" + (xpo.y - 10) + "px;--c:" + esc((xo && xo.c) || "var(--accent)") + '"><div class="xh"><b>' + esc(xc.n) + '</b><button class="ic" data-act="open" data-id="' + xc.id + '" title="Open the full window" aria-label="Open the full window">⤢</button><button class="ic" data-act="xclose" title="Close" aria-label="Close">✕</button></div><p class="xi">' + esc(xc.intent) + "</p>" + expandHTML(xc) + "</div>";
  } else if (U.exp && U.exp.indexOf("n:") === 0 && S.notes[U.exp.slice(2)] && L.np[U.exp.slice(2)]) {
    var xn = S.notes[U.exp.slice(2)], xnp = L.np[xn.id || U.exp.slice(2)], nid = U.exp.slice(2);
    xp = '<div class="xpop thought" id="xpop" style="left:' + (xnp.x - 10) + "px;top:" + (xnp.y - 10) + 'px"><div class="xh"><b>Loose thought</b><span class="hint">' + esc(who(xn.by)) + " · " + rel(xn.at) + '</span><button class="ic" data-act="xclose" title="Close" aria-label="Close">✕</button></div><p class="xt">' + esc(xn.text) + "</p>" +
      '<div class="flow"><button class="btn pri" data-act="notecard" data-id="' + nid + '">Make it an idea</button>' + cardSelect("noteassign", 'data-id="' + nid + '"', "File under…") + '<button class="btn" data-act="notedone" data-id="' + nid + '">Done</button><button class="btn ghost" data-act="notedel" data-id="' + nid + '">Delete</button></div>' + xnBar("n:" + nid) + "</div>";
  }
  wallFrames(L).forEach(function (f) {
    h += '<div class="wsec' + (f.loose ? " loose" : "") + '" data-k="' + esc(f.k) + '" style="left:' + f.x + "px;top:" + f.y + "px;width:" + f.w + "px;height:" + f.h + 'px">' +
      ["n", "e", "s", "w", "se"].map(function (d) { return '<i class="rz rz-' + d + '" data-ws="f:' + esc(f.k) + ":" + d + '" title="Drag to resize this section"></i>'; }).join("") + "</div>";
  });
  var hid = hiddenSet(L);
  Object.keys(L.labels).forEach(function (k) {
    var l = L.labels[k], cnt = (l.ids || []).length + (l.nids || []).length;
    h += '<div class="wlabel' + (l.min ? " min" : "") + '" data-ws="l:' + esc(k) + '" style="left:' + l.x + "px;top:" + l.y + 'px" title="Drag to move the section, click for its settings">' + esc(l.t) + (l.min ? ' <span class="tok">' + cnt + "</span>" : "") + "</div>";
  });
  wallCards().forEach(function (c) {
    if (hid["c:" + c.id]) return;
    var p = L.pos[c.id], o = optOf(pd, cv(c, pd.id)), kids = descOf(c.id), nn = notesOf(c.id).filter(function (n) { return !n.done; }).length, pn = pagesOf(c.id).length;
    var hay = [c.n, c.intent, c.status, c.next, c.note].concat(kids.map(function (k) { return k.n + " " + k.intent; })).join(" ").toLowerCase();
    var off = U.off[cv(c, pd.id)] || (q && hay.indexOf(q) < 0);
    var open = U.exp === c.id;
    h += '<div class="stick' + (open ? " sel" : "") + (P && P.id === c.id ? " sel" : "") + (off ? " dimmed" : "") + '" id="p-' + c.id + '" data-ws="c:' + c.id + '" style="left:' + p.x + "px;top:" + p.y + "px;--c:" + esc((o && o.c) || "var(--line2)") + '">' +
      '<button class="ic xp" data-act="open" data-id="' + c.id + '" title="Open the full window" aria-label="Open ' + esc(c.n) + '">⤢</button>' +
      "<b>" + esc(c.n) + "</b><p>" + esc(c.intent) + "</p>" +
      (kids.length ? '<div class="kids">' + kids.map(function (k) { return '<span class="kid" data-kid="' + k.id + '" title="Part of ' + esc(c.n) + '">' + esc(k.n) + "</span>"; }).join("") + "</div>" : "") +
      '<div class="sf">' + (o ? esc(o.label) : "") + (nn ? " · ✎ " + nn : "") + (pn ? " · ▤ " + pn : "") + "</div></div>";
  });
  looseNotes().forEach(function (n) {
    var p = L.np[n.id]; if (!p || hid["n:" + n.id]) return;
    var nopen = U.exp === "n:" + n.id;
    h += '<div class="spark' + (nopen ? " sel" : "") + (n.by === "claude" ? " ai" : "") + (q && n.text.toLowerCase().indexOf(q) < 0 ? " dimmed" : "") + '" data-ws="n:' + n.id + '" style="left:' + p.x + "px;top:" + p.y + 'px">' + (n.by === "claude" ? "<i>Claude</i>" : "") + "<span>" + esc(n.text) + "</span></div>";
  });
  var empty = !allCards().length && !looseNotes().length;
  return '<div class="wall' + (U.lines ? " alllines" : "") + '" id="wall"><div class="wplane" id="wplane"><svg class="wlines" id="wlines"></svg>' + h + xp + "</div>" +
    (empty ? '<div class="wempty"><h3>A blank wall</h3><p>Type a thought in the box at the top, or press <b>+ Idea</b>. Everything you add shows up here to move around.</p></div>' : "") +
    (U.mini && wB ? miniHTML(L) : "") + '<button class="btn wmapb" data-act="wmini" aria-pressed="' + (U.mini ? "true" : "false") + '" title="A small map of the whole wall">Map</button>' + popHTML() + "</div>";
}
/* Frames are first drawn from estimated sizes, then fitted to the real stickies once they are on screen (the owner, Nov 20: fit the bottoms). */
/* Align (the owner, Nov 20): inside each section, line items up in columns and close the gaps left by moves, edits or removed notes. */
/* Nudge the view so a grown idea or thought fits on screen. */
function wallShow(el) {
  var box = $("wall"); if (!el || !box || !wv) return;
  var r = el.getBoundingClientRect(), b = box.getBoundingClientRect(), dx = 0, dy = 0;
  if (r.bottom > b.bottom - 16) dy = b.bottom - 16 - r.bottom;
  if (r.top + dy < b.top + 16) dy = b.top + 16 - r.top;
  if (r.right > b.right - 16) dx = b.right - 16 - r.right;
  if (dx || dy) { wv.x += dx; wv.y += dy; wallKeep(); wallApply(); }
}
function alignWall() {
  if (U.exp) { U.exp = ""; renderMain(); }
  var L0 = wallLayout(), moves = { pos: {}, np: {} }, n = 0;
  function up(v) { return Math.ceil(v / GRID) * GRID; }
  Object.keys(L0.labels).forEach(function (k) {
    var l = L0.labels[k]; if (l.min) return;
    var items = [];
    (l.ids || []).forEach(function (id) { var p = L0.pos[id], el = $("p-" + id); if (p) items.push({ c: "pos", id: id, x: p.x, y: p.y, w: el ? el.offsetWidth : SW, h: el ? el.offsetHeight : SH }); });
    (l.nids || []).forEach(function (id) { var p = L0.np[id], el = document.querySelector('#wplane [data-ws="n:' + id + '"]'); if (p) items.push({ c: "np", id: id, x: p.x, y: p.y, w: el ? el.offsetWidth : NW, h: el ? el.offsetHeight : NH - 8 }); });
    if (!items.length) return;
    var left = Math.min.apply(null, items.map(function (i) { return i.x; })), top = Math.min.apply(null, items.map(function (i) { return i.y; })), cols = [];
    items.sort(function (a, b) { return a.x - b.x || a.y - b.y; }).forEach(function (it) {
      var col = cols.filter(function (c) { return Math.abs(c.x - it.x) < it.w / 2; })[0];
      if (col) col.items.push(it); else cols.push({ x: it.x, items: [it] });
    });
    var cx = left;
    cols.forEach(function (col) {
      var cy = top, wmax = 0;
      col.items.sort(function (a, b) { return a.y - b.y; }).forEach(function (it) {
        moves[it.c][it.id] = { x: cx, y: cy }; if (it.x !== cx || it.y !== cy) n++;
        cy += up(it.h + 12); wmax = Math.max(wmax, it.w);
      });
      cx += up(wmax + 12);
    });
  });
  if (!n) { toast("Already aligned"); return; }
  wallSave("Aligned", function (L) { ["pos", "np"].forEach(function (c) { Object.keys(moves[c]).forEach(function (id) { L[c][id] = moves[c][id]; }); }); });
}
function wallFitFrames() {
  var L = wallLayout();
  document.querySelectorAll("#wplane .wsec").forEach(function (f) {
    var k = f.getAttribute("data-k"), l = L.labels[k]; if (!l) return;
    var els = [document.querySelector('#wplane [data-ws="l:' + k + '"]')];
    (l.ids || []).forEach(function (id) { els.push($("p-" + id)); });
    (l.nids || []).forEach(function (id) { els.push(document.querySelector('#wplane [data-ws="n:' + id + '"]')); });
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    els.forEach(function (el) { if (!el) return; x0 = Math.min(x0, el.offsetLeft); y0 = Math.min(y0, el.offsetTop); x1 = Math.max(x1, el.offsetLeft + el.offsetWidth); y1 = Math.max(y1, el.offsetTop + el.offsetHeight); });
    if (x0 > x1) return;
    f.style.left = (x0 - 14) + "px"; f.style.top = (y0 - 12) + "px"; f.style.width = (x1 - x0 + 28) + "px"; f.style.height = (y1 - y0 + 26) + "px";
  });
}
function wallAfter() {
  var box = $("wall"); if (!box) return;
  box.style.height = Math.max(420, window.innerHeight - (box.getBoundingClientRect().top + window.scrollY)) + "px";
  if (!wv) { try { wv = JSON.parse(lsGet("wp_wall") || "null"); } catch (e) { wv = null; } }
  wallFitFrames();
  if (!wv || typeof wv.z !== "number") wallFit(false); else wallApply();
  wallLines();
  if (pop && pop.fresh) { pop.fresh = false; var i = $("wlin"); if (i) { i.focus(); i.select(); } }
}
function dropTarget(e, d) {
  if (d.ws.charAt(0) === "l" || !document.elementsFromPoint) return null;
  var els = document.elementsFromPoint(e.clientX, e.clientY), i, s;
  for (i = 0; i < els.length; i++) { s = els[i].closest && els[i].closest(".stick"); if (s && s !== d.el) return s; }
  return null;
}
function foldInto(a, b) {
  if (a === b || !S.cards[a] || !S.cards[b]) return;
  if (topOf(b) === a) { toast(S.cards[b].n + " is already part of " + S.cards[a].n); return; }
  saveCard(a, { parent: b }, "Folded into " + S.cards[b].n);
}
function toggleLink(a, b) {
  if (a === b || !S.cards[a] || !S.cards[b]) return;
  if (linked(a, b)) {
    var ca = clone(S.cards[a]), cb = clone(S.cards[b]);
    ca.links = (ca.links || []).filter(function (k) { return k !== b; }); cb.links = (cb.links || []).filter(function (k) { return k !== a; });
    commit("Disconnected", [{ c: "cards", id: a, d: ca }, { c: "cards", id: b, d: cb }]);
  } else saveCard(a, { links: (S.cards[a].links || []).concat([b]) }, "Connected to " + S.cards[b].n);
}

/* ---------- spark: a question to get unstuck ---------- */
var SPARK = {
  grow: ["What is the smallest version of {a} you could finish in one sitting?", "Who besides you would want {a}, and what would they ask for first?",
    "What would make {a} more fun, even if it made it less useful?", "If you had to show {a} to someone this weekend, what would you cut?",
    "What part of {a} are you putting off, and what makes it heavy?", "What would {a} look like as a game, a video or a physical thing?",
    "What is the one question that has to be answered before {a} gets real?", "What already exists that is close to {a}, and what would you do differently?"],
  collide: ["What if {a} and {b} were one project?", "What could {a} borrow from {b}?", "Could {b} live inside {a} as a feature?",
    "What do {a} and {b} have in common that you haven't written down?", "If you could only keep one of {a} and {b}, which, and what does that tell you?"],
  wild: ["Name one thing you'd make if nobody would ever see it.", "What did you love doing years ago that quietly stopped?", "What could you teach in ten minutes?",
    "What is something you only watch or play that you could try making?", "Pick something you'd be bad at. What is the smallest first try?",
    "What would you build for one specific person you know?", "What keeps annoying you that a small tool could fix?", "What would you try if it only had to last a weekend?"]
};
function sparkRoll(mode) {
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  var cs = allCards(), m = mode || pick(["grow", "grow", "collide", "wild"]);
  if (m === "collide" && cs.length < 2) m = "grow";
  if (!cs.length) m = "wild";
  var a = m === "wild" ? "" : pick(cs).id, b = "";
  if (m === "collide") { do { b = pick(cs).id; } while (b === a); }
  var prev = P && P.kind === "spark" ? P.q : "", q, i = 0;
  do { q = pick(m === "wild" ? SPARK.wild.concat((W().settings || {}).sparks || []) : SPARK[m]); } while (q === prev && ++i < 6);
  return { kind: "spark", mode: m, pick: mode || "", a: a, b: b, q: q };
}
function sparkText() { var a = S.cards[P.a], b = S.cards[P.b]; return P.q.replace("{a}", a ? a.n : "this").replace("{b}", b ? b.n : "that"); }
function panelSpark() {
  var a = S.cards[P.a], b = S.cards[P.b];
  var q = esc(P.q).replace("{a}", "<b>" + esc(a ? a.n : "this") + "</b>").replace("{b}", "<b>" + esc(b ? b.n : "that") + "</b>");
  var modes = [["", "Surprise me"], ["grow", "Grow one"], ["collide", "Collide two"], ["wild", "Wildcard"]];
  var body = '<div class="flow">' + modes.map(function (m) { return '<button class="lane" data-act="spark" data-m="' + m[0] + '" aria-pressed="' + (P.pick === m[0]) + '">' + m[1] + "</button>"; }).join("") + "</div>" +
    '<p class="sparkq">' + q + "</p>" +
    [a, b].filter(Boolean).map(function (c) { return '<p class="hint"><b>' + esc(c.n) + ".</b> " + esc(c.intent || "") + "</p>"; }).join("") +
    '<textarea class="in" data-keep="sp" placeholder="Think out loud. A half answer is fine." style="min-height:130px;width:100%;margin-top:8px"></textarea>' +
    '<p class="hint">' + (a ? "Saving puts your answer in the notes of " + esc(a.n) + "." : "Saving puts your answer on the wall as a loose thought.") + "</p>" +
    (a && b ? '<div class="flow"><button class="btn" data-act="sparkconnect">' + (linked(P.a, P.b) ? "Disconnect them" : "Connect them") + '</button><button class="btn" data-act="sparkfold">Fold ' + esc(b.n) + " into " + esc(a.n) + "</button></div>" : "");
  return head("Spark", false) + '<div class="sbody">' + body + '</div><div class="sfoot"><button class="btn pri" data-act="sparknote">Save as a note</button><button class="btn" data-act="sparkidea">Make it an idea</button><span class="sp"></span><button class="btn" data-act="spark" data-m="' + esc(P.pick) + '">Another</button></div>';
}
function panelHelp() {
  var pg = pagesOf("_ws"), lg = Object.keys(S.log).map(function (k) { return S.log[k]; }).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); }).slice(0, 10);
  var b = '<div class="md"><p><b>The Wall</b> is where ideas live, in sections. Drag an idea where it makes sense; drop it on another to <b>connect</b> them (a line) or <b>fold</b> one into the other (it becomes a chip on the bigger one). Drag a section by its name to move everything in it, drag its edges to take in more, or minimise it. <b>Align</b> closes up the gaps inside each section, <b>Tidy by</b> rebuilds the sections from a label, and <b>Map</b> (bottom right) shows the whole wall. Drag the background to pan; Ctrl + scroll zooms. A new idea a chat makes lands in the section that matches its home.</p>' +
    "<p><b>Click an idea</b> for its summary: Now and Next in a sentence each, its counts, and a box for a note. <b>⤢</b> opens the full window with its pages and notes. If the summary says it is older than Where it stands, its chat updated the page but not the card: tell that chat to update the plan.</p>" +
    "<p><b>Two boxes, two jobs.</b> The box at the very top jots a <b>loose thought</b> onto the wall. The <b>notes bar</b> in the toolbar leaves a note for the next chat, general or on one idea; ⤢ beside it opens the list of what is waiting.</p>" +
    "<p><b>List</b> shows the same ideas in groups. <b>Notes</b> sorts every note: for review, loose, on ideas, and done. <b>Spark</b> asks a random question to get you moving. <b>Handoff</b> (in an idea's window) builds one document with everything on it for a new chat.</p>" +
    "<p>Keys: <code>/</code> note for the next chat, <code>c</code> loose thought, <code>Ctrl+Z</code> undo, <code>Esc</code> close.</p></div>";
  b += '<div class="sec"><h4>Guide pages</h4><div class="flow">' + pg.map(function (p) { return '<button class="lk" data-act="page" data-id="' + p.id + '">' + esc(p.title) + "</button>"; }).join("") + '<button class="btn" data-act="pagenew" data-id="_ws">+ Guide page</button></div></div>';
  b += '<div class="sec"><h4>Recent changes</h4>' + lg.map(function (l) { return '<p style="margin:6px 0"><span class="kind ' + (l.by === "claude" ? "claude" : "") + '">' + esc(who(l.by)) + "</span> " + esc(l.text) + "</p>"; }).join("") + "</div>";
  return head("How this works", false) + '<div class="sbody">' + b + '</div><div class="sfoot"><button class="btn" data-act="close">Close</button></div>';
}
function panelPage() {
  var p = S.pages[P.id]; if (!p) return panelHelp();
  return head(p.title, false) + '<div class="sbody"><div class="md">' + md(p.md) + '</div><p class="hint">Written by ' + esc(who(p.by)) + ", updated " + rel(p.updated) + '.</p></div><div class="sfoot"><button class="btn pri" data-act="pageedit" data-id="' + P.id + '">Edit</button><button class="btn" data-act="help">Back</button></div>';
}
function cardSelect(act, attrs, pick) {
  return '<select class="in" data-ch="' + act + '" ' + (attrs || "") + '><option value="">' + esc(pick || "Choose a card…") + "</option>" + allCards().map(function (c) { return '<option value="' + c.id + '">' + esc(c.n) + "</option>"; }).join("") + "</select>";
}
function noteRow(n, showCard) {
  var c = n.card && S.cards[n.card];
  return '<div class="note' + (n.done ? " done" : "") + '"><div class="m"><span class="kind ' + esc(n.kind) + '">' + esc(n.kind) + '</span><span class="kind ' + (n.by === "claude" ? "claude" : "") + '">' + esc(who(n.by)) + "</span><span>" + rel(n.at) + "</span>" +
    (showCard ? (c ? '<button class="lk" data-act="open" data-id="' + n.card + '" data-tab="notes">' + esc(c.n) + "</button>" : '<span class="kind">Loose</span>') : "") + "</div>" +
    '<div class="txt">' + esc(n.text) + '</div><div class="flow">' +
    '<button class="btn" data-act="notedone" data-id="' + n.id + '">' + (n.done ? "Reopen" : "Done") + "</button>" +
    (!c ? cardSelect("noteassign", 'data-id="' + n.id + '"', "File under…") + '<button class="btn" data-act="notecard" data-id="' + n.id + '">Make it an idea</button>' : "") +
    '<button class="btn" data-act="notedel" data-id="' + n.id + '">Delete</button></div></div>';
}
/* Notes page (the owner, Nov 20): tiles that flow across the width in columns, like a pinboard, instead of one long list.
   Each tile shows its kind as a coloured edge; the buttons stay quiet until you point at the tile. */
function noteTile(n) {
  var c = n.card && S.cards[n.card], k = n.kind || "note";
  return '<div class="nt k-' + esc(k) + (n.done ? " done" : "") + (c ? "" : " loose") + (n.by === "claude" ? " ai" : "") + '">' +
    (c ? '<button class="ncard" data-act="open" data-id="' + n.card + '" data-tab="notes">' + esc(c.n) + "</button>" : '<span class="ncard lz">' + (k === "review" ? "General, for the next chat" : "Loose thought") + "</span>") + (k === "review" ? refLine(n) : "") +
    '<div class="txt">' + esc(n.text) + '</div><div class="nf"><span class="nmeta"><i class="kd"></i>' + esc(k) + " · <span class=\"who\">" + esc(who(n.by)) + "</span> · " + rel(n.at) + "</span>" +
    (k !== "review" && !n.done ? '<div class="nln">' + xnLine("n:" + n.id) + "</div>" : "") + '<span class="na">' +
    '<button class="btn" data-act="notedone" data-id="' + n.id + '">' + (n.done ? "Reopen" : "Done") + "</button>" +
    (!c ? cardSelect("noteassign", 'data-id="' + n.id + '"', "File under…") + '<button class="btn" data-act="notecard" data-id="' + n.id + '">Make it an idea</button>' : "") +
    '<button class="btn ghost" data-act="notedel" data-id="' + n.id + '" title="Delete">Delete</button></span></div></div>';
}
/* Notes page (the owner, Nov 20): grouped by what each note is for. Review notes wait on a chat, loose ones aren't filed,
   card notes are the long-standing ones, and done ones can be cleared. A chat can re-sort them by changing kind, card or done. */
function viewNotes() {
  var all = allNotes().filter(function (n) { return !U.nkind || n.kind === U.nkind; });
  var groups = [
    ["For review", "Waiting on the next chat", all.filter(function (n) { return n.kind === "review" && !n.done; })],
    ["Loose", "Not filed under an idea yet", all.filter(function (n) { return !n.card && n.kind !== "review" && !n.done; })],
    ["On ideas", "Long-standing notes on a card", all.filter(function (n) { return n.card && n.kind !== "review" && !n.done; })],
    ["Done", "Settled. Safe to clear", all.filter(function (n) { return n.done; })]
  ];
  function cnt(k) { return allNotes().filter(function (n) { return !n.done && (!k || n.kind === k); }).length; }
  return '<div class="nbar"><button class="lane" data-act="nkind" data-v="" aria-pressed="' + (!U.nkind) + '">All <span class="tok">' + cnt("") + "</span></button>" +
    KINDS.map(function (k) { return '<button class="lane k-' + k + '" data-act="nkind" data-v="' + k + '" aria-pressed="' + (U.nkind === k) + '"><i class="kd"></i>' + k + ' <span class="tok">' + cnt(k) + "</span></button>"; }).join("") + "</div>" +
    groups.map(function (g, i) {
      var done = i === 3, shut = done && !U.ndone;
      return '<section class="ngroup"><div class="gh"><h2>' + g[0] + '</h2><span class="tok">' + g[2].length + '</span><span class="hint">' + g[1] + '</span><span class="rule"></span>' +
        (done && g[2].length ? '<button class="lane" data-act="ndone" aria-pressed="' + U.ndone + '">' + (U.ndone ? "Hide" : "Show") + "</button>" : "") + "</div>" +
        (shut ? "" : g[2].length ? '<div class="ntiles">' + g[2].map(noteTile).join("") + "</div>" : '<p class="hint" style="margin:0 0 8px">Nothing here.</p>') + "</section>";
    }).join("");
}
function renderMain() {
  var o = $("out");
  if (st.seeding) { o.innerHTML = '<p class="empty">' + esc(st.seeding) + "</p>"; return; }
  if (!st.ready) { o.innerHTML = '<p class="empty">' + (st.fail ? "" : "Loading…") + "</p>"; return; }
  if (drag && drag.moved && !drag.pan) return;
  var v = U.view;
  if (v !== "wall") pop = null;
  o.innerHTML = v === "notes" ? viewNotes() : v === "list" ? viewBoard() : viewWall();
  if (v !== "notes" && v !== "list") wallAfter();
}

/* ---------- side panel ---------- */
function keepInputs(el) {
  var m = {}, act = document.activeElement, fk = act && act.getAttribute && act.getAttribute("data-keep");
  el.querySelectorAll("[data-keep]").forEach(function (i) { m[i.getAttribute("data-keep")] = i.value; });
  return function () {
    el.querySelectorAll("[data-keep]").forEach(function (i) { var k = i.getAttribute("data-keep"); if (m[k] != null) i.value = m[k]; if (k === fk) i.focus(); });
  };
}
function head(title, nav) {
  return '<div class="shead">' + (nav ? '<button class="ic" data-act="prev" title="Previous card" aria-label="Previous card">‹</button><button class="ic" data-act="next" title="Next card" aria-label="Next card">›</button>' : "") +
    "<h2>" + esc(title) + '</h2><button class="ic" data-act="close" title="Close" aria-label="Close">✕</button></div>';
}
function field(label, inner) { return '<label class="f">' + esc(label) + inner + "</label>"; }
function inp(path, val, ph) { return '<input class="in" data-b="' + path + '" value="' + esc(val == null ? "" : val) + '" placeholder="' + esc(ph || "") + '">'; }
function area(path, val, ph) { return '<textarea class="in" data-b="' + path + '" placeholder="' + esc(ph || "") + '">' + esc(val == null ? "" : val) + "</textarea>"; }
function panelCard() {
  var c = Object.assign({ id: P.id }, S.cards[P.id]), w = W(), pgs = pagesOf(c.id), ns = notesOf(c.id), tab = P.tab || "card";
  var tabs = '<button data-act="tab" data-t="card" class="' + (tab === "card" ? "on" : "") + '">Idea</button><button data-act="tab" data-t="notes" class="' + (tab === "notes" ? "on" : "") + '">Notes ' + ns.filter(function (n) { return !n.done; }).length + "</button>" +
    pgs.map(function (p) { return '<button data-act="tab" data-t="' + p.id + '" class="' + (tab === p.id ? "on" : "") + '">' + esc(p.title) + "</button>"; }).join("") + '<button data-act="pagenew" data-id="' + c.id + '" title="Add a page">+ Page</button>';
  var b = "";
  if (tab === "notes") {
    b = '<div class="addrow"><select class="in" data-keep="nk">' + KINDS.map(function (k) { return "<option>" + k + "</option>"; }).join("") + '</select><textarea class="in" data-keep="nt" data-enter="addnote" placeholder="Write a note. Ctrl+Enter adds it." style="min-height:60px"></textarea><button class="btn pri" data-act="addnote">Add</button></div>' +
      (ns.length ? '<div class="ntiles">' + ns.map(noteTile).join("") + "</div>" : '<p class="hint">No notes yet. Notes you write are marked as yours; notes a Claude chat writes are marked as Claude\'s.</p>');
  } else if (tab !== "card" && S.pages[tab]) {
    b = '<div class="flow" style="justify-content:flex-end"><button class="btn" data-act="pageedit" data-id="' + tab + '">Edit page</button></div><div class="md">' + md(S.pages[tab].md) + '</div><p class="hint">Written by ' + esc(who(S.pages[tab].by)) + ", updated " + rel(S.pages[tab].updated) + ".</p>";
  } else {
    b = '<div class="sec lead"><div class="flow">' + w.dims.map(function (d) { return chip(d, c); }).join(" ") + '</div><h4>What it is</h4><p>' + esc(c.intent) + "</p></div>";
    if (isKid(c)) b += '<div class="sec"><h4>Part of</h4><div class="flow"><button class="lk" data-act="open" data-id="' + c.parent + '">' + esc(S.cards[c.parent].n) + '</button><button class="btn" data-act="unfold" data-id="' + c.id + '">Pull back out</button></div></div>';
    var kids = descOf(c.id);
    if (kids.length) b += '<div class="sec"><h4>Folded into this</h4><div class="flow">' + kids.map(function (k) { return '<button class="lk" data-act="open" data-id="' + k.id + '">' + esc(k.n) + "</button>"; }).join("") + "</div></div>";
    b += '<div class="sec"><h4>Next move</h4>' + (c.next ? '<p class="pbox nx2">' + esc(c.next) + "</p>" : '<p class="hint">Not written yet. Edit the card to add one.</p>') + "</div>";
    b += '<div class="sec"><h4>Steps</h4>' + stepsHTML(c, true) + '<div class="addrow"><input class="in" data-keep="st" data-enter="stepadd" placeholder="Add a step. The first unchecked one is where to resume."><button class="btn" data-act="stepadd">Add</button></div></div>';
    if (c.status) b += '<div class="sec"><h4>Where it stands</h4><p>' + esc(c.status) + "</p></div>";
    if (c.note) b += '<div class="sec"><h4>Worth knowing</h4><p class="pbox fl">' + esc(c.note) + "</p></div>";
    var fk = Object.keys(c.fields || {});
    if (fk.length) b += '<div class="sec"><h4>Details</h4>' + fk.map(function (k) { return "<p><b>" + esc(k) + ":</b> " + esc(c.fields[k]) + "</p>"; }).join("") + "</div>";
    var links = (c.links || []).filter(function (k) { return S.cards[k]; });
    if (links.length) b += '<div class="sec"><h4>Connects to</h4><div class="flow">' + links.map(function (k) { return '<button class="lk" data-act="open" data-id="' + k + '">' + esc(S.cards[k].n) + "</button>"; }).join("") + "</div></div>";
    var th = (w.threads || []).filter(function (t) { return t.nodes.indexOf(c.id) >= 0; });
    if (th.length) b += '<div class="sec"><h4>Part of</h4>' + th.map(function (t) { return "<p><b>" + esc(t.t) + '.</b> <span class="hint">' + esc(t.d) + "</span></p>"; }).join("") + "</div>";
    if (c.src) b += '<div class="sec"><h4>Sources</h4><p class="hint">' + esc(c.src) + "</p></div>";
    if (!isKid(c)) b += '<div class="sec"><h4>Organize</h4><select class="in" data-ch="foldinto" data-id="' + c.id + '"><option value="">Fold into a bigger idea…</option>' + wallCards().filter(function (o) { return o.id !== c.id; }).map(function (o) { return '<option value="' + o.id + '">' + esc(o.n) + "</option>"; }).join("") + "</select></div>";
    b += '<p class="hint">Touched ' + rel(touched(c)) + ". Id: <code>" + esc(c.id) + "</code></p>";
  }
  var f = '<button class="btn pri" data-act="edit" data-id="' + c.id + '">Edit</button><button class="btn" data-act="handoff" data-id="' + c.id + '">Handoff</button><button class="btn" data-act="kickoff" data-id="' + c.id + '">Copy kickoff</button>' +
    '<button class="btn" data-act="jump" data-id="' + c.id + '">Show on wall</button><button class="btn warn" data-act="archive" data-id="' + c.id + '">Archive</button>';
  return head(c.n, true).replace('<button class="ic" data-act="close"', '<div class="wnb"><textarea class="in" data-xn="' + esc(c.id) + '" data-enter="xnadd" data-k="' + esc(c.id) + '" rows="2" placeholder="Note on this idea for the next chat… (Ctrl+Enter)"></textarea><button class="btn pri" data-act="xnadd" data-k="' + esc(c.id) + '">Add</button></div><button class="ic" data-act="close"') + '<div class="stabs">' + tabs + '</div><div class="sbody' + (tab === "card" ? " cols" : tab === "notes" ? " ntab" : " page") + '">' + b + '</div><div class="sfoot">' + f + "</div>";
}
function panelEdit() {
  var d = P.draft, w = W(), others = allCards().filter(function (c) { return c.id !== P.id; });
  var b = field("Name", inp("n", d.n, "What is it called?")) + field("What it is", area("intent", d.intent, "One or two sentences.")) +
    field("Next move", area("next", d.next, "The very next thing that would move it forward.")) + field("Where it stands", area("status", d.status)) +
    field("Worth knowing", area("note", d.note, "A warning, a catch, a reminder.")) +
    w.dims.map(function (dm) {
      return field(dm.label, '<select class="in" style="width:100%" data-b="dims.' + dm.id + '"><option value="">Not set</option>' + dm.opts.map(function (o) { return '<option value="' + o.id + '"' + (d.dims[dm.id] === o.id ? " selected" : "") + ">" + esc(o.label) + "</option>"; }).join("") + "</select>");
    }).join("") +
    field("Sources", inp("src", d.src)) +
    '<div class="sec"><h4>Details (your own fields)</h4>' + d.fl.map(function (r, i) { return '<div class="frow">' + inp("fl." + i + ".k", r.k, "Label") + inp("fl." + i + ".v", r.v, "Value") + '<button class="ic" data-act="fielddel" data-i="' + i + '" aria-label="Remove field">✕</button></div>'; }).join("") + '<button class="btn" data-act="fieldadd">+ Field</button></div>' +
    '<div class="sec"><h4>Connects to</h4><div class="flow">' + d.links.filter(function (k) { return S.cards[k]; }).map(function (k) { return '<span class="tg">' + esc(S.cards[k].n) + ' <button class="x" style="border:0;background:none;cursor:pointer;color:inherit" data-act="linkdel" data-id="' + k + '" aria-label="Remove link">✕</button></span>'; }).join("") + "</div>" +
    '<select class="in" data-ch="linkadd"><option value="">Add a connection…</option>' + others.filter(function (c) { return d.links.indexOf(c.id) < 0; }).map(function (c) { return '<option value="' + c.id + '">' + esc(c.n) + "</option>"; }).join("") + "</select></div>";
  return head(P.id ? "Edit: " + (S.cards[P.id] || {}).n : "New idea", false) + '<div class="sbody">' + b + '</div><div class="sfoot"><button class="btn pri" data-act="save">Save</button><button class="btn" data-act="cancel">Cancel</button></div>';
}
function panelPageNew() {
  return head("New page", false) + '<div class="sbody">' + field("Title (two to four words)", '<input class="in" data-keep="pt" placeholder="Plan">') +
    '<div class="sec"><h4>Start from</h4><div class="flow">' + Object.keys(TEMPLATES).map(function (k) { return '<button class="btn" data-act="pagecreate" data-t="' + k + '">' + TEMPLATES[k][0] + "</button>"; }).join("") + '</div><p class="hint">Pages hold the longer writing: a brief, a plan, a decision log. Keep one subject per page.</p></div></div><div class="sfoot"><button class="btn" data-act="cancel">Cancel</button></div>';
}
function panelPageEdit() {
  var d = P.draft;
  return head("Edit page", false) + '<div class="sbody">' + field("Title", inp("title", d.title)) + field("Text (Markdown: # headings, - lists, **bold**)", '<textarea class="in" data-b="md" style="min-height:52vh;font-family:var(--mono);font-size:13.5px">' + esc(d.md) + "</textarea>") +
    '</div><div class="sfoot"><button class="btn pri" data-act="pagesave">Save</button><button class="btn" data-act="cancel">Cancel</button><span class="sp"></span><button class="btn warn" data-act="pagedel">Delete page</button></div>';
}
function panelHandoff() {
  var c = S.cards[P.id], text = handoffMD(P.id);
  return head("Handoff: " + c.n, false) + '<div class="sbody"><p class="hint">One document with everything on this card: summary, next move, steps, notes, connections and every page. ' + text.length.toLocaleString() + ' characters. Paste it into a new session or save it as a file.</p><div class="md">' + md(text) + "</div></div>" +
    '<div class="sfoot"><button class="btn pri" data-act="hcopy">Copy document</button><button class="btn" data-act="hsave">Save as .md</button><button class="btn" data-act="open" data-id="' + P.id + '">Back to card</button></div>';
}
function panelSettings() {
  var d = P.draft, arch = allCards(true).filter(function (c) { return c.archived; }), b = "";
  b += '<div class="sec"><h4>This planner</h4>' + field("Name", inp("name", d.name)) + field("Tagline", inp("tagline", d.tagline)) + field("Your name (shown on your notes)", inp("settings.owner", d.settings.owner)) +
    field("This planner's link (used by Copy kickoff)", inp("settings.link", d.settings.link, "https://…")) +
    field("Rules for AI chats (added to every handoff)", '<textarea class="in" data-b="settings.preamble" style="min-height:130px">' + esc(d.settings.preamble) + "</textarea>") + "</div>";
  b += '<div class="sec"><h4>Labels</h4><p class="hint">Sets of labels an idea can carry. The first set gives ideas their colour and drives the filter buttons. Tick Resting for the ones that hold ideas you are not working on.</p>' + d.dims.map(function (dm, i) {
    return '<div class="dimbox"><div class="frow">' + inp("dims." + i + ".label", dm.label, "Label set name") + '<button class="ic" data-act="dimup" data-i="' + i + '" title="Move up" aria-label="Move up">↑</button><button class="ic" data-act="dimdel" data-i="' + i + '" title="Remove dimension" aria-label="Remove dimension">✕</button></div>' +
      dm.opts.map(function (o, j) {
        var pth = "dims." + i + ".opts." + j;
        return '<div class="frow"><input type="color" data-b="' + pth + '.c" value="' + esc(o.c || "#8b8fa3") + '" title="Colour" aria-label="Colour">' + inp(pth + ".label", o.label, "Option") + inp(pth + ".d", o.d, "What it means") +
          (i === 0 ? '<label class="hint" style="white-space:nowrap"><input type="checkbox" data-b="' + pth + '.rest"' + (o.rest ? " checked" : "") + "> Resting</label>" : "") +
          '<button class="ic" data-act="optup" data-i="' + i + '" data-j="' + j + '" aria-label="Move up">↑</button><button class="ic" data-act="optdel" data-i="' + i + '" data-j="' + j + '" aria-label="Remove option">✕</button></div>';
      }).join("") + '<button class="btn" data-act="optadd" data-i="' + i + '">+ Option</button></div>';
  }).join("") + '<button class="btn" data-act="dimadd">+ Label set</button><p class="hint">Ideas that used a removed option show under "Not set"; nothing is deleted.</p></div>';
  b += '<div class="sec"><h4>Threads</h4>' + d.threads.map(function (t, i) {
    return '<div class="dimbox"><div class="frow">' + inp("threads." + i + ".t", t.t, "Thread name") + '<button class="ic" data-act="thrdel" data-i="' + i + '" aria-label="Remove thread">✕</button></div>' + area("threads." + i + ".d", t.d, "How these cards feed each other") +
      '<div class="flow">' + t.nodes.filter(function (k) { return S.cards[k]; }).map(function (k, j) { return '<span class="tg">' + esc(S.cards[k].n) + ' <button style="border:0;background:none;cursor:pointer;color:inherit" data-act="thrnodedel" data-i="' + i + '" data-id="' + k + '" aria-label="Remove">✕</button></span>'; }).join("") + "</div>" + cardSelect("thrnodeadd", 'data-i="' + i + '"', "Add a card…") + "</div>";
  }).join("") + '<button class="btn" data-act="thradd">+ Thread</button></div>';
  b += '<div class="sec"><h4>Data</h4><div class="flow"><button class="btn" data-act="exportj">Export everything (.json)</button><button class="btn" data-act="exportcopy">Copy export</button><button class="btn" data-act="importpick">Import…</button></div>' +
    (P.imp ? '<div class="dimbox"><p>This file has <span class="tok">' + Object.keys(P.imp.cards || {}).length + '</span> cards, <span class="tok">' + Object.keys(P.imp.pages || {}).length + '</span> pages and <span class="tok">' + Object.keys(P.imp.notes || {}).length + '</span> notes. Importing merges by id: matching items are updated, new ones are added, nothing is deleted.' + (P.imp.meta && P.imp.meta.main ? " Its dimensions and settings replace the current ones." : "") + '</p><div class="flow"><button class="btn pri" data-act="importgo">Import it</button><button class="btn" data-act="importno">Cancel</button></div></div>' : "") +
    '<p class="hint">' + (st.mode === "cloud" ? "Saved in this artifact's storage. You and Claude chats see the same data." : "Saved in this browser only.") + "</p></div>";
  b += '<div class="sec"><h4>Archived ideas <span class="tok">' + arch.length + "</span></h4>" + (arch.length ? arch.map(function (c) {
    return '<div class="rowl"><span class="t">' + esc(c.n) + '</span><button class="btn" data-act="restore" data-id="' + c.id + '">Restore</button><button class="btn warn" data-act="purge" data-id="' + c.id + '">' + (P.sure === c.id ? "Sure? Delete forever" : "Delete forever") + "</button></div>";
  }).join("") : '<p class="hint">None.</p>') + "</div>";
  return head("Settings", false) + '<div class="sbody">' + b + '</div><div class="sfoot"><button class="btn pri" data-act="ssave">Save settings</button><button class="btn" data-act="cancel">Close</button></div>';
}
/* Settings, Help and Spark open in the side panel; an idea, its pages, edits and handoff open in a large centred window (the owner, Nov 20). */
var SIDE = { settings: 1, help: 1, spark: 1 };
function panelEl() { return P && SIDE[P.kind] ? $("side") : $("modal"); }
function renderPanel(force) {
  var side = $("side"), mo = $("modal");
  if (!P || !st.ready) { side.classList.remove("on"); side.innerHTML = ""; mo.classList.remove("on"); mo.innerHTML = ""; mo.setAttribute("aria-hidden", "true"); document.body.classList.remove("winopen"); return; }
  var inSide = !!SIDE[P.kind], el = inSide ? side : mo, other = inSide ? mo : side;
  other.classList.remove("on"); other.innerHTML = "";
  document.body.classList.toggle("winopen", !inSide);
  var editing = { edit: 1, pageedit: 1, settings: 1, pagenew: 1 }[P.kind];
  var host = inSide ? el : el.querySelector(".win");
  if (editing && !force && host && host.innerHTML) return;
  if (P.kind === "card" && !S.cards[P.id]) { P = null; renderPanel(true); return; }
  var restore = force || !host ? null : keepInputs(host), sc = host && host.querySelector(".sbody"), top = sc && !force ? sc.scrollTop : 0;
  var html = P.kind === "edit" ? panelEdit() : P.kind === "pageedit" ? panelPageEdit() : P.kind === "pagenew" ? panelPageNew() : P.kind === "handoff" ? panelHandoff() : P.kind === "settings" ? panelSettings() : P.kind === "spark" ? panelSpark() : P.kind === "help" ? panelHelp() : P.kind === "page" ? panelPage() : panelCard();
  if (inSide) el.innerHTML = html;
  else {
    var cc = (P.kind === "card" || P.kind === "edit" || P.kind === "page") && S.cards[P.id || P.card], lo = cc && optOf(primary(), cv(cc, primary().id));
    el.innerHTML = '<div class="win k-' + esc(P.kind) + '" role="dialog" aria-modal="true" style="--c:' + esc((lo && lo.c) || "var(--accent)") + '">' + html + "</div>"; el.setAttribute("aria-hidden", "false");
  }
  el.classList.add("on");
  host = inSide ? el : el.querySelector(".win");
  if (restore) restore();
  sc = host.querySelector(".sbody"); if (sc && top) sc.scrollTop = top;
}
function render() { if (!W()) { renderChrome(); renderMain(); return; } renderChrome(); renderReview(); topHeight(); renderMain(); renderPanel(false); }
function setPanel(p) { P = p; renderMain(); renderChrome(); renderPanel(true); }
function openCard(id, tab) { if (!S.cards[id]) return; setPanel({ kind: "card", id: id, tab: tab || "card" }); }
function stepCard(dir) {
  var ids = Array.prototype.map.call(document.querySelectorAll("#out [data-card]"), function (c) { return c.getAttribute("data-card"); });
  if (!ids.length) ids = visibleCards().map(function (c) { return c.id; });
  if (!ids.length) return;
  var i = ids.indexOf(P.id); i = i < 0 ? 0 : (i + dir + ids.length) % ids.length;
  openCard(ids[i]); var el = $("p-" + ids[i]); if (el && U.view === "list") el.scrollIntoView({ block: "nearest" });
}
function jump(id) {
  id = topOf(id);
  U.q = ""; $("q").value = ""; U.off = {}; U.view = "wall"; lsSet("wp_view", "wall"); render();
  var box = $("wall"), p = wallLayout().pos[id]; if (!box || !p || !wv) return;
  wv.x = box.clientWidth / 2 - (p.x + SW / 2) * wv.z; wv.y = box.clientHeight / 2 - (p.y + SH / 2) * wv.z; wallKeep(); wallApply();
  var el = $("p-" + id); if (el) { el.classList.add("flash"); setTimeout(function () { el.classList.remove("flash"); }, 1400); }
}

/* ---------- actions ---------- */
function draftOfCard(id) {
  var c = id ? clone(S.cards[id]) : { n: "", intent: "", status: "", next: "", note: "", src: "", dims: {}, links: [], fields: {}, steps: [], focus: false, archived: false, started: "" };
  c.dims = c.dims || {}; c.links = c.links || [];
  c.fl = Object.keys(c.fields || {}).map(function (k) { return { k: k, v: c.fields[k] }; });
  if (!id) c.dims[primary().id] = (primary().opts[0] || {}).id || "";
  return c;
}
var ACT = {
  view: function (t) { U.view = t.dataset.v; lsSet("wp_view", U.view); render(); window.scrollTo(0, 0); },
  /* v8.8 (the owner, Dec 2): opening the full window puts the expanded box back, so closing the window shows the plain wall. */
  open: function (t) { if (U.exp) U.exp = ""; openCard(t.dataset.id, t.dataset.tab); },
  tab: function (t) { P.tab = t.dataset.t; renderPanel(true); },
  close: function () { setPanel(null); },
  cancel: function () { if (P && P.back) openCard(P.back, P.backTab); else setPanel(null); },
  prev: function () { stepCard(-1); }, next: function () { stepCard(1); },
  jump: function (t) { jump(t.dataset.id); },
  menu: function () { $("menu").classList.toggle("on"); },
  theme: function (t) { applyTheme(t.dataset.v, document.documentElement.getAttribute("data-density")); renderChrome(); },
  density: function (t) { applyTheme(designKey(curDesign()), t.dataset.v); renderChrome(); },
  dpart: function (t) { var d = curDesign(); d[t.dataset.k] = t.dataset.v; applyTheme(designKey(d), document.documentElement.getAttribute("data-density")); renderChrome(); },
  lane: function (t) { U.off[t.dataset.h] = !U.off[t.dataset.h]; render(); },
  reset: function () { U.q = ""; $("q").value = ""; U.off = {}; render(); },
  nkind: function (t) { U.nkind = t.dataset.v; renderMain(); },
  ninbox: function () { U.ninbox = !U.ninbox; renderMain(); },
  ndone: function () { U.ndone = !U.ndone; renderMain(); },
  undo: function () { var u = undo.pop(); if (!u) return; commit(null, u.inv, true); toast("Undone"); },
  help: function () { setPanel({ kind: "help" }); },
  page: function (t) { setPanel({ kind: "page", id: t.dataset.id }); },
  unfold: function (t) { saveCard(t.dataset.id, { parent: "" }, "Pulled back out"); renderPanel(true); },
  wclose: function () { pop = null; renderMain(); },
  wconnect: function (t) { pop = null; toggleLink(t.dataset.a, t.dataset.b); },
  wfold: function (t) { pop = null; foldInto(t.dataset.a, t.dataset.b); renderMain(); },
  wlines: function () { U.lines = !U.lines; lsSet("wp_lines", U.lines ? "1" : ""); render(); },
  wzin: function () { wallZoom(1.2); }, wzout: function () { wallZoom(1 / 1.2); }, wfit: function () { wallFit(true); },
  wladd: function () {
    var box = $("wall"); if (!box || !wv) return;
    var r = box.getBoundingClientRect(), id = uid("w"), x = Math.round((r.width / 2 - wv.x) / wv.z) - 50, y = Math.round((90 - wv.y) / wv.z);
    pop = { kind: "label", id: id, x: r.left + r.width / 2, y: r.top + 100, fresh: true };
    wallSave(null, function (L) { L.labels[id] = { t: "New section", x: snap(x), y: snap(y), ids: [], nids: [] }; });
  },
  wlsave: function (t) {
    var i = $("wlin"), v = i ? i.value.trim() : "", id = t.dataset.id; pop = null;
    wallSave(null, function (L) { if (!L.labels[id]) return; if (v) { L.labels[id].t = v; delete L.labels[id].auto; } else delete L.labels[id]; });
  },
  wlmin: function (t) { var id = t.dataset.id; pop = null; wallSave(null, function (L) { if (L.labels[id]) { if (L.labels[id].min) delete L.labels[id].min; else L.labels[id].min = true; } }); },
  wldel: function (t) { var id = t.dataset.id; pop = null; wallSave("Label removed", function (L) { delete L.labels[id]; }); },
  spark: function (t) { setPanel(sparkRoll(t.dataset.m || "")); },
  sparknote: function () {
    var tx = panelEl().querySelector('[data-keep="sp"]'), v = tx ? tx.value.trim() : ""; if (!v) { toast("Write something first"); return; }
    tx.value = ""; addNote(P.a || "", sparkText() + "\n" + v, "idea");
  },
  sparkidea: function () {
    var tx = panelEl().querySelector('[data-keep="sp"]'), v = tx ? tx.value.trim() : "", d = draftOfCard(null), rest = primary().opts.filter(function (o) { return o.rest; })[0];
    d.n = v.split("\n")[0].slice(0, 60); d.intent = v; d.note = "Came from a spark: " + sparkText();
    if (rest) d.dims[primary().id] = rest.id;
    if (P.a && P.mode === "grow") d.links = [P.a];
    setPanel({ kind: "edit", id: null, draft: d });
  },
  sparkconnect: function () { toggleLink(P.a, P.b); renderPanel(true); },
  sparkfold: function () { foldInto(P.b, P.a); renderPanel(true); },
  newcard: function () { setPanel({ kind: "edit", id: null, draft: draftOfCard(null) }); },
  edit: function (t) { setPanel({ kind: "edit", id: t.dataset.id, draft: draftOfCard(t.dataset.id), back: t.dataset.id }); },
  fieldadd: function () { P.draft.fl.push({ k: "", v: "" }); renderPanel(true); },
  fielddel: function (t) { P.draft.fl.splice(+t.dataset.i, 1); renderPanel(true); },
  linkdel: function (t) { P.draft.links = P.draft.links.filter(function (k) { return k !== t.dataset.id; }); renderPanel(true); },
  save: function () {
    var d = P.draft; if (!String(d.n).trim()) { toast("Give it a name first"); return; }
    var id = P.id || newCardId(d.n), c = clone(d);
    c.fields = {}; d.fl.forEach(function (r) { if (String(r.k).trim()) c.fields[r.k.trim()] = r.v; }); delete c.fl; delete c.id;
    Object.keys(c.dims).forEach(function (k) { if (!c.dims[k]) delete c.dims[k]; });
    var isNew = !P.id, fromNote = P.fromNote, ops;
    if (isNew) { c.created = now(); c.order = allCards(true).length; }
    c.updated = now();
    ops = [{ c: "cards", id: id, d: c }];
    if (fromNote && S.notes[fromNote]) { var n = clone(S.notes[fromNote]); n.card = id; ops.push({ c: "notes", id: fromNote, d: n }); }
    P = { kind: "card", id: id, tab: "card" };
    commit(isNew ? "Idea added" : "Saved", ops);
    renderPanel(true);
  },
  archive: function (t) { var id = t.dataset.id; P = null; saveCard(id, { archived: true, focus: false }, "Archived. Restore it from Settings"); renderPanel(true); },
  restore: function (t) { saveCard(t.dataset.id, { archived: false }, "Restored"); renderPanel(true); },
  purge: function (t) {
    var id = t.dataset.id; if (P.sure !== id) { P.sure = id; renderPanel(true); return; }
    var ops = [{ c: "cards", id: id, d: null }];
    pagesOf(id).forEach(function (p) { ops.push({ c: "pages", id: p.id, d: null }); });
    notesOf(id).forEach(function (n) { ops.push({ c: "notes", id: n.id, d: null }); });
    P.sure = null; commit("Deleted", ops); renderPanel(true);
  },
  stepadd: function () { var i = panelEl().querySelector('[data-keep="st"]'), v = i && i.value.trim(); if (!v) return; var s = clone(S.cards[P.id].steps || []); s.push({ t: v, done: false }); i.value = ""; saveCard(P.id, { steps: s }, null, true); },
  steptoggle: function (t) { var s = clone(S.cards[t.dataset.id].steps || []), i = +t.dataset.i; s[i].done = !s[i].done; saveCard(t.dataset.id, { steps: s }, null, true); },
  stepdel: function (t) { var s = clone(S.cards[t.dataset.id].steps || []); s.splice(+t.dataset.i, 1); saveCard(t.dataset.id, { steps: s }, "Step removed"); },
  addnote: function () { var el = panelEl(), tx = el.querySelector('[data-keep="nt"]'), k = el.querySelector('[data-keep="nk"]'); if (!tx || !tx.value.trim()) return; var v = tx.value; tx.value = ""; addNote(P.id, v, k.value); },
  nbadd: function () { var v = U.nbt.trim(); if (!v) { toast("Write something first"); return; } U.nbt = ""; addNote(U.nbc, v, "review"); },
  nbpop: function () { U.nbpop = !U.nbpop; renderReview(); topHeight(); var b = $("nbbig"); if (b) b.focus(); },
  xnadd: function (t) {
    var tx = t.hasAttribute("data-xn") ? t : t.parentNode.querySelector("[data-xn]"), v = tx && tx.value.trim(); if (!v) { toast("Write something first"); return; }
    var k = t.dataset.k, on = k.indexOf("n:") === 0 && S.notes[k.slice(2)]; tx.value = "";
    if (on) addNote(on.card || "", v, "review", { ref: k.slice(2) }); else addNote(k, v, "review");
  },
  walign: function () { alignWall(); },
  xclose: function () { U.exp = ""; renderMain(); },
  wmini: function () { U.mini = !U.mini; lsSet("wp_mini", U.mini ? "1" : ""); renderMain(); },
  rowexp: function (t) { var id = t.dataset.id; U.exp = U.exp === id ? "" : id; renderMain(); },
  notedone: function (t) { var n = clone(S.notes[t.dataset.id]); n.done = !n.done; commit(null, [{ c: "notes", id: t.dataset.id, d: n }], true); },
  notedel: function (t) { commit("Note deleted", [{ c: "notes", id: t.dataset.id, d: null }]); },
  notecard: function (t) {
    var n = S.notes[t.dataset.id], name = n.text.split("\n")[0].slice(0, 60), d = draftOfCard(null);
    var rest = primary().opts.filter(function (o) { return o.rest; })[0]; if (rest) d.dims[primary().id] = rest.id;
    d.n = name; d.intent = n.text; pop = null; setPanel({ kind: "edit", id: null, draft: d, fromNote: t.dataset.id });
  },
  pagenew: function (t) { setPanel({ kind: "pagenew", card: t.dataset.id, back: t.dataset.id === "_ws" ? null : t.dataset.id }); },
  pagecreate: function (t) {
    var ti = panelEl().querySelector('[data-keep="pt"]'), title = (ti && ti.value.trim()) || TEMPLATES[t.dataset.t][0], card = P.card;
    var id = card + "." + slug(title), i = 2; while (S.pages[id]) id = card + "." + slug(title) + "-" + (i++);
    var cname = card === "_ws" ? "" : (S.cards[card].n + ": ");
    var d = { card: card, title: title, order: pagesOf(card).length, md: "# " + cname + title + "\n\n" + TEMPLATES[t.dataset.t][1], updated: now(), by: "me" };
    commit(null, [{ c: "pages", id: id, d: d }], true);
    setPanel({ kind: "pageedit", id: id, draft: clone(d), back: card === "_ws" ? null : card, backTab: id });
  },
  pageedit: function (t) { var p = S.pages[t.dataset.id]; setPanel({ kind: "pageedit", id: t.dataset.id, draft: clone(p), back: p.card === "_ws" ? null : p.card, backTab: t.dataset.id }); },
  pagesave: function () {
    var d = clone(P.draft); d.updated = now(); if (!String(d.title).trim()) d.title = "Page";
    var back = P.back, id = P.id; P = back ? { kind: "card", id: back, tab: id } : null;
    commit("Page saved", [{ c: "pages", id: id, d: d }]); renderPanel(true);
  },
  pagedel: function () { var back = P.back, id = P.id; P = back ? { kind: "card", id: back, tab: "card" } : null; commit("Page deleted", [{ c: "pages", id: id, d: null }]); renderPanel(true); },
  handoff: function (t) { setPanel({ kind: "handoff", id: t.dataset.id }); },
  hcopy: function () { copyText(handoffMD(P.id), "Handoff"); },
  hsave: function () { saveFile(slug(S.cards[P.id].n).replace(/-/g, "_") + "_handoff_" + today() + ".md", handoffMD(P.id)); },
  kickoff: function (t) { copyText(kickoffText(t.dataset.id), "Kickoff"); },
  settings: function () { var d = clone(W()); d.threads = d.threads || []; d.settings = d.settings || {}; setPanel({ kind: "settings", draft: d }); },
  ssave: function () {
    var d = P.draft;
    d.dims.forEach(function (dm) { if (!dm.id) dm.id = uid("d"); dm.opts.forEach(function (o) { if (!o.id) o.id = uid("o"); }); });
    d.threads.forEach(function (t) { if (!t.id) t.id = uid("t"); });
    if (!d.dims.length) { toast("Keep at least one dimension"); return; }
    commit("Settings saved", [{ c: "meta", id: "main", d: clone(d) }]); renderPanel(true);
  },
  dimadd: function () { P.draft.dims.push({ id: "", label: "New dimension", opts: [{ id: "", label: "Option", d: "" }] }); renderPanel(true); },
  dimdel: function (t) { P.draft.dims.splice(+t.dataset.i, 1); renderPanel(true); },
  dimup: function (t) { var i = +t.dataset.i, a = P.draft.dims; if (i > 0) { a.splice(i - 1, 0, a.splice(i, 1)[0]); renderPanel(true); } },
  optadd: function (t) { P.draft.dims[+t.dataset.i].opts.push({ id: "", label: "", d: "" }); renderPanel(true); },
  optdel: function (t) { P.draft.dims[+t.dataset.i].opts.splice(+t.dataset.j, 1); renderPanel(true); },
  optup: function (t) { var a = P.draft.dims[+t.dataset.i].opts, j = +t.dataset.j; if (j > 0) { a.splice(j - 1, 0, a.splice(j, 1)[0]); renderPanel(true); } },
  thradd: function () { P.draft.threads.push({ id: "", t: "New thread", d: "", nodes: [] }); renderPanel(true); },
  thrdel: function (t) { P.draft.threads.splice(+t.dataset.i, 1); renderPanel(true); },
  thrnodedel: function (t) { var th = P.draft.threads[+t.dataset.i]; th.nodes = th.nodes.filter(function (k) { return k !== t.dataset.id; }); renderPanel(true); },
  exportj: function () { saveFile("waypoint_export_" + today() + ".json", JSON.stringify(exportData(), null, 1)); },
  exportcopy: function () { copyText(JSON.stringify(exportData()), "Export"); },
  importpick: function () { $("importfile").click(); },
  importno: function () { P.imp = null; renderPanel(true); },
  importgo: function () {
    var data = P.imp; P.imp = null; toast("Importing…");
    importData(data).then(function () { if (!db) saveLocal(); commit(null, [logLine("Imported a planner file.")], true); toast("Import finished"); setPanel(null); }, function (e) { toast("Import stopped: " + ((e && e.code) || "error")); });
  }
};
var CHG = {
  group: function (t) { U.group = t.value; render(); },
  wtidy: function (t) {
    var dim = dimById(t.value); if (!dim) return;
    var T = tidy(dim.id), cur = wallLayout();
    Object.keys(cur.labels).forEach(function (k) { if (k !== "aN" && !cur.labels[k].auto) { var l = clone(cur.labels[k]); l.ids = []; l.nids = []; delete l.min; T.labels[k] = l; } });
    commit("Tidied by " + dim.label, [{ c: "meta", id: "wall", d: T }]); wallFit(false);
  },
  foldinto: function (t) { if (t.value) { foldInto(t.dataset.id, t.value); renderPanel(true); } },
  noteassign: function (t) { if (!t.value) return; var n = clone(S.notes[t.dataset.id]); n.card = t.value; pop = null; commit("Filed under " + S.cards[t.value].n, [{ c: "notes", id: t.dataset.id, d: n }]); },
  linkadd: function (t) { if (t.value) { P.draft.links.push(t.value); renderPanel(true); } },
  thrnodeadd: function (t) { if (t.value) { var th = P.draft.threads[+t.dataset.i]; if (th.nodes.indexOf(t.value) < 0) th.nodes.push(t.value); renderPanel(true); } }
};

/* ---------- events ---------- */
document.addEventListener("click", function (e) {
  if (e.target.closest(".xpop") && !e.target.closest("button,select,input,textarea,a")) { U.exp = ""; renderMain(); return; }
  if (e.target.id === "modal" && P && !{ edit: 1, pageedit: 1, pagenew: 1 }[P.kind]) { setPanel(null); return; }
  var t = e.target.closest("[data-act]");
  if (!e.target.closest(".menuwrap")) $("menu").classList.remove("on");
  if (!t || !ACT[t.dataset.act]) return;
  if (!st.ready && t.dataset.act !== "menu" && t.dataset.act !== "theme" && t.dataset.act !== "density" && t.dataset.act !== "dpart") return;
  if (t.tagName === "INPUT" && t.type === "checkbox") { ACT[t.dataset.act](t); return; }
  var inPop = !!t.closest(".wpop");
  e.preventDefault(); ACT[t.dataset.act](t);
  if (inPop && pop && pop.kind !== "label") { pop = null; renderMain(); }
});
document.addEventListener("change", function (e) {
  var t = e.target;
  if (t.id === "importfile") {
    var f = t.files && t.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () { try { var d = JSON.parse(r.result); if (!d || (!d.cards && !d.meta)) throw 0; if (!P || P.kind !== "settings") ACT.settings(); P.imp = d; renderPanel(true); } catch (x) { toast("That file isn't a planner export"); } t.value = ""; };
    r.readAsText(f); return;
  }
  if (t.id === "nbcard") { U.nbc = t.value; renderReview(); return; }
  if (t.dataset && t.dataset.ch && CHG[t.dataset.ch]) CHG[t.dataset.ch](t);
});
document.addEventListener("input", function (e) {
  var t = e.target;
  if (t.id === "q") { U.q = t.value; renderChrome(); renderMain(); return; }
  if (t.id === "nbin" || t.id === "nbbig") { U.nbt = t.value; var o = $(t.id === "nbin" ? "nbbig" : "nbin"); if (o) o.value = t.value; return; }
  if (t.dataset && t.dataset.b && P && P.draft) setPath(P.draft, t.dataset.b, t.type === "checkbox" ? t.checked : t.dataset.n ? (parseInt(t.value, 10) || 0) : t.value);
});
document.addEventListener("keydown", function (e) {
  var t = e.target, typing = /input|textarea|select/i.test(t.tagName || "");
  if (e.key === "Enter" && t.dataset && t.dataset.enter && (t.tagName === "INPUT" || e.ctrlKey || e.metaKey)) { e.preventDefault(); ACT[t.dataset.enter](t); return; }
  if (e.key === "Escape") { $("menu").classList.remove("on"); if (pop) { pop = null; renderMain(); return; } if (typing) { t.blur(); return; } if (P) { if ({ edit: 1, pageedit: 1, settings: 1 }[P.kind]) return; setPanel(null); } return; }
  if (!typing && (e.ctrlKey || e.metaKey) && e.key === "z") { e.preventDefault(); ACT.undo(); return; }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "/") { e.preventDefault(); if ($("nbin")) $("nbin").focus(); }
  else if (e.key === "c") { e.preventDefault(); $("cap").focus(); }
  else if (P && P.kind === "card" && e.key === "ArrowRight") stepCard(1);
  else if (P && P.kind === "card" && e.key === "ArrowLeft") stepCard(-1);
});
$("capform").addEventListener("submit", function (e) { e.preventDefault(); if (!st.ready) return; var i = $("cap"); addNote("", i.value, "note"); i.value = ""; });
/* Drag a card onto another group to change that dimension. */
document.addEventListener("dragstart", function (e) { var c = e.target.closest && e.target.closest("[data-card]"); if (c) { e.dataTransfer.setData("text/plain", c.getAttribute("data-card")); e.dataTransfer.effectAllowed = "move"; } });
document.addEventListener("dragover", function (e) { var g = e.target.closest && e.target.closest("[data-drop]"); if (g) { e.preventDefault(); g.classList.add("over"); } });
document.addEventListener("dragleave", function (e) { var g = e.target.closest && e.target.closest("[data-drop]"); if (g && !g.contains(e.relatedTarget)) g.classList.remove("over"); });
document.addEventListener("drop", function (e) {
  var g = e.target.closest && e.target.closest("[data-drop]"); if (!g) return; e.preventDefault(); g.classList.remove("over");
  var id = e.dataTransfer.getData("text/plain"), parts = g.getAttribute("data-drop").split(":"), c = S.cards[id]; if (!c) return;
  if (cv(c, parts[0]) === parts[1]) return;
  var dims = Object.assign({}, c.dims); if (parts[1]) dims[parts[0]] = parts[1]; else delete dims[parts[0]];
  var o = optOf(dimById(parts[0]), parts[1]);
  saveCard(id, { dims: dims }, "Moved to " + (o ? o.label : "Not set"));
});
/* The wall: drag ideas, notes and labels; drag the background to pan; Ctrl + scroll to zoom. */
document.addEventListener("pointerdown", function (e) {
  var box = e.target.closest && e.target.closest("#wall"); if (!box || e.button > 0 || !wv) return;
  if (e.target.closest(".wpop")) return;
  if (e.target.closest("button,select,input,textarea,a,.xpop")) return;
  if (e.target.closest(".wmini")) { mnav = true; miniGo(e); try { box.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } return; }
  if (pop) { pop = null; var pe = $("wpop"); if (pe) pe.parentNode.removeChild(pe); }
  var it = e.target.closest("[data-ws]"), kid = e.target.closest("[data-kid]");
  drag = it ? { el: it, ws: it.getAttribute("data-ws"), sx: e.clientX, sy: e.clientY, ox: it.offsetLeft, oy: it.offsetTop, moved: false, kid: kid ? kid.getAttribute("data-kid") : "", mem: [] }
    : { pan: true, sx: e.clientX, sy: e.clientY, ox: wv.x, oy: wv.y, moved: false };
  if (it && drag.ws.charAt(0) === "f") { var fr = it.parentNode; drag.el = fr; drag.fr = { x: fr.offsetLeft, y: fr.offsetTop, w: fr.offsetWidth, h: fr.offsetHeight }; drag.dir = drag.ws.split(":")[2]; }
  if (it && drag.ws.charAt(0) === "l") {
    var gl = (wallLayout().labels || {})[drag.ws.slice(2)] || {};
    (gl.ids || []).forEach(function (id) { var el = $("p-" + id); if (el) drag.mem.push({ el: el, ox: el.offsetLeft, oy: el.offsetTop }); });
    (gl.nids || []).forEach(function (id) { var el = document.querySelector('#wplane [data-ws="n:' + id + '"]'); if (el) drag.mem.push({ el: el, ox: el.offsetLeft, oy: el.offsetTop }); });
    document.querySelectorAll("#wplane .wsec").forEach(function (f) { if (f.getAttribute("data-k") === drag.ws.slice(2)) drag.mem.push({ el: f, ox: f.offsetLeft, oy: f.offsetTop, raw: true }); });
  }
  try { box.setPointerCapture(e.pointerId); } catch (x) { /* fine without it */ }
});
var mnav = false;
document.addEventListener("pointerup", function () { mnav = false; });
document.addEventListener("pointermove", function (e) {
  if (mnav) { miniGo(e); return; }
  if (!drag) return;
  var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
  drag.moved = true;
  if (drag.pan) { wv.x = drag.ox + dx; wv.y = drag.oy + dy; wallApply(); $("wall").classList.add("panning"); return; }
  if (drag.fr) {
    var f = drag.fr, d = drag.dir, ex = snap(dx / wv.z), ey = snap(dy / wv.z), r = { x: f.x, y: f.y, w: f.w, h: f.h };
    if (d.indexOf("e") >= 0) r.w = Math.max(120, f.w + ex);
    if (d.indexOf("s") >= 0) r.h = Math.max(72, f.h + ey);
    if (d === "w") { r.x = Math.min(f.x + f.w - 120, f.x + ex); r.w = f.w - (r.x - f.x); }
    if (d === "n") { r.y = Math.min(f.y + f.h - 72, f.y + ey); r.h = f.h - (r.y - f.y); }
    drag.rect = r; drag.el.style.left = r.x + "px"; drag.el.style.top = r.y + "px"; drag.el.style.width = r.w + "px"; drag.el.style.height = r.h + "px";
    drag.el.classList.add("sizing"); return;
  }
  drag.el.classList.add("drag");
  var nx = snap(drag.ox + dx / wv.z), ny = snap(drag.oy + dy / wv.z), mx = nx - drag.ox, my = ny - drag.oy;
  drag.el.style.left = nx + "px"; drag.el.style.top = ny + "px";
  (drag.mem || []).forEach(function (m) { m.el.style.left = (m.ox + mx) + "px"; m.el.style.top = (m.oy + my) + "px"; });
  var tg = dropTarget(e, drag);
  document.querySelectorAll("#wplane .tgt").forEach(function (x) { if (x !== tg) x.classList.remove("tgt"); });
  if (tg) tg.classList.add("tgt");
  if (drag.ws.charAt(0) === "c") wallLines();
});
function dragEnd(e, cancelled) {
  if (!drag) return;
  var d = drag; drag = null;
  var box = $("wall"); if (box) box.classList.remove("panning");
  if (d.pan) { if (d.moved) wallKeep(); else if (U.exp) { U.exp = ""; renderMain(); } return; }
  var kind = d.ws.charAt(0), id = d.ws.slice(2);
  if (cancelled) { renderMain(); return; }
  if (!d.moved) {
    if (kind === "c" && d.kid) { openCard(d.kid); return; }
    if (kind === "c" || kind === "n") { var key = kind === "c" ? id : "n:" + id; U.exp = U.exp === key ? "" : key; pop = null; renderMain(); if (U.exp) wallShow($("xpop")); return; }
    if (kind === "l") { pop = { kind: "label", id: id, x: e.clientX, y: e.clientY, fresh: true }; renderMain(); }
    return;
  }
  if (kind === "f") {
    var key = id.split(":")[0], r = d.rect; if (!r) { renderMain(); return; }
    wallSave(null, function (L) {
      var l = L.labels[key]; if (!l) return;
      /* Resizing only gathers (the owner, Nov 20): whatever the stretched frame covers joins, then the frame fits its contents again. */
      delete l.auto; delete l.box;
      var got = inside(L, { x: r.x, y: r.y, w: r.w, h: r.h });
      Object.keys(L.labels).forEach(function (k) {
        if (k === key) return;
        var o = L.labels[k];
        if (o.ids) o.ids = o.ids.filter(function (x) { return got.ids.indexOf(x) < 0; });
        if (o.nids) o.nids = o.nids.filter(function (x) { return got.nids.indexOf(x) < 0; });
      });
      l.ids = got.ids; l.nids = got.nids;
    });
    return;
  }
  var x = d.el.offsetLeft, y = d.el.offsetTop, tg = dropTarget(e, d), tid = tg ? tg.getAttribute("data-ws").slice(2) : "";
  if (kind === "n" && tid && S.notes[id] && S.cards[tid]) { var n = clone(S.notes[id]); n.card = tid; commit("Filed under " + S.cards[tid].n, [{ c: "notes", id: id, d: n }]); return; }
  if (kind === "c" && tid) pop = { kind: "drop", a: id, b: tid, x: e.clientX, y: e.clientY };
  var before = wallLayout();
  wallSave(null, function (L) {
    if (kind === "l") {
      var l = L.labels[id]; if (!l) return;
      var mx = x - l.x, my = y - l.y;
      (l.ids || []).forEach(function (k) { if (L.pos[k]) L.pos[k] = { x: L.pos[k].x + mx, y: L.pos[k].y + my }; });
      (l.nids || []).forEach(function (k) { if (L.np[k]) L.np[k] = { x: L.np[k].x + mx, y: L.np[k].y + my }; });
      if (l.box) l.box = { x: l.box.x + mx, y: l.box.y + my, w: l.box.w, h: l.box.h };
      l.x = x; l.y = y; delete l.auto; return;
    }
    if (kind === "c") L.pos[id] = { x: x, y: y }; else L.np[id] = { x: x, y: y };
    /* Lenient (the owner, Nov 20): an item stays in its own section unless it lands well outside it (about six grid steps),
       measured against the section as it was before the move. Joining another section needs the centre inside its frame. */
    var cx = x + (kind === "c" ? SW : NW) / 2, cy = y + (kind === "c" ? SH : NH) / 2, into = "", from = groupOf(L, kind, id), key = kind === "c" ? "ids" : "nids", LOOSE = 72;
    var own = from ? wallFrames(before).filter(function (f) { return f.k === from; })[0] : null;
    if (own && cx >= own.x - LOOSE && cx <= own.x + own.w + LOOSE && cy >= own.y - LOOSE && cy <= own.y + own.h + LOOSE) return;
    wallFrames(L, id).forEach(function (f) { if (!into && f.k !== from && cx >= f.x - 12 && cx <= f.x + f.w + 12 && cy >= f.y - 12 && cy <= f.y + f.h + 12) into = f.k; });
    if (into === from) return;
    if (from) L.labels[from][key] = (L.labels[from][key] || []).filter(function (k) { return k !== id; });
    if (into) L.labels[into][key] = (L.labels[into][key] || []).concat([id]);
  });
}
document.addEventListener("pointerup", function (e) { dragEnd(e, false); });
document.addEventListener("pointerover", function (e) {
  if (drag || U.view !== "wall") return;
  var s = e.target.closest && e.target.closest(".stick"), id = s ? s.getAttribute("data-ws").slice(2) : "";
  if (id !== wHover) { wHover = id; wallLines(); }
});
document.addEventListener("pointercancel", function (e) { dragEnd(e, true); });
document.addEventListener("wheel", function (e) {
  if (!wv || !(e.target.closest && e.target.closest("#wall")) || e.target.closest(".wpop")) return;
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) wallZoom(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
  else { wv.x -= e.deltaX; wv.y -= e.deltaY; wallKeep(); wallApply(); }
}, { passive: false });
document.addEventListener("scroll", function (e) { var t = e.target; if (t && t.id === "wall") { t.scrollTop = 0; t.scrollLeft = 0; } }, true);
var rz = 0; window.addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(function () { if (st.ready && U.view === "wall" && !drag) renderMain(); }, 150); });
window.addEventListener("hashchange", function () { var h = location.hash.slice(1); if (st.ready && S.cards[h]) openCard(h); });

U.lines = !!lsGet("wp_lines"); U.mini = !!lsGet("wp_mini");
var sv = lsGet("wp_view"); if (sv && VIEWS.some(function (v) { return v[0] === sv; })) U.view = sv;
boot();
})();
