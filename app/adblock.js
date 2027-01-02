// The free ad blocker. Everything is decided on this computer; no address is ever sent to a checking service.
const { app, net } = require("electron");
const fs = require("fs"), path = require("path"), { FiltersEngine, Request } = require("./adblock-engine");
const LISTS = ["https://easylist.to/easylist/easylist.txt", "https://easylist.to/easylist/easyprivacy.txt"];
const DAY = 864e5, saved = () => path.join(app.getPath("userData"), "filters.bin");
const TYPES = { subFrame: "sub_frame", stylesheet: "stylesheet", script: "script", image: "image", font: "font", object: "object", xhr: "xhr", ping: "ping", cspReport: "csp_report", media: "media", webSocket: "websocket" };
const host = u => { try { return new URL(u).hostname; } catch { return ""; } }, web = u => /^https?:/i.test(u || "");
const arriving = new Map(); // pages whose first files can be asked for before the tab knows its new address
let engine = null, h = null, when = 0;

function load() {
  for (const f of [saved(), path.join(__dirname, "filters.bin")]) try {
    engine = FiltersEngine.deserialize(new Uint8Array(fs.readFileSync(f)));
    when = f === saved() ? fs.statSync(f).mtimeMs : 0;
    return;
  } catch {} // missing, damaged or made by another version: use the one that came with the browser
}
const on = site => !!engine && h.on() && !h.off(site);
function check(d, cb) {
  try {
    const type = TYPES[d.resourceType] || "other";
    if (d.resourceType === "mainFrame" || !/^(https?|wss?):/i.test(d.url)) return cb({});
    // Background workers have no tab, so their own page address is used. Requests made by the browser itself have neither.
    const t = d.webContentsId !== undefined && h.tab(d.webContentsId);
    const page = t ? arriving.get(d.webContentsId) || t.url : web(d.referrer) ? d.referrer : "";
    if (!web(page) || !on(host(page))) return cb({});
    const hit = engine.match(Request.fromRawDetails({ url: d.url, type, sourceUrl: web(d.frame?.url) ? d.frame.url : page })).match;
    if (hit && t) t.hit();
    cb(hit ? { cancel: true } : {});
  } catch { cb({}); } // never break a page because of the blocker
}
// Hides the empty boxes that blocked ads leave behind.
async function tidy(c, run) {
  const url = c.getURL(), name = host(url);
  if (!web(url) || !on(name)) return;
  const seen = new Set(), base = name.split(".").slice(-2).join("."), put = s => s && !seen.has(s) && (seen.add(s), c.insertCSS(s, { cssOrigin: "user" }).catch(() => {}));
  const ask = o => { try { const r = engine.getCosmeticsFilters({ url, hostname: name, domain: base, getInjectionRules: false, getExtendedRules: false, ...o }); put(r.styles); } catch {} };
  ask({ getBaseRules: true, getRulesFromDOM: false });
  const look = async () => {
    if (c.isDestroyed() || c.getURL() !== url || !on(name)) return;
    try {
      const d = await run(`(()=>{const c=new Set,i=new Set,l=new Set;let n=0;for(const e of document.querySelectorAll("[id],[class],a[href]")){if(++n>20000)break;if(e.id)i.add(e.id);for(const x of e.classList||[])c.add(x);if(e.localName==="a"&&/^https?:/.test(e.href))l.add(e.href)}return{classes:[...c].slice(0,8000),ids:[...i].slice(0,8000),hrefs:[...l].slice(0,2000)}})()`);
      if (d && Array.isArray(d.classes)) ask({ ...d, getBaseRules: false, getRulesFromHostname: false });
    } catch {}
  };
  await look(); setTimeout(look, 1500); setTimeout(look, 5000);
}
// Ads change all the time, so get fresh lists every few days while the blocker is on.
async function update(force) {
  if (!h.on() || (!force && Date.now() - when < 5 * DAY)) return false;
  try {
    const text = [];
    for (const u of LISTS) {
      const r = await net.fetch(u, { credentials: "omit", signal: AbortSignal.timeout(60000) }), t = r.ok ? await r.text() : "";
      if (!/^\[Adblock/.test(t) || t.length < 3e5 || t.length > 2e7) throw 0;
      text.push(t);
    }
    const next = FiltersEngine.parse(text.join("\n"), { loadExtendedSelectors: false }), f = saved();
    await fs.promises.writeFile(f + ".tmp", next.serialize()); await fs.promises.rename(f + ".tmp", f);
    engine = next; when = Date.now();
    return true;
  } catch { return false; }
}
function start(hooks) {
  h = hooks; load();
  for (const s of h.sessions) s.webRequest.onBeforeRequest(check);
  for (const s of h.sessions) s.webRequest.onResponseStarted(d => { if (d.resourceType === "mainFrame" && d.webContentsId !== undefined) arriving.set(d.webContentsId, d.url); });
  setTimeout(update, 20000); setInterval(update, DAY / 4);
}
module.exports = { settled: id => arriving.delete(id), start, tidy, update, updated: () => when };
