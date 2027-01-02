const { app, BrowserWindow, WebContentsView, Menu, ipcMain, dialog, shell, session, protocol, net, clipboard, screen, nativeTheme, nativeImage } = require("electron");
// Settings stay in the folder used before the browser was renamed, so nothing is lost.
if (!app.commandLine.hasSwitch("user-data-dir")) {
  const { join } = require("path"), at = n => join(app.getPath("appData"), n), old = ["Glass Browser", "glass-browser"];
  app.setPath("userData", at(old.find(n => require("fs").existsSync(join(at(n), "glass-settings.json"))) || old[0]));
}
const { Wallpaper } = require("./wallpaper"), updater = require("./updater"), desktop = require("./desktop"), lib = require("./library"), adblock = require("./adblock"), logos = require("./logos"), Style = require("./style");
const path = require("path"), fs = require("fs"), { pathToFileURL } = require("url");

protocol.registerSchemesAsPrivileged([{ scheme: "glass", privileges: { standard: true, secure: true } }]);
// Sites reject unknown browser names, so report the plain Chromium version underneath.
app.userAgentFallback = app.userAgentFallback.replace(/\s(?:Electron|Liquid Browser|LiquidBrowser|liquid-browser|Glass-da-browser|glass-browser|GlassBrowser|Glass Browser)\/\S+/gi, "");
// Wayland hides where a window is, which glass mode needs, so use the X11 mode that every Wayland desktop includes.
if (process.platform === "linux" && app.isPackaged && process.env.DISPLAY && app.commandLine.getSwitchValue("ozone-platform") === "wayland" && !process.argv.some(a => a.startsWith("--ozone-platform="))) {
  require("child_process").spawn(process.execPath, ["--ozone-platform=x11", ...process.argv.slice(1)], { detached: true, stdio: "ignore" }).unref();
  process.exit(0);
}
const closing = process.argv.includes("--quit");
if (!app.requestSingleInstanceLock() || closing) app.exit(0);

const HOME = "glass://home/";
// Glass mode floats the page; the plain look runs it edge to edge.
const pad = () => cfg.glass ? 8 : 0, topOf = () => cfg.glass ? (tabs.length > 1 ? 100 : 60) : (tabs.length > 1 ? 90 : 52);
const ENGINES = {
  google: ["Google", "https://www.google.com/search?q="],
  duckduckgo: ["DuckDuckGo", "https://duckduckgo.com/?q="],
  bing: ["Bing", "https://www.bing.com/search?q="]
};
const DEFAULTS = {
  welcomed: false, theme: "auto", fixed: false, ads: true, adsOff: [], adCount: 0,
  look: 0, apps: true, picture: "", auto: null, style: {}, live: true, glass: false, clarity: 55, off: [], engine: "google", open: [], bounds: null,
  favorites: [
    { title: "YouTube", url: "https://www.youtube.com/" }, { title: "Google", url: "https://www.google.com/" },
    { title: "GitHub", url: "https://github.com/" }, { title: "Wikipedia", url: "https://www.wikipedia.org/" }
  ]
};

// ---------- saved settings ----------
const file = path.join(app.getPath("userData"), "glass-settings.json");
let cfg = { ...DEFAULTS };
try { cfg = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file, "utf8")) }; } catch {}
// Older versions always started in glass mode; plain is the normal look now.
if (cfg.look < 3) { cfg.look = 3; cfg.glass = false; }
if (cfg.auto === null) cfg.auto = !cfg.picture; // auto = follow the desktop wallpaper
cfg.style = Style.clean(cfg.style);
if (process.env.GLASS_NO_WELCOME) cfg.welcomed = true; // for automated tests
let saveTimer;
const write = () => { clearTimeout(saveTimer); try { fs.writeFileSync(file + ".tmp", JSON.stringify(cfg, null, 1)); fs.renameSync(file + ".tmp", file); } catch {} };
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(write, 300); };

// ---------- state ----------
let win, tabs = [], active = null, nextId = 1, closed = [], pageFull = false, quitting = false;
const tab = id => tabs.find(t => t.id === id);
const wc = () => active && active.view.webContents;
const hostOf = u => { try { return new URL(u).hostname; } catch { return ""; } };
const isWeb = u => /^https?:/i.test(u);

function toUrl(text) {
  text = text.trim();
  if (!text) return null;
  if (/^(https?|glass):\/\//i.test(text)) return text;
  if (!/\s/.test(text)) {
    if (/^(localhost|\d{1,3}(\.\d{1,3}){3}|\[[\da-f:]+\])(:\d+)?([/?#]|$)/i.test(text)) return "http://" + text;
    if (/^[^\s/?#@:]+\.[a-z\u00a1-\uffff][a-z\d\u00a1-\uffff-]+(:\d+)?([/?#]|$)/i.test(text)) return "https://" + text;
  }
  return (ENGINES[cfg.engine] || ENGINES.google)[1] + encodeURIComponent(text);
}

let pushTimer;
function push() {
  if (pushTimer) return;
  pushTimer = setTimeout(() => {
    pushTimer = null;
    if (!win || win.isDestroyed()) return;
    const c = wc(), url = c ? c.getURL() : "";
    win.webContents.send("state", {
      tabs: tabs.map(t => ({ id: t.id, title: t.title, icon: t.icon, loading: t.loading, audible: t.view.webContents.isCurrentlyAudible(), muted: t.view.webContents.isAudioMuted(), hidden: t.hidden })),
      active: active && active.id,
      url: active && active.failed ? active.failed : url === HOME ? "" : url,
      back: !!c && c.navigationHistory.canGoBack(), forward: !!c && c.navigationHistory.canGoForward(),
      loading: !!active && active.loading, fav: lib.marked(url), ads: cfg.ads && !cfg.adsOff.includes(hostOf(url)), blocked: active?.blocked || 0, web: isWeb(url),
      style: cfg.style, glass: cfg.glass, siteOff: cfg.off.includes(hostOf(url)), under: url !== HOME, engine: (ENGINES[cfg.engine] || ENGINES.google)[0],
      hidden: !!active?.hidden, zoom: c ? Math.round(c.getZoomFactor() * 100) : 100
    });
  }, 16);
}

function layout() {
  if (!active || !win) return;
  const [w, h] = win.getContentSize();
  active.view.setBorderRadius(pageFull || !cfg.glass ? 0 : 18);
  active.view.setBounds(pageFull ? { x: 0, y: 0, width: w, height: h } : { x: pad(), y: topOf(), width: Math.max(1, w - pad() * 2), height: Math.max(1, h - topOf() - pad()) });
}

// ---------- glass on pages ----------
const glassCode = fs.readFileSync(path.join(__dirname, "glass.js"), "utf8");
const WORLD = 1007;
const glassCfg = () => ({ on: cfg.glass, clarity: cfg.clarity, off: cfg.off });
// See-through pages show the wallpaper drawn underneath; anything without glass gets a normal white base.
function backing(t) {
  const u = t.view.webContents.getURL();
  const clear = u.startsWith("glass:") || (isWeb(u) && t.html && cfg.glass && !cfg.off.includes(hostOf(u)));
  if (t.clear !== clear) t.view.setBackgroundColor((t.clear = clear) ? "#00000000" : "#ffffff");
}
function injectGlass(t) {
  const c = t.view.webContents;
  if (!isWeb(c.getURL())) return backing(t);
  const shim = `{const ls=new Set();
    globalThis.chrome={storage:{onChanged:{addListener:f=>ls.add(f),removeListener:f=>ls.delete(f)},local:{get:async()=>(${JSON.stringify(glassCfg())})}}};
    globalThis.__glass=c=>{const ch={};for(const k in c)ch[k]={newValue:c[k]};ls.forEach(f=>f(ch,"local"))};}`;
  c.executeJavaScriptInIsolatedWorld(WORLD, [{ code: `/^https?:$/.test(location.protocol)&&/html/.test(document.contentType)&&document.documentElement instanceof HTMLHtmlElement&&(()=>{${shim}\n${glassCode}\nreturn true})()` }])
    .then(ok => { t.html = [].concat(ok).at(-1) === true; backing(t); }).catch(() => { t.html = false; backing(t); });
}
// Optional: use the chosen font on websites too (icons and code keep theirs).
async function siteFont(t) {
  const c = t.view.webContents;
  if (!isWeb(c.getURL())) return;
  const f = cfg.style.siteFont ? cfg.style.font : "", old = t.fontKey;
  if (old && old.f === f) return;
  t.fontKey = { f };
  try {
    if (old?.css) await c.removeInsertedCSS(old.css);
    if (!f) return;
    if (!f.startsWith("pc:") && f !== "system") {
      const b = fs.readFileSync(path.join(__dirname, "fonts", f + ".woff2")).toString("base64");
      await c.executeJavaScriptInIsolatedWorld(WORLD, [{ code: `(()=>{const b=Uint8Array.from(atob("${b}"),x=>x.charCodeAt(0));const f=new FontFace("gb-${f}",b,{weight:"100 900"});document.fonts.add(f);f.load();return 1})()` }]);
    }
    const mine = t.fontKey, css = await c.insertCSS(`body,body :not(i,svg,svg *,code,pre,kbd,samp,code *,pre *,[class*="icon" i],[class*="symbol" i],[class*="glyph" i],[class^="fa-"],[class*=" fa-"],[aria-hidden="true"]){font-family:${Style.family(f)}!important}`);
    mine.css = css;
  } catch {}
}
function toHome(msg) { if (!active) return; const c = wc(); if (c.getURL() === HOME) c.send(msg); else { c.loadURL(HOME).catch(() => {}); c.once("did-finish-load", () => setTimeout(() => !c.isDestroyed() && c.send(msg), 300)); } }
function updateGlass() {
  save(); push(); layout(); wall.on(cfg.glass); syncApps(); showApps(); moved();
  for (const t of tabs) {
    const c = t.view.webContents;
    backing(t);
    if (isWeb(c.getURL())) c.executeJavaScriptInIsolatedWorld(WORLD, [{ code: `globalThis.__glass&&__glass(${JSON.stringify(glassCfg())});0` }]).catch(() => {});
    else c.send("home", homeState());
  }
  toLib("look", lookState());
}
const homeState = () => ({ welcomed: cfg.welcomed, picture: !!cfg.picture, style: cfg.style, auto: cfg.auto, fixed: cfg.fixed, theme: cfg.theme, live: cfg.live, glass: cfg.glass, apps: cfg.apps, ads: cfg.ads, clarity: cfg.clarity, engine: cfg.engine, engines: Object.entries(ENGINES).map(([k, v]) => [k, v[0]]), favorites: cfg.favorites.map(f => { const l = f.pic ? { d: f.pic, full: f.full } : logos.logo(f.url); return { title: f.title, url: f.url, own: !!f.pic, icon: l ? l.d : "", full: !!(l && l.full), small: !!(l && l.small), glyph: f.pic ? "" : logos.glyph(f.url) }; }) });

// ---------- tabs ----------
// Private tabs share one separate session that lives only in memory. It's emptied when the last one closes.
const PRIVATE = "private";
function addTab(url = HOME, { background = false, index, hidden = false } = {}) {
  const view = new WebContentsView({ webPreferences: { preload: path.join(__dirname, "page-preload.js"), sandbox: true, contextIsolation: true, nodeIntegration: false, ...(hidden ? { partition: PRIVATE } : {}) } });
  view.setBackgroundColor("#00000000");
  const t = { id: nextId++, view, title: hidden ? "Private tab" : "New tab", hidden, icon: "", loading: false, failed: "", clear: true, html: true, blocked: 0 };
  tabs.splice(index ?? tabs.length, 0, t);
  wire(t);
  layout();
  view.webContents.loadURL(url).catch(() => {});
  if (background) push(); else select(t.id);
  return t;
}
function select(id) {
  const t = tab(id);
  if (!t || t === active) return;
  leaveFull();
  win.webContents.send("find-close");
  if (active) { active.view.webContents.stopFindInPage("clearSelection"); win.contentView.removeChildView(active.view); }
  active = t;
  win.contentView.addChildView(t.view);
  layout(); moved(); push();
  if (t.view.webContents.getURL() !== HOME) t.view.webContents.focus();
}
function closeTab(id) { const t = tab(id); if (t) t.view.webContents.close({ waitForBeforeUnload: true }); }
function gone(t) {
  const i = tabs.indexOf(t);
  if (i < 0) return;
  tabs.splice(i, 1);
  if (t.hidden) { if (!tabs.some(x => x.hidden)) { const s = session.fromPartition(PRIVATE); s.clearStorageData().catch(() => {}); s.clearCache().catch(() => {}); } }
  else if (isWeb(t.last || "")) closed.push(t.last);
  if (win.isDestroyed() || quitting) return;
  if (active === t) {
    leaveFull();
    win.contentView.removeChildView(t.view);
    active = null;
    if (tabs.length) select(tabs[Math.min(i, tabs.length - 1)].id); else win.close();
  }
  layout(); remember(); push();
}
function remember() { cfg.open = tabs.filter(t => !t.hidden).map(t => t.last).filter(u => isWeb(u || "")); save(); }
function step(n) { if (active) select(tabs[(tabs.indexOf(active) + n + tabs.length) % tabs.length].id); }
function leaveFull() { if (pageFull) { pageFull = false; win.setFullScreen(false); active?.view.webContents.executeJavaScript("document.fullscreenElement&&document.exitFullscreen();0").catch(() => {}); } }

function wire(t) {
  const c = t.view.webContents;
  guard(c);
  c.on("page-title-updated", (_, title) => { t.title = t.hidden && c.getURL() === HOME ? "Private tab" : title; if (!t.hidden) lib.named(c.getURL(), title); push(); });
  c.on("page-favicon-updated", (_, l) => { t.icon = l.find(u => /^(https?|data):/.test(u)) || ""; push(); });
  c.on("did-start-loading", () => { t.loading = true; push(); });
  c.on("did-stop-loading", () => { t.loading = false; push(); });
  c.on("did-start-navigation", d => { if (d.isMainFrame && !d.isSameDocument) { t.icon = ""; t.blocked = 0; if (!d.url.startsWith("glass://error")) t.failed = ""; } });
  const moved = () => { const u = c.getURL(); if (u === HOME) t.title = t.hidden ? "Private tab" : "New tab"; if (!u.startsWith("glass://error")) t.last = u; remember(); push(); };
  c.on("did-navigate", () => {
    // Drop the failed entry so Back skips past the error page.
    const h = c.navigationHistory, i = h.getActiveIndex();
    if (c.getURL().startsWith("glass://error") && i > 0 && h.getEntryAtIndex(i - 1)?.url === t.failed) h.removeEntryAtIndex(i - 1);
    moved(); if (!t.hidden) lib.visit(c.getURL(), c.getTitle());
  });
  c.on("did-navigate-in-page", (_, u, main) => { if (main) { moved(); if (!t.hidden) lib.visit(u, c.getTitle()); } });
  c.on("dom-ready", () => { t.fontKey = null; injectGlass(t); siteFont(t); adblock.tidy(c, code => c.executeJavaScriptInIsolatedWorld(WORLD + 1, [{ code }])); });
  c.on("did-fail-load", (_, code, desc, url, main) => {
    if (!main || code === -3 || url.startsWith("glass:")) return;
    t.failed = url;
    c.loadURL("glass://error/?" + new URLSearchParams({ url, desc, code })).catch(() => {});
  });
  c.on("render-process-gone", (_, d) => {
    if (d.reason === "clean-exit" || quitting || c.isDestroyed()) return;
    t.failed = c.getURL();
    c.loadURL("glass://error/?" + new URLSearchParams({ url: t.failed, desc: "This page crashed", code: 0 })).catch(() => {});
  });
  c.on("audio-state-changed", push);
  c.on("zoom-changed", (_, dir) => zoom(dir === "in" ? 1 : -1, c));
  c.on("found-in-page", (_, r) => win.webContents.send("found", { n: r.activeMatchOrdinal, of: r.matches }));
  c.on("enter-html-full-screen", () => { if (t === active) { pageFull = true; win.setFullScreen(true); layout(); } });
  c.on("leave-html-full-screen", () => { pageFull = false; win.setFullScreen(false); layout(); });
  c.on("destroyed", () => gone(t));
}

// Rules for every web page, including pop-up windows.
function guard(c) {
  const cid = c.id;
  c.on("did-navigate", () => adblock.settled(cid)); c.on("destroyed", () => adblock.settled(cid));
  c.on("will-frame-navigate", e => {
    const from = e.initiator ? e.initiator.url : c.getURL();
    if (/^(https?|about|blob|data):/i.test(e.url)) return;
    if (e.url.startsWith("glass:") && from.startsWith("glass:") && e.isMainFrame) return;
    e.preventDefault();
    if (/^(mailto|tel):/i.test(e.url)) askExternal(e.url);
  });
  c.setWindowOpenHandler(d => {
    if (/^(mailto|tel):/i.test(d.url)) { askExternal(d.url); return { action: "deny" }; }
    if (!isWeb(d.url) && !/^(about:blank|blob:)/.test(d.url)) return { action: "deny" };
    // Sign-in pop-ups need a real linked window.
    if (d.disposition === "new-window" || !isWeb(d.url))
      return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: path.join(__dirname, "icon.png"), webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, preload: undefined } } };
    const at = active ? tabs.indexOf(active) + 1 : undefined;
    addTab(d.url, { background: d.disposition === "background-tab", index: at, hidden: isPrivate(c) });
    return { action: "deny" };
  });
  c.on("did-create-window", w => {
    guard(w.webContents);
    w.removeMenu();
    // No address bar on pop-ups, so keep the real site name in the title.
    const name = () => w.setTitle((hostOf(w.webContents.getURL()) || "Pop-up") + " - " + w.webContents.getTitle());
    w.on("page-title-updated", e => { e.preventDefault(); name(); });
    w.webContents.on("did-navigate", name);
  });
  c.on("will-prevent-unload", e => {
    const r = dialog.showMessageBoxSync(win, { type: "question", message: "Leave this page?", detail: "Changes you made may not be saved.", buttons: ["Leave", "Stay"], defaultId: 1, cancelId: 1 });
    if (r === 0) e.preventDefault();
  });
  c.on("context-menu", (_, p) => contextMenu(c, p));
}
let asking = false;
async function askExternal(url) {
  if (asking) return;
  asking = true;
  const r = await dialog.showMessageBox(win, { message: "Open another app?", detail: url.slice(0, 200), buttons: ["Open", "Cancel"], defaultId: 1, cancelId: 1 });
  asking = false;
  if (r.response === 0) shell.openExternal(url);
}

function contextMenu(c, p) {
  const m = [], sep = () => m.length && m.push({ type: "separator" });
  if (isWeb(p.linkURL)) m.push({ label: "Open link in new tab", click: () => addTab(p.linkURL, { background: true, index: tabs.indexOf(active) + 1, hidden: isPrivate(c) }) }, { label: "Open link in private tab", click: () => addTab(p.linkURL, { hidden: true }) }, { label: "Copy link", click: () => clipboard.writeText(p.linkURL) });
  if (p.mediaType === "image") { sep(); m.push({ label: "Copy image", click: () => c.copyImageAt(p.x, p.y) }, { label: "Save image as…", click: () => c.downloadURL(p.srcURL) }); }
  if (p.isEditable) {
    for (const s of p.dictionarySuggestions.slice(0, 4)) m.push({ label: s, click: () => c.replaceMisspelling(s) });
    sep(); m.push({ role: "cut", enabled: p.editFlags.canCut }, { role: "copy", enabled: p.editFlags.canCopy }, { role: "paste", enabled: p.editFlags.canPaste }, { role: "selectAll" });
  } else if (p.selectionText.trim()) {
    const s = p.selectionText.trim().replace(/\s+/g, " ");
    sep(); m.push({ role: "copy" }, { label: `Search for “${s.slice(0, 28)}${s.length > 28 ? "…" : ""}”`, click: () => addTab((ENGINES[cfg.engine] || ENGINES.google)[1] + encodeURIComponent(s.slice(0, 500)), { hidden: isPrivate(c) }) });
  }
  if (!m.length) m.push({ label: "Back", enabled: c.navigationHistory.canGoBack(), click: () => c.navigationHistory.goBack() }, { label: "Forward", enabled: c.navigationHistory.canGoForward(), click: () => c.navigationHistory.goForward() }, { label: "Reload", click: () => c.reload() });
  sep(); m.push({ label: "Inspect", click: () => c.inspectElement(p.x, p.y) });
  Menu.buildFromTemplate(m).popup({ window: BrowserWindow.fromWebContents(c) || win });
}

// ---------- commands ----------
function zoom(d, c = wc()) { if (c && isWeb(c.getURL())) { c.setZoomLevel(d ? Math.max(-4, Math.min(6, c.getZoomLevel() + d * 0.5)) : 0); push(); } }
function reload(hard) {
  const c = wc(); if (!c) return;
  if (active.failed) c.loadURL(active.failed).catch(() => {}); else hard ? c.reloadIgnoringCache() : c.reload();
}
const focusUrl = () => { win.webContents.focus(); win.webContents.send("focus-url"); };
const newTab = () => { addTab(); focusUrl(); };
const isPrivate = c => c.session === session.fromPartition(PRIVATE);
const newPrivate = () => { addTab(HOME, { hidden: true }); focusUrl(); };
const toast = d => win && !win.isDestroyed() && win.webContents.send("toast", d);
// Floats the biggest video on the page above your other windows.
async function popOut() {
  const c = wc(); if (!c) return;
  const say = await c.executeJavaScript(`(async()=>{if(document.pictureInPictureElement){await document.exitPictureInPicture();return""}const v=[...document.querySelectorAll("video")].filter(v=>v.readyState&&v.videoWidth).sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];if(!v)return"none";v.disablePictureInPicture=false;try{await v.requestPictureInPicture();return""}catch{return"no"}})()`, true).catch(() => "no");
  if (say) toast({ text: say === "none" ? "There's no video on this page" : "This video can't be popped out" });
}
// Saves what you can see of the page to your Pictures folder.
async function snapshot() {
  const c = wc(); if (!c) return;
  try {
    const im = await c.capturePage(), { width, height } = im.getSize(), b = im.toBitmap();
    for (let i = 0; i < b.length; i += 4) { const a = 255 - b[i + 3]; if (a) { b[i] = Math.min(255, b[i] + a); b[i + 1] = Math.min(255, b[i + 1] + a); b[i + 2] = Math.min(255, b[i + 2] + a); b[i + 3] = 255; } } // see-through pages get a white back
    const d = new Date(), n = x => String(x).padStart(2, "0"), dir = app.getPath("pictures"), name = `Page ${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())} ${n(d.getHours())}.${n(d.getMinutes())}.${n(d.getSeconds())}.png`, to = path.join(dir, name);
    await fs.promises.mkdir(dir, { recursive: true }); await fs.promises.writeFile(to, nativeImage.createFromBitmap(b, { width, height }).toPNG());
    const id = ++dl; downloads.set(id, to); toast({ id, text: "Saved a picture of this page", show: true });
  } catch { toast({ text: "Couldn't save a picture of this page" }); }
}
function toggleFav() {
  const u = wc()?.getURL(); if (!isWeb(u || "")) return;
  lib.mark(u, active.title);
  push();
}
// ---------- bookmarks, history, downloads and the ad blocker ----------
const LIB = "glass://library/";
const toLib = (ch, d) => { for (const t of tabs) if (t.view.webContents.getURL().startsWith(LIB)) t.view.webContents.send(ch, d); };
const lookState = () => ({ glass: cfg.glass, style: cfg.style });
function openLib(k) {
  if (active?.hidden) return void addTab(LIB + "#" + k);
  const t = tabs.find(t => t.view.webContents.getURL().startsWith(LIB));
  if (t) { select(t.id); t.view.webContents.loadURL(LIB + "#" + k).catch(() => {}); } else if (active && active.view.webContents.getURL() === HOME) wc().loadURL(LIB + "#" + k).catch(() => {}); else addTab(LIB + "#" + k);
}
function setAds(on) { cfg.ads = !!on; save(); push(); toLib("changed", "ads"); toHomes("home", homeState()); if (on) adblock.update(); }
function adsHere() {
  const h = hostOf(wc()?.getURL() || ""); if (!h) return;
  cfg.adsOff = cfg.adsOff.includes(h) ? cfg.adsOff.filter(x => x !== h) : [...cfg.adsOff, h];
  save(); push(); toLib("changed", "ads"); reload();
}
function adMenu() {
  const h = hostOf(wc()?.getURL() || ""), n = active?.blocked || 0;
  Menu.buildFromTemplate([
    { label: !cfg.ads ? "The ad blocker is off" : n === 1 ? "1 ad or tracker blocked here" : `${n} ads and trackers blocked here`, enabled: false }, { type: "separator" },
    { label: `Block ads on ${h}`, type: "checkbox", enabled: cfg.ads, checked: cfg.ads && !cfg.adsOff.includes(h), click: adsHere },
    { label: "Ad blocker", type: "checkbox", checked: cfg.ads, click: () => { setAds(!cfg.ads); reload(); } },
    { type: "separator" }, { label: "Ad blocker settings", click: () => openLib("ads") }
  ]).popup({ window: win });
}
const fromLib = e => e.senderFrame && !e.senderFrame.parent && e.senderFrame.url.startsWith(LIB);
const LIBDO = {
  look: lookState, list: lib.list, rename: lib.rename, clear: k => lib.clear(k), keep: lib.keep,
  act: async (k, id) => {
    if (k === "import") {
      const r = await dialog.showOpenDialog(win, { title: "Choose a bookmarks file", properties: ["openFile"], filters: [{ name: "Bookmarks", extensions: ["html", "htm"] }] });
      if (r.canceled || !r.filePaths[0]) return "";
      try { const n = lib.importFile(await fs.promises.readFile(r.filePaths[0], "utf8")); push(); return n ? `Added ${n} bookmark${n === 1 ? "" : "s"}` : "No new bookmarks in that file"; } catch { return "Couldn't read that file"; }
    }
    if (k === "home") { const b = lib.act("find", id); return b ? saveSite({ url: b.url, title: b.title }) : ""; }
    const out = await lib.act(k, id); push(); return typeof out === "string" ? out : "";
  },
  ads: () => ({ on: cfg.ads, off: cfg.adsOff, count: cfg.adCount, updated: adblock.updated() }),
  setAds: (k, v) => {
    if (k === "on") return setAds(v);
    if (k === "block") { cfg.adsOff = cfg.adsOff.filter(x => x !== v); save(); push(); return toLib("changed", "ads"); }
    if (k === "update") return adblock.update(true);
  }
};
ipcMain.handle("lib", (e, f, ...a) => fromLib(e) && Object.hasOwn(LIBDO, f) ? LIBDO[f](...a) : null);
function toggleSite() {
  const h = hostOf(wc()?.getURL() || ""); if (!h) return;
  cfg.off = cfg.off.includes(h) ? cfg.off.filter(x => x !== h) : [...cfg.off, h];
  updateGlass();
}
const setTheme = v => { cfg.theme = v; nativeTheme.themeSource = v === "auto" ? "system" : v; };
const toggleGlass = () => { cfg.glass = !cfg.glass; updateGlass(); };
async function clearData() {
  const r = await dialog.showMessageBox(win, { type: "warning", message: "Clear browsing data?", detail: "This signs you out of every site and removes your history, cookies, saved site data and cached files. Bookmarks and your home page sites stay. It can't be undone.", buttons: ["Clear", "Cancel"], defaultId: 1, cancelId: 1 });
  if (r.response) return;
  await session.fromPartition(PRIVATE).clearStorageData();
  await session.defaultSession.clearStorageData(); await session.defaultSession.clearCache();
  granted.clear(); closed = []; lib.clear("history");
  win.webContents.send("toast", { text: "Browsing data cleared" });
}
const CMD = {
  select, close: closeTab, new: newTab, reload: () => reload(), stop: () => wc()?.stop(),
  back: () => wc()?.navigationHistory.goBack(), forward: () => wc()?.navigationHistory.goForward(),
  go: s => { const u = typeof s === "string" && toUrl(s); if (u && wc()) { wc().loadURL(u).catch(() => {}); wc().focus(); } },
  ads: () => adMenu(), home: () => wc()?.loadURL(HOME).catch(() => {}), fav: toggleFav, glass: toggleGlass, page: () => wc()?.focus(),
  mute: id => { const c = tab(id)?.view.webContents; if (c) { c.setAudioMuted(!c.isAudioMuted()); push(); } },
  find: q => { const c = wc(); if (!c) return; q && q.text ? c.findInPage(q.text, { forward: !q.back, findNext: !!q.first }) : c.stopFindInPage("clearSelection"); },
  menu: () => menuTemplate().popup({ window: win }),
  wall: d => { wall.composed(d); if (d && d.own && before !== null) { wipe(before); before = null; } }, badpicture: () => pictureFile() && dropPicture(true), controls: tone => { try { win.setTitleBarOverlay({ color: "#00000000", symbolColor: tone === "dark" ? "#ffffff" : "#0b1526", height: 50 }); } catch {} },
  image: d => pictureFrom(d),
  update: () => updater.install(),
  show: i => { const p = downloads.get(i); if (p) shell.showItemInFolder(p); },
  ready: push
};
ipcMain.on("cmd", (e, name, arg) => { if (win && e.sender === win.webContents && Object.hasOwn(CMD, name)) CMD[name](arg); });

// Add or change one of the sites on the home page.
function saveSite(v) {
  let t = String(v?.url || "").trim(), u;
  if (!/^https?:\/\//i.test(t)) t = (/^(localhost|\d{1,3}(\.\d{1,3}){3})(:|\/|$)/i.test(t) ? "http://" : "https://") + t;
  try { u = new URL(t); } catch { return "That address doesn't look right"; }
  if (!/^https?:$/.test(u.protocol) || !/\.|^localhost$|^\[/.test(u.hostname) || /\s/.test(t)) return "That address doesn't look right";
  const old = cfg.favorites.findIndex(f => f.url === v.was);
  if (cfg.favorites.some((f, i) => f.url === u.href && i !== old)) return "You already have that site";
  if (old < 0 && cfg.favorites.length >= 60) return "You can have up to 60 sites";
  const f = { title: String(v.title || "").trim().slice(0, 60) || u.hostname.replace(/^www\./, ""), url: u.href }, before = cfg.favorites[old];
  if (typeof v.pic === "string" && v.pic.length < 6e5 && /^data:image\/png;base64,[A-Za-z\d+/=]+$/.test(v.pic)) { f.pic = v.pic; f.full = !!v.full; }
  else if (v.pic === undefined && before?.pic) { f.pic = before.pic; f.full = before.full; }
  cfg.favorites = old < 0 ? [...cfg.favorites, f] : cfg.favorites.map((x, i) => i === old ? f : x);
  save(); push(); toHomes("home", homeState());
  logos.load([f.url], () => toHomes("home", homeState()));
  return "";
}
// Only our own home page may use these.
const fromHome = e => e.senderFrame && !e.senderFrame.parent && e.senderFrame.url.startsWith(HOME);
ipcMain.handle("home-get", e => { if (!fromHome(e)) return null; logos.load(cfg.favorites.map(f => f.url), () => toHomes("home", homeState())); return homeState(); });
ipcMain.handle("home-apps", e => fromHome(e) ? homeApps() : null);
ipcMain.handle("home-site", (e, v) => fromHome(e) ? saveSite(v) : "");
ipcMain.handle("home-wall", e => fromHome(e) ? { ...wall.image, ...homePos() } : null);
ipcMain.on("home-set", (e, k, v) => {
  if (!fromHome(e)) return;
  if (k === "go") return CMD.go(String(v));
  if (k === "app") return void desktop.open(v).then(err => err && win.webContents.send("toast", { text: "Couldn't open that app" }));
  if (k === "welcomed") { cfg.welcomed = true; save(); return; }
  if (k === "about") return void addTab("glass://about/" + (["terms", "privacy", "credits"].includes(v) ? "#" + v : ""));
  if (k === "ads") return setAds(v);
  if (k === "library") return openLib(String(v));
  if (k === "glass") cfg.glass = !!v;
  else if (k === "apps" || k === "live") { cfg[k] = !!v; updateGlass(); return showApps(); }
  else if (k === "style") { cfg.style = v === "reset" ? Style.clean() : Style.clean(v, cfg.style); save(); push(); toHomes("home", homeState()); for (const t of tabs) siteFont(t); return; }
  else if (k === "image") return void pictureFrom(v);
  else if (k === "picture") return void choosePicture();
  else if (k === "auto") return void setAuto(v);
  else if (k === "fixed") cfg.fixed = !!v;
  else if (k === "theme" && ["auto", "light", "dark"].includes(v)) setTheme(v);
  else if (k === "clarity") cfg.clarity = Math.max(0, Math.min(100, +v || 0));
  else if (k === "engine" && Object.hasOwn(ENGINES, v)) cfg.engine = v;
  else if (k === "unfav") cfg.favorites = cfg.favorites.filter(f => f.url !== v);
  else return;
  updateGlass();
});

function menuTemplate() {
  const u = wc()?.getURL() || "", web = isWeb(u);
  return Menu.buildFromTemplate([
    { label: "New tab", accelerator: "CmdOrCtrl+T", click: newTab },
    { label: "New private tab", accelerator: "CmdOrCtrl+Shift+N", click: newPrivate },
    { label: "Reopen closed tab", accelerator: "CmdOrCtrl+Shift+T", enabled: !!closed.length, click: () => closed.length && addTab(closed.pop()) },
    { type: "separator" },
    { label: "Glass mode", type: "checkbox", checked: cfg.glass, accelerator: "Alt+Shift+G", click: toggleGlass },
    { label: "Customize…", click: () => toHome("customize") },
    { label: "Choose background picture…", click: choosePicture },
    { label: "Auto background (follow my desktop)", type: "checkbox", checked: cfg.auto, click: () => setAuto(!cfg.auto) },
    { label: web ? `Glass on ${hostOf(u)}` : "Glass on this site", type: "checkbox", enabled: web && cfg.glass, checked: web && !cfg.off.includes(hostOf(u)), click: toggleSite },
    { type: "separator" },
    { label: "Bookmarks", accelerator: "CmdOrCtrl+Shift+O", click: () => openLib("bookmarks") },
    { label: "History", accelerator: "CmdOrCtrl+H", click: () => openLib("history") },
    { label: "Downloads", accelerator: "CmdOrCtrl+J", click: () => openLib("downloads") },
    { label: cfg.ads ? "Ad blocker (on)" : "Ad blocker (off)", click: () => openLib("ads") },
    { type: "separator" },
    { label: "Find in page", accelerator: "CmdOrCtrl+F", click: () => { win.webContents.focus(); win.webContents.send("find-open"); } },
    { label: "Zoom in", accelerator: "CmdOrCtrl+=", click: () => zoom(1) }, { label: "Zoom out", accelerator: "CmdOrCtrl+-", click: () => zoom(-1) }, { label: "Actual size", accelerator: "CmdOrCtrl+0", click: () => zoom(0) },
    { label: "Pop out video", enabled: web, click: popOut },
    { label: "Save page as picture", enabled: web, click: snapshot },
    { label: "Print…", accelerator: "CmdOrCtrl+P", enabled: web, click: () => wc()?.print() },
    { type: "separator" },
    { label: "Clear browsing data…", click: clearData },
    { label: `Liquid Browser ${app.getVersion()}: check for updates`, click: () => updater.check(true) },
    { label: "Show the tour", click: () => toHome("tour") },
    { label: "Terms, privacy and credits", click: () => addTab("glass://about/") },
    { label: "Developer tools", accelerator: "F12", click: () => wc()?.toggleDevTools() },
    { type: "separator" }, { label: "Quit", accelerator: "CmdOrCtrl+Q", click: () => app.quit() }
  ]);
}
function hotkeys() {
  const k = (accelerator, click) => ({ label: accelerator, accelerator, click });
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: "Browser", submenu: [
    k("CmdOrCtrl+T", newTab), k("CmdOrCtrl+Shift+N", newPrivate), k("CmdOrCtrl+W", () => active && closeTab(active.id)), k("CmdOrCtrl+Shift+T", () => closed.length && addTab(closed.pop())),
    k("CmdOrCtrl+L", focusUrl), k("Alt+D", focusUrl), k("CmdOrCtrl+R", () => reload()), k("F5", () => reload()), k("CmdOrCtrl+Shift+R", () => reload(true)),
    k("Alt+Left", CMD.back), k("Alt+Right", CMD.forward), k("CmdOrCtrl+D", toggleFav), k("CmdOrCtrl+Shift+O", () => openLib("bookmarks")), k("CmdOrCtrl+H", () => openLib("history")), k("CmdOrCtrl+J", () => openLib("downloads")), k("CmdOrCtrl+F", () => { win.webContents.focus(); win.webContents.send("find-open"); }),
    k("CmdOrCtrl+=", () => zoom(1)), k("CmdOrCtrl+Plus", () => zoom(1)), k("CmdOrCtrl+-", () => zoom(-1)), k("CmdOrCtrl+0", () => zoom(0)),
    k("Ctrl+Tab", () => step(1)), k("Ctrl+Shift+Tab", () => step(-1)), k("Alt+Shift+G", toggleGlass), k("CmdOrCtrl+P", () => wc()?.print()),
    k("F12", () => wc()?.toggleDevTools()), k("F11", () => win.setFullScreen(!win.isFullScreen())), k("CmdOrCtrl+Q", () => app.quit()),
    ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => k("CmdOrCtrl+" + n, () => tabs[n - 1] && select(tabs[n - 1].id))), k("CmdOrCtrl+9", () => tabs.length && select(tabs.at(-1).id))
  ] }, { role: "editMenu" }]));
}

// ---------- permissions and downloads ----------
const FREE = new Set(["fullscreen", "pointerLock", "clipboard-sanitized-write"]);
const ASK = { media: "use your camera or microphone", geolocation: "know your location", notifications: "show notifications", "clipboard-read": "read your clipboard" };
const granted = new Map(); // until the browser closes
function permissions(s) {
  s.setPermissionRequestHandler(async (c, perm, cb, d) => {
    if (FREE.has(perm)) return cb(true);
    if (perm === "local-fonts" && c && c.getURL().startsWith(HOME)) return cb(true); // the font list in Customize
    let origin = ""; try { origin = new URL(d.requestingUrl || c.getURL()).origin; } catch {}
    if (!ASK[perm] || !/^https?:/.test(origin)) return cb(false);
    const key = origin + "|" + perm;
    if (!granted.has(key)) {
      const r = await dialog.showMessageBox(win, { type: "question", message: `Let ${origin} ${ASK[perm]}?`, detail: "This lasts until you close the browser.", buttons: ["Allow", "Block"], defaultId: 1, cancelId: 1 });
      granted.set(key, r.response === 0);
    }
    cb(granted.get(key));
  });
  s.setPermissionCheckHandler((_, perm, origin) => FREE.has(perm) || (perm === "local-fonts" && String(origin).startsWith("glass://home")) || granted.get(String(origin).replace(/\/$/, "") + "|" + perm) === true);
}
const downloads = new Map();
let dl = 0;
function handleDownloads(s) {
  s.on("will-download", (_, item) => {
    const id = ++dl;
    if (s !== session.fromPartition(PRIVATE)) lib.download(item);
    item.on("updated", () => { const n = item.getTotalBytes(); if (item.getSavePath()) win.webContents.send("toast", { id, text: `Downloading ${item.getFilename()}${n ? ` · ${Math.round(item.getReceivedBytes() / n * 100)}%` : ""}`, stay: true }); });
    item.once("done", (_, state) => {
      if (win.isDestroyed()) return;
      if (state === "completed") downloads.set(id, item.getSavePath());
      if (state !== "cancelled") win.webContents.send("toast", { id, text: state === "completed" ? `Saved ${path.basename(item.getSavePath())}` : `Couldn't download ${item.getFilename()}`, show: state === "completed" });
      else win.webContents.send("toast", null);
    });
  });
}

// ---------- wallpaper ----------
// Your own background picture is copied into the browser's folder, so moving the original doesn't break it.
const pictureFile = () => !cfg.auto && cfg.picture && path.join(app.getPath("userData"), cfg.picture);
const TYPES = ["jpg", "jpeg", "png", "webp", "bmp", "gif", "avif"];
let before = null; // the last good picture, kept until the new one has loaded
const wipe = n => n && fs.rm(path.join(app.getPath("userData"), n), { force: true }, () => {});
const BIG = 60e6;
// from: a file path, or the picture's bytes when it was pasted or dropped
function usePicture(from) {
  const bytes = typeof from !== "string", old = cfg.picture, name = "background-" + Date.now() + (bytes ? ".img" : path.extname(from).toLowerCase());
  try {
    if ((bytes ? from.length : fs.statSync(from).size) > BIG) return win.webContents.send("toast", { text: "That picture is too big. Try one under 60 MB." });
    const to = path.join(app.getPath("userData"), name);
    if (bytes) fs.writeFileSync(to, from); else fs.copyFileSync(from, to);
  } catch { return win.webContents.send("toast", { text: "Couldn't open that picture" }); }
  if (before === null) before = old; else wipe(old);
  cfg.picture = name; cfg.auto = false; cfg.glass = true;
  updateGlass(); wall.check(true); showApps();
}
async function pictureFrom(d) {
  if (d instanceof ArrayBuffer || ArrayBuffer.isView(d)) return d.byteLength && usePicture(Buffer.from(d.buffer || d, d.byteOffset || 0, d.byteLength));
  if (typeof d !== "string" || !/^(https?:|data:image\/)/i.test(d)) return;
  try { // a picture dragged over from a website
    const r = await net.fetch(d, { credentials: "omit", signal: AbortSignal.timeout(20000) });
    if (!r.ok || !/^image\//.test(r.headers.get("content-type") || "") || +r.headers.get("content-length") > BIG) throw 0;
    usePicture(Buffer.from(await r.arrayBuffer()));
  } catch { win.webContents.send("toast", { text: "Couldn't get that picture. Save it first, then drop the file here." }); }
}
async function choosePicture() {
  const r = await dialog.showOpenDialog(win, { title: "Choose a background", properties: ["openFile"], filters: [{ name: "Pictures", extensions: TYPES }], defaultPath: app.getPath("pictures") });
  if (!r.canceled && r.filePaths[0]) usePicture(r.filePaths[0]);
  else toHomes("home", homeState()); // nothing picked: put the switch back
}
function setAuto(on) {
  if (!on && !cfg.picture) return choosePicture();
  cfg.auto = !!on;
  updateGlass(); wall.check(true); toHomes("apps");
}
function dropPicture(bad) {
  wipe(cfg.picture);
  if (!bad) wipe(before);
  cfg.picture = bad && before || "";
  before = null;
  if (!cfg.picture) cfg.auto = true;
  updateGlass(); wall.check(true);
  if (bad) win.webContents.send("toast", { text: "That file isn't a picture the browser can show" });
}
const toHomes = (ch, d) => { for (const t of tabs) if (t.view.webContents.getURL().startsWith(HOME)) t.view.webContents.send(ch, d); };
const wall = new Wallpaper({ own: pictureFile, toUi: d => win && !win.isDestroyed() && win.webContents.send("wall-src", d), ready: () => { toHomes("wall"); moved(); } });
// Live apps sit exactly where they are on the desktop, so they show through the glass as the window moves.
const liveApps = () => cfg.glass && cfg.apps && cfg.live;
const syncApps = () => desktop.want(cfg.glass && cfg.apps, showApps);
function showApps() {
  if (!win || win.isDestroyed()) return;
  win.webContents.send("icons", liveApps() && wall.display && desktop.placed(wall.display) || []);
  toHomes("apps");
}
function status() {
  const { how, note, count } = desktop.status();
  return `${count} apps found. ` + (how === "live" ? "Following your desktop." : process.platform === "linux" ? "Linux doesn't share their exact places, so these are a best guess." : `Windows didn't share their exact places, so these are a best guess (${note || "no reply"}).`) + ` Version ${app.getVersion()}`;
}
async function homeApps() {
  const all = await desktop.list(), spots = liveApps() && wall.display && desktop.placed(wall.display);
  return spots ? { live: true, apps: spots, status: status() } : { live: false, apps: all.map(({ at, ...a }) => a), status: status() };
}
// Where the window sits on the screen, so the wallpaper inside it lines up with the one outside.
function place() {
  const b = win.getContentBounds(), d = screen.getDisplayMatching(b);
  if (wall.display?.id !== d.id) setTimeout(showApps);
  wall.use(d);
  const at = { sx: b.x - d.bounds.x, sy: b.y - d.bounds.y };
  // Everything lines up with the screen, so the background moves as the window moves. Your own picture can also stay still and fill the window.
  if (cfg.fixed && pictureFile()) { const k = Math.max(b.width / d.bounds.width, b.height / d.bounds.height); return { x: (d.bounds.width * k - b.width) / 2, y: (d.bounds.height * k - b.height) / 2, k, ...at }; }
  return { x: at.sx, y: at.sy, k: 1, ...at };
}
const homePos = () => { const p = place(); return pageFull ? p : { k: p.k, sx: p.sx + pad(), sy: p.sy + topOf(), x: p.x + pad(), y: p.y + topOf() }; };
function moved() {
  if (!win || win.isDestroyed() || win.isMinimized()) return;
  win.webContents.send("pos", place());
  toHomes("pos", homePos());
}

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 820, ...(cfg.bounds || {}), minWidth: 560, minHeight: 420, show: false, title: "Liquid Browser", icon: path.join(__dirname, "icon.png"),
    titleBarStyle: "hidden", titleBarOverlay: { color: "#00000000", symbolColor: "#ffffff", height: 50 }, backgroundColor: "#f5f5f7",
    ...(process.platform === "darwin" ? { trafficLightPosition: { x: 18, y: 20 } } : {}),
    webPreferences: { preload: path.join(__dirname, "ui-preload.js"), sandbox: true, contextIsolation: true }
  });
  win.webContents.on("will-navigate", e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.loadFile(path.join(__dirname, "ui.html"), { query: { os: process.platform } });
  win.once("ready-to-show", () => win.show());
  setTimeout(() => { if (!win.isDestroyed() && !win.isVisible() && !win.isMinimized()) win.show(); }, 5000); // in case that signal never comes
  win.on("resize", () => { layout(); moved(); });
  win.on("move", moved);
  win.on("restore", moved);
  screen.on("display-metrics-changed", moved);
  win.on("close", () => { if (!win.isFullScreen() && !win.isMinimized() && !win.isMaximized()) cfg.bounds = win.getBounds(); quitting = true; write(); });
  win.on("closed", () => { for (const t of [...tabs]) if (!t.view.webContents?.isDestroyed()) t.view.webContents?.close(); app.quit(); });
  win.webContents.once("did-finish-load", () => {
    const open = cfg.open.slice(0, 30), extra = argUrl(process.argv);
    wall.start(); wall.on(cfg.glass); syncApps(); moved();
    updater.start({ page: u => addTab(u), toast: d => !win.isDestroyed() && win.webContents.send("toast", d) });
    open.forEach(u => addTab(u, { background: true }));
    if (extra) addTab(extra); else if (open.length && cfg.welcomed) select(tabs[0].id); else if (cfg.welcomed) newTab(); else addTab();
  });
}
const argUrl = a => a.slice(1).find(isWeb);
app.on("second-instance", (_, argv) => { if (argv.includes("--quit")) return app.quit(); if (!win) return; if (win.isMinimized()) win.restore(); win.focus(); const u = argUrl(argv); if (u) addTab(u); });
app.on("will-quit", () => { desktop.stop(); lib.write(); });
app.on("window-all-closed", () => app.quit());

app.whenReady().then(() => {
  const pages = { home: "home.html", error: "error.html", about: "about.html", library: "library.html" };
  const assets = { "/tokens.css": "tokens.css", "/home.js": "home.js", "/lens.js": "lens.js", "/icon.png": "icon.png", "/tour.js": "tour.js", "/icon.js": "icon.js", "/style.js": "style.js", "/fonts.css": "fonts.css", "/drop.js": "drop.js", "/error.js": "error.js", "/library-page.js": "library-page.js" };
  const secret = session.fromPartition(PRIVATE);
  nativeTheme.themeSource = cfg.theme === "light" || cfg.theme === "dark" ? cfg.theme : "system";
  const serve = r => {
    // Our own pages only. Websites can't look inside the browser.
    if (/^https?:/i.test(r.headers.get("origin") || r.referrer || r.headers.get("referer") || "")) return new Response("", { status: 403 });
    const u = new URL(r.url), f = u.pathname === "/" ? pages[u.hostname] : assets[u.pathname] || (/^\/fonts\/[\w-]+\.woff2$/.test(u.pathname) && u.pathname.slice(1));
    return f ? net.fetch(pathToFileURL(path.join(__dirname, f)).toString()) : new Response("Not found", { status: 404 });
  };
  for (const s of [session.defaultSession, secret]) { s.protocol.handle("glass", serve); permissions(s); handleDownloads(s); }
  lib.start(k => { toLib("changed", k); push(); });
  const byId = id => tabs.find(t => !t.view.webContents.isDestroyed() && t.view.webContents.id === id);
  adblock.start({
    sessions: [session.defaultSession, secret],
    on: () => cfg.ads, off: h => cfg.adsOff.includes(h),
    tab: id => {
      const t = byId(id), c = t ? t.view.webContents : require("electron").webContents.fromId(id);
      return c && { url: c.getURL(), hit: () => { cfg.adCount++; save(); if (t) { t.blocked++; push(); } } };
    }
  });
  hotkeys();
  createWindow();
});
