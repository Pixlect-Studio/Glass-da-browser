// Runs the real Liquid Browser screens (../app/) inside a pretend window.
// The app's own pages are used as they are; this file only stands in for the part that normally runs outside them.
window.LiquidDemo = async (w, os) => {
  const APP = new URL("../app/", location.href).href, HERE = new URL("sites/", location.href).href, HOME = "glass://home/", LIB = "glass://library/";
  const SITES = { "moongarden.example": "moon", "dailydrop.example": "daily", "pond.example": "pond", "www.google.com": "search", "duckduckgo.com": "search", "www.bing.com": "search" };
  const ENGINES = { google: ["Google", "https://www.google.com/search?q="], duckduckgo: ["DuckDuckGo", "https://duckduckgo.com/?q="], bing: ["Bing", "https://www.bing.com/search?q="] };
  const el = (t, p = {}) => Object.assign(document.createElement(t), p), cache = {}, get = u => cache[u] ||= fetch(u).then(r => { if (!r.ok) throw Error(u); return r.text(); });
  const glyph = (bg, p) => { const u = (b, f) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="160" height="160">${b}<g fill="none" stroke="${f}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${p}</g></svg>`); return { icon: u(`<rect width="48" height="48" fill="${bg}"/>`, "#fff"), glyph: u("", "#000") }; };
  const ART = { "moongarden.example": glyph("#123a6b", '<path d="M31 29A12 12 0 1 1 21 13a9 9 0 0 0 10 16z"/>'), "dailydrop.example": glyph("#b3261e", '<path d="M13 14h18v20H15a2 2 0 0 1-2-2zM31 20h4v12a2 2 0 0 1-4 0M18 20h8M18 26h8"/>'), "pond.example": glyph("#1d7fa3", '<path d="M12 24c6-9 16-9 22 0-6 9-16 9-22 0zM34 24l5-5v10z"/><path d="M19 23h.1"/>') };
  const host = u => { try { return new URL(u).hostname; } catch { return ""; } }, web = u => /^https?:/.test(u), copy = b => new Uint8Array(b);
  const style = new Function("module", await get(APP + "style.js") + ";return module.exports")({}); // the app's own rules for looks
  const cfg = { glass: false, apps: true, live: true, ads: true, adsOff: [], adCount: 0, off: [], clarity: 55, engine: "google", auto: true, fixed: false, picture: false, theme: "auto", style: style.clean(), favorites: [["Moon Garden", "moongarden"], ["Daily Drop", "dailydrop"], ["Pond", "pond"]].map(([title, h]) => ({ title, url: `https://${h}.example/` })) };
  const lib = { bookmarks: [], history: [], downloads: [], keep: true }; let mine = null, image = { bytes: null, w: 1920, h: 1080 }, tabs = [], active = null, id = 1, num = 1, closed = [], dead = false;

  // ---------- frames ----------
  w.el.classList.add("br");
  const ui = el("iframe", { className: "ui", title: "Liquid Browser" }), ears = {}, send = (k, d) => dead || (ears[k] || []).forEach(f => f(d));
  const page = async (file, head) => (await get(file)).replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, "").replace(/(src|href)="\/(?!\/)/g, '$1="').replace(/<head>|<meta charset="?utf-8"?>/i, m => `${m}<base href="${APP}">${head}`);
  const KEY = "ld" + Math.random().toString(36).slice(2); window[KEY] = {};
  const bridge = (name, api) => { const k = "b" + num++; window[KEY][k] = api; return `<script>window.${name}=parent["${KEY}"].${k};</scr` + `ipt>`; };

  const box = () => { const r = w.el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  const topOf = () => cfg.glass ? (tabs.length > 1 ? 100 : 60) : (tabs.length > 1 ? 90 : 52), pad = () => cfg.glass ? 8 : 0;
  function place() { const b = box(), s = os.size(); if (cfg.fixed && !cfg.auto) { const k = Math.max(b.w / s.w, b.h / s.h); return { x: (s.w * k - b.w) / 2, y: (s.h * k - b.h) / 2, k, sx: b.x, sy: b.y }; } return { x: b.x, y: b.y, k: 1, sx: b.x, sy: b.y }; }
  const homePos = () => { const p = place(); return { k: p.k, sx: p.sx + pad(), sy: p.sy + topOf(), x: p.x + pad(), y: p.y + topOf() }; };
  const homes = (k, d) => tabs.forEach(t => t.url === HOME && (t.ears[k] || []).forEach(f => f(d))), libs = (k, d) => tabs.forEach(t => t.url.startsWith(LIB) && (t.ears[k] || []).forEach(f => f(d)));
  function layout() { tabs.forEach(t => { const s = t.frame.style; s.display = t === active ? "" : "none"; s.left = pad() + "px"; s.top = topOf() + "px"; s.width = `calc(100% - ${pad() * 2}px)`; s.height = `calc(100% - ${topOf() + pad()}px)`; s.borderRadius = cfg.glass ? "18px" : "0"; }); w.el.classList.toggle("glass", cfg.glass); }
  const moved = () => { send("pos", place()); homes("pos", homePos()); };
  const live = () => cfg.glass && cfg.apps && cfg.live, shown = () => live() ? os.spots() : [], icons = () => { send("icons", shown()); homes("apps"); };
  const paper = async () => { const s = os.size(), src = !cfg.auto && mine || os.wall().bytes; if (src) send("wall-src", { bytes: copy(src), own: !cfg.auto, style: "10", tile: false, color: "rgb(20 18 74)", w: s.w, h: s.h, scale: Math.min(2, devicePixelRatio || 1), span: { x: 0, y: 0, w: s.w, h: s.h } }); };

  // ---------- state for the app's pages ----------
  const clean = u => u === HOME ? "" : u;
  function push() { const t = active, u = t?.url || ""; if (!t) return; send("state", { tabs: tabs.map(t => ({ id: t.id, title: t.title, icon: ART[host(t.url)]?.icon || "", loading: t.loading, audible: false, muted: false, hidden: t.hidden })), active: t.id, url: clean(u), back: t.at > 0, forward: t.at < t.past.length - 1, loading: t.loading, fav: lib.bookmarks.some(b => b.url === u), ads: cfg.ads && !cfg.adsOff.includes(host(u)), blocked: t.blocked, web: web(u), style: cfg.style, glass: cfg.glass, siteOff: cfg.off.includes(host(u)), under: u !== HOME, engine: ENGINES[cfg.engine][0], hidden: t.hidden, zoom: t.zoom || 100 }); }
  const homeState = () => ({ welcomed: true, picture: cfg.picture, style: cfg.style, auto: cfg.auto, fixed: cfg.fixed, theme: cfg.theme, live: cfg.live, glass: cfg.glass, apps: cfg.apps, ads: cfg.ads, clarity: cfg.clarity, engine: cfg.engine, engines: Object.entries(ENGINES).map(([k, v]) => [k, v[0]]), favorites: cfg.favorites.map(f => ({ title: f.title, url: f.url, own: !!f.pic, icon: f.pic || ART[host(f.url)]?.icon || "", full: f.pic ? !!f.full : !!ART[host(f.url)], small: false, glyph: f.pic ? "" : ART[host(f.url)]?.glyph || "" })) });
  const refresh = () => { push(); layout(); icons(); moved(); homes("home", homeState()); libs("look", { glass: cfg.glass, style: cfg.style }); tabs.forEach(glass); controls(); };
  const toast = d => send("toast", d);
  const real = what => toast({ text: `${what} works in the real app` });

  // ---------- websites ----------
  function glass(t) { if (!web(t.url) || !t.ready) return; t.frame.style.background = cfg.glass && !cfg.off.includes(host(t.url)) ? "transparent" : "#fff"; t.look?.({ on: cfg.glass && !cfg.off.includes(host(t.url)), clarity: cfg.clarity, off: [] }); }
  async function load(t, url, keep) {
    const turn = t.turn = (t.turn || 0) + 1, hash = url.split("#")[1] || ""; if (t === active) send("find-close");
    if (!keep) { t.past = t.past.slice(0, t.at + 1); t.past.push(url); t.at = t.past.length - 1; }
    if (url.startsWith(LIB) && t.url.startsWith(LIB) && t.ready) { t.url = url; t.frame.contentWindow.location.hash = hash; t.title = { history: "History", downloads: "Downloads", ads: "Ad blocker" }[hash] || "Bookmarks"; return push(); }
    t.url = url; t.ears = {}; t.look = null; t.ready = false; t.loading = true; t.blocked = 0; push(); const on = (k, f) => (t.ears[k] ||= []).push(f); let html, h = host(url);
    try {
      if (url === HOME) { t.title = t.hidden ? "Private tab" : "New tab"; html = await page(APP + "home.html", bridge("home", { get: async () => homeState(), set, apps: async () => cfg.glass && cfg.apps ? { live: live(), apps: live() ? os.spots() : os.spots().map(({ id, name, icon }, i) => ({ id, name, icon, col: 0, row: i })), status: `${os.spots().length} apps found. Following the pretend desktop.` } : null, site, wall: async () => ({ ...image, bytes: image.bytes && copy(image.bytes), ...homePos() }), onWall: f => on("wall", f), onTour: f => on("tour", f), onCustomize: f => on("customize", f), onApps: f => on("apps", f), onPos: f => on("pos", f), on: f => on("home", f) })); }
      else if (url.startsWith(LIB)) html = (await page(APP + "library.html", bridge("library", { ...LIBDO, onLook: f => on("look", f), onChange: f => on("changed", f) })));
      else if (url.startsWith("glass://about/")) { t.title = "About Liquid Browser"; html = await page(APP + "about.html", ""); }
      else html = (await get(HERE + (SITES[h] || "away") + ".html"));
    } catch { html = "<p style='font:16px system-ui;padding:30px'>This page couldn't load. Check your internet connection, then reload.</p>"; }
    if (turn !== t.turn || dead) return;
    const f = t.frame; f.style.background = "transparent";
    f.onload = async () => {
      const d = f.contentDocument, v = f.contentWindow; if (!d || turn !== t.turn) return;
      if (url.startsWith(LIB) && hash) v.location.hash = hash;
      if (web(url)) {
        const q = new URL(url).searchParams.get("q"), head = d.getElementById("h"); if (q && head) { head.textContent = `Results for "${q}"`; d.title = q + " - Search"; } else if (!SITES[h] && head) head.textContent = `${h.replace(/^www\./, "")} isn't in the demo`;
        if (cfg.ads && !cfg.adsOff.includes(h)) { const a = [...d.querySelectorAll("[data-ad]")]; a.forEach(x => x.remove()); t.blocked = a.length; cfg.adCount += a.length; }
        t.title = d.title; if (!t.hidden && lib.keep && !keep) { lib.history.unshift({ id: num++, url, title: d.title, time: Date.now() }); libs("changed", "history"); }
        const ls = []; v.__ls = ls; const s = d.createElement("script"); const now = { on: cfg.glass && !cfg.off.includes(h), clarity: cfg.clarity, off: [] };
        s.textContent = `(()=>{const ls=window.__ls,chrome={storage:{onChanged:{addListener:f=>ls.push(f),removeListener(){}},local:{get:async()=>(${JSON.stringify(now)})}}};${await get(APP + "glass.js")}\n})()`; d.head.append(s); s.remove();
        t.look = c => { const ch = {}; for (const k in c) ch[k] = { newValue: c[k] }; ls.forEach(f => f(ch, "local")); };
      }
      d.addEventListener("click", e => { const a = e.target.closest?.("a"); if (!a) return; const u = a.getAttribute("href") || ""; if (a.dataset.dl) { e.preventDefault(); return download(a.dataset.dl, url); } if ("get" in a.dataset) { e.preventDefault(); return open("../#install", "_self"); } if (web(u)) { e.preventDefault(); e.ctrlKey || e.metaKey ? add(u, { back: true, hidden: t.hidden }) : load(t, u); } else if (!u.startsWith("#") && !/^mailto/.test(u)) e.preventDefault(); });
      d.addEventListener("auxclick", e => { const a = e.target.closest?.("a"), u = a?.getAttribute("href") || ""; if (e.button === 1 && web(u)) { e.preventDefault(); add(u, { back: true, hidden: t.hidden }); } });
      d.addEventListener("pointerdown", () => { os.close(); os.focus(w); }, true); keys(d);
      t.ready = true; t.loading = false; if (url.startsWith(LIB)) t.title = d.title; if (t.zoom) d.documentElement.style.zoom = t.zoom / 100; glass(t); push(); if (url === HOME) moved();
    };
    f.srcdoc = html;
  }
  function add(url = HOME, { back, hidden = false, at } = {}) { const t = { id: id++, url: "", past: [], at: -1, title: "New tab", hidden, blocked: 0, ears: {}, frame: el("iframe", { className: "pg", title: "Page" }) }; tabs.splice(at ?? tabs.length, 0, t); w.el.append(t.frame); if (!back || !active) active = t; layout(); load(t, url); refresh(); return t; }
  const pick = i => { const t = tabs.find(t => t.id === i); if (!t || t === active) return; send("find-close"); active = t; refresh(); };
  function shut(i) { const k = tabs.findIndex(t => t.id === i), t = tabs[k]; if (!t) return; if (!t.hidden && web(t.url)) closed.push(t.url); t.turn = -1; t.frame.remove(); tabs.splice(k, 1); if (!tabs.length) return w.close(); if (active === t) active = tabs[Math.min(k, tabs.length - 1)]; refresh(); }
  const toUrl = s => { s = s.trim(); if (!s) return null; if (/^(https?|glass):\/\//i.test(s)) return s; if (/^[^\s/?#@:]+\.[a-z]{2,}([/?#:]|$)/i.test(s)) return "https://" + s; return ENGINES[cfg.engine][1] + encodeURIComponent(s); };
  const openLib = k => { const t = tabs.find(t => t.url.startsWith(LIB)); if (t) { load(t, LIB + "#" + k); pick(t.id); } else if (active.url === HOME && !active.hidden) load(active, LIB + "#" + k); else add(LIB + "#" + k); };
  const tellHome = k => { const go = () => (active.ears[k] || []).forEach(f => f()); if (active.url === HOME && active.ready) return go(); load(active, HOME); const t = setInterval(() => { if (active.ready) { clearInterval(t); setTimeout(go, 250); } }, 80); };

  // ---------- your own sites, bookmarks, downloads ----------
  async function site(v) { let u; try { u = new URL(/^https?:\/\//i.test(v.url) ? v.url : "https://" + v.url); } catch { return "That address doesn't look right"; } if (!/\./.test(u.hostname)) return "That address doesn't look right"; const k = cfg.favorites.findIndex(f => f.url === v.was); if (cfg.favorites.some((f, i) => f.url === u.href && i !== k)) return "You already have that site"; const o = cfg.favorites[k], f = { title: String(v.title || "").trim().slice(0, 60) || u.hostname.replace(/^www\./, ""), url: u.href, pic: v.pic === undefined ? o?.pic : v.pic || "", full: v.pic === undefined ? o?.full : !!v.full }; k < 0 ? cfg.favorites.push(f) : cfg.favorites[k] = f; homes("home", homeState()); return ""; }
  function download(name, url) { const x = { id: num++, name, url, file: "", got: 0, size: 2400000, state: "going", time: Date.now() }; lib.downloads.unshift(x); const t = setInterval(() => { if (x.state === "paused") return; if (x.state === "going") x.got = Math.min(x.size, x.got + 400000); if (x.got >= x.size) x.state = "done"; if (x.state !== "going") { clearInterval(t); toast(x.state === "done" ? { text: `Saved ${name} (pretend file)` } : null); } else toast({ text: `Downloading ${name} · ${Math.round(x.got / x.size * 100)}%`, stay: true }); libs("changed", "downloads"); }, 350); }
  const LIBDO = {
    list: async (k, q = "", n = 200) => { const s = String(q).toLowerCase().split(" ").filter(Boolean), a = (lib[k] || []).filter(x => s.every(p => ((x.title || x.name) + " " + x.url).toLowerCase().includes(p))); return { items: a.slice(0, n).map(x => ({ ...x })), more: a.length > n, total: (lib[k] || []).length }; },
    act: async (k, i) => { const x = lib.downloads.find(x => x.id === i), b = lib.bookmarks.find(x => x.id === i); if (k === "forget") for (const l of ["bookmarks", "history", "downloads"]) { const n = lib[l].length; lib[l] = lib[l].filter(x => x.id !== i); if (lib[l].length !== n) libs("changed", l); } else if (k === "home") return b ? site({ url: b.url, title: b.title }) : ""; else if (k === "pause" && x) x.state = x.state === "paused" ? "going" : "paused"; else if (k === "cancel" && x) x.state = "cancelled"; else return "This works in the real app"; push(); return ""; },
    rename: async (i, t) => { const b = lib.bookmarks.find(b => b.id === i); if (b) { b.title = t; libs("changed", "bookmarks"); } }, clear: async k => { lib[k] = []; libs("changed", k); }, keep: async v => { if (v !== undefined) lib.keep = v; return lib.keep; }, look: async () => ({ glass: cfg.glass, style: cfg.style }),
    ads: async () => ({ on: cfg.ads, off: cfg.adsOff, count: cfg.adCount, updated: 0 }), setAds: async (k, v) => { if (k === "on") cfg.ads = v; if (k === "block") cfg.adsOff = cfg.adsOff.filter(x => x !== v); libs("changed", "ads"); push(); homes("home", homeState()); return true; }
  };
  const own = async b => { try { (await createImageBitmap(new Blob([b]))).close(); mine = copy(b); Object.assign(cfg, { picture: true, auto: false, glass: true }); refresh(); paper(); } catch { toast({ text: "That file isn't a picture the browser can show" }); } };
  const choose = () => { os.choose(async f => own(new Uint8Array(await f.arrayBuffer()))); homes("home", homeState()); };
  function set(k, v) {
    if (k === "go") return go(v); if (k === "app") return void os.open(v); if (k === "library") return openLib(v); if (k === "about") return void add("glass://about/"); if (k === "welcomed") return;
    if (k === "style") { cfg.style = v === "reset" ? style.clean() : style.clean(v, cfg.style); push(); homes("home", homeState()); return libs("look", { glass: cfg.glass, style: cfg.style }); }
    if (k === "image") return void (typeof v === "string" ? real("Dropping pictures from websites") : own(v)); if (k === "picture") return choose(); if (k === "auto") { if (!v && !mine) return choose(); cfg.auto = !!v; refresh(); return paper(); }
    if (k === "theme") { cfg.theme = v; real("Light or dark"); return homes("home", homeState()); }
    if (k === "unfav") cfg.favorites = cfg.favorites.filter(f => f.url !== v); else if (k === "clarity") cfg.clarity = Math.max(0, Math.min(100, +v || 0)); else if (["glass", "apps", "live", "ads", "fixed"].includes(k)) cfg[k] = !!v; else if (k === "engine" && ENGINES[v]) cfg.engine = v; else return;
    refresh();
  }

  // ---------- buttons and menus ----------
  const go = s => { const u = toUrl(String(s)); if (u) load(active, u); }, reload = () => load(active, active.url, true), toggle = () => { cfg.glass = !cfg.glass; refresh(); }, again = () => closed.length && add(closed.pop());
  const step = n => { const t = active, i = t.at + n; if (i < 0 || i >= t.past.length) return; t.at = i; load(t, t.past[i], true); };
  const mark = () => { const u = active.url; if (!web(u)) return; lib.bookmarks.some(b => b.url === u) ? lib.bookmarks = lib.bookmarks.filter(b => b.url !== u) : lib.bookmarks.unshift({ id: num++, url: u, title: active.title, time: Date.now() }); libs("changed", "bookmarks"); push(); };
  const zoom = d => { const t = active; if (!web(t.url)) return; t.zoom = d ? Math.max(50, Math.min(200, (t.zoom || 100) + d * 10)) : 100; t.frame.contentDocument.documentElement.style.zoom = t.zoom / 100; push(); };
  const newTab = hidden => { add(HOME, { hidden }); setTimeout(() => send("focus-url"), 60); };
  const under = s => { const b = box(), r = ui.contentDocument.querySelector(s).getBoundingClientRect(); return [b.x + r.right, b.y + r.bottom + 6]; };
  const hits = q => (active.frame.contentDocument.body.innerText.toLowerCase().split(q.toLowerCase()).length - 1);
  let spot = 0;
  const CMD = {
    select: pick, close: shut, new: () => newTab(), reload, stop() {}, back: () => step(-1), forward: () => step(1), go, home: () => load(active, HOME), fav: mark, glass: toggle, page: () => active.frame.contentWindow?.focus(), mute() {}, show() {}, update() {}, image: v => set("image", v),
    find(q) { const v = active.frame.contentWindow; if (!q || !q.text) { v.getSelection()?.removeAllRanges(); return; } const n = hits(q.text); if (q.first) { v.getSelection()?.removeAllRanges(); spot = 0; } if (n) { v.find(q.text, false, !!q.back, true); spot = ((spot + (q.back ? -1 : 1) - 1 + n) % n) + 1; } send("found", { n: n ? spot : 0, of: n }); },
    wall(d) { if (d?.bytes) { image = { bytes: d.bytes, w: d.w, h: d.h }; homes("wall"); moved(); } }, badpicture() {}, controls: () => controls(), ready() { push(); paper(); icons(); moved(); },
    ads() { const h = host(active.url), n = active.blocked; os.menu([{ t: !cfg.ads ? "The ad blocker is off" : `${n} pretend ad${n === 1 ? "" : "s"} blocked here`, off: true }, null, { t: `Block ads on ${h}`, on: cfg.ads && !cfg.adsOff.includes(h), off: !cfg.ads, do() { cfg.adsOff = cfg.adsOff.includes(h) ? cfg.adsOff.filter(x => x !== h) : [...cfg.adsOff, h]; reload(); } }, { t: "Ad blocker", on: cfg.ads, do() { cfg.ads = !cfg.ads; homes("home", homeState()); reload(); } }, null, { t: "Ad blocker settings", do: () => openLib("ads") }], ...under("#ads")); },
    menu() { const u = active.url, h = host(u), s = web(u); os.menu([{ t: "New tab", do: () => newTab() }, { t: "New private tab", do: () => newTab(true) }, { t: "Reopen closed tab", off: !closed.length, do: again }, null, { t: "Glass mode", on: cfg.glass, do: toggle }, { t: "Customize…", do: () => tellHome("customize") }, { t: "Choose background picture…", do: choose }, { t: s ? `Glass on ${h}` : "Glass on this site", on: s && !cfg.off.includes(h), off: !s || !cfg.glass, do() { cfg.off = cfg.off.includes(h) ? cfg.off.filter(x => x !== h) : [...cfg.off, h]; refresh(); } }, null, { t: "Bookmarks", do: () => openLib("bookmarks") }, { t: "History", do: () => openLib("history") }, { t: "Downloads", do: () => openLib("downloads") }, { t: `Ad blocker (${cfg.ads ? "on" : "off"})`, do: () => openLib("ads") }, null, { t: "Find in page", off: !s, do: () => send("find-open") }, { t: "Zoom in", off: !s, do: () => zoom(1) }, { t: "Zoom out", off: !s, do: () => zoom(-1) }, { t: "Pop out video", off: !s, do: () => real("Popping out videos") }, { t: "Save page as picture", off: !s, do: () => real("Saving pictures") }, null, { t: "Show the tour", do: () => tellHome("tour") }, { t: "Terms, privacy and credits", do: () => add("glass://about/") }], ...under("#menu")); }
  };
  const keys = d => d.addEventListener("keydown", e => { const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(); const f = e.altKey && e.shiftKey && e.code === "KeyG" ? toggle : c && !e.shiftKey && k === "f" && web(active.url) ? () => send("find-open") : c && !e.shiftKey && k === "d" ? mark : c && !e.shiftKey && k === "l" ? () => send("focus-url") : e.altKey && e.key === "ArrowLeft" ? () => step(-1) : e.altKey && e.key === "ArrowRight" ? () => step(1) : null; if (f) { e.preventDefault(); f(); } });
  const buttons = w.controls(); function controls() { const G = ui.contentWindow?.Glass, d = cfg.glass && (!G || G.toneAt(box().w - 140, 0, 140, 50) === "dark") || (!cfg.glass && !!ui.contentWindow?.matchMedia("(prefers-color-scheme:dark)").matches); buttons.classList.toggle("dark", d); }

  // ---------- start ----------
  ui.srcdoc = await page(APP + "ui.html", bridge("glass", { cmd: (n, a) => dead || Object.hasOwn(CMD, n) && setTimeout(() => dead || active || n === "ready" ? CMD[n](a) : 0), on: (k, f) => (ears[k] ||= []).push(f) }));
  w.moved = () => { fit(); layout(); moved(); controls(); }; w.gone = () => { dead = true; delete window[KEY]; os.off("wall", onWall); };
  const onWall = () => { paper(); icons(); moved(); }; os.on("wall", onWall);
  const fit = () => ui.contentDocument?.documentElement.classList.toggle("phone", os.small());
  ui.onload = () => { const d = ui.contentDocument; d.head.append(Object.assign(d.createElement("style"), { textContent: ".phone #bar{padding:0 8px!important;gap:6px!important}.phone :is(#forward,#home){display:none}.phone #url{padding-left:12px!important;text-align:left}" })); fit(); const b = d.querySelector("#bar"); b.style.touchAction = "none"; b.addEventListener("pointerdown", e => { if (!e.target.closest("button,#find") && e.target !== d.activeElement) w.drag(e, false, () => d.activeElement?.blur()); }); b.addEventListener("dblclick", e => e.target.closest("button,input,.cap") || w.max()); d.addEventListener("pointerdown", () => { os.close(); os.focus(w); }, true); keys(d); controls(); };
  w.el.prepend(ui); w.el.append(buttons); add();
};
