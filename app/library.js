// Bookmarks, history and downloads. Saved only in the browser's own folder on this computer.
const { app, shell } = require("electron");
const fs = require("fs"), path = require("path");
const MAX = 5000, web = u => typeof u === "string" && /^https?:\/\//i.test(u) && u.length < 4000;
const text = (s, n = 200) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const file = () => path.join(app.getPath("userData"), "library.json");
let d = { bookmarks: [], history: [], downloads: [], keep: true }, tell = () => {}, timer, next = 1;
const live = new Map(); // downloads that are still running

function load() {
  try {
    const o = JSON.parse(fs.readFileSync(file(), "utf8")), list = (l, n, f) => (Array.isArray(l) ? l : []).filter(f).slice(0, n);
    d = { keep: o.keep !== false, bookmarks: list(o.bookmarks, MAX, x => web(x?.url)), history: list(o.history, MAX, x => web(x?.url)),
      downloads: list(o.downloads, 500, x => x?.name).map(x => ({ ...x, state: ["done", "failed", "cancelled"].includes(x.state) ? x.state : "failed" })) };
  } catch {}
  for (const k of ["bookmarks", "history", "downloads"]) for (const x of d[k]) x.id = next++;
}
function write() {
  clearTimeout(timer); timer = null;
  const bare = l => l.map(({ id, ...x }) => x);
  try { fs.writeFileSync(file() + ".tmp", JSON.stringify({ keep: d.keep, bookmarks: bare(d.bookmarks), history: bare(d.history), downloads: bare(d.downloads) })); fs.renameSync(file() + ".tmp", file()); } catch {}
}
const changed = k => { if (!timer) timer = setTimeout(write, 800); tell(k); };

// ---------- history ----------
function visit(url, title) {
  if (!d.keep || !web(url)) return;
  const top = d.history[0];
  if (top?.url === url) { top.time = Date.now(); if (title) top.title = text(title); }
  else { d.history.unshift({ id: next++, url, title: text(title) || url, time: Date.now() }); d.history.length = Math.min(d.history.length, MAX); }
  changed("history");
}
function named(url, title) { const x = d.history.slice(0, 30).find(x => x.url === url); if (x && title && x.title !== text(title)) { x.title = text(title); changed("history"); } }

// ---------- bookmarks ----------
const marked = url => d.bookmarks.some(b => b.url === url);
function mark(url, title) {
  if (!web(url)) return;
  if (marked(url)) d.bookmarks = d.bookmarks.filter(b => b.url !== url);
  else d.bookmarks.unshift({ id: next++, url, title: text(title) || url, time: Date.now() });
  changed("bookmarks");
}
// Reads the bookmarks file that Chrome, Edge, Firefox and Safari can all export.
function importFile(html) {
  const un = s => s.replace(/&(amp|lt|gt|quot|#39);/g, (m, k) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[k]);
  let n = 0;
  for (const m of String(html).matchAll(/<a\s[^>]*?href="([^"]+)"[^>]*>([^<]*)<\/a>/gi)) {
    const url = un(m[1]); if (!web(url) || marked(url) || d.bookmarks.length >= MAX) continue;
    d.bookmarks.push({ id: next++, url, title: text(un(m[2])) || url, time: Date.now() }); n++;
  }
  if (n) changed("bookmarks");
  return n;
}

// ---------- downloads ----------
function download(item) {
  const x = { id: next++, name: text(item.getFilename()), url: web(item.getURL()) ? item.getURL() : "", file: "", got: 0, size: item.getTotalBytes(), state: "going", time: Date.now() };
  live.set(x.id, item); d.downloads.unshift(x); d.downloads.length = Math.min(d.downloads.length, 500);
  let last = 0;
  const now = () => { x.file = item.getSavePath(); if (x.file) x.name = path.basename(x.file); x.got = item.getReceivedBytes(); x.size = item.getTotalBytes(); x.state = item.isPaused() ? "paused" : "going"; };
  item.on("updated", () => { now(); if (Date.now() - last > 300) { last = Date.now(); changed("downloads"); } });
  item.once("done", (_, s) => { now(); x.state = s === "completed" ? "done" : s === "cancelled" ? "cancelled" : "failed"; live.delete(x.id); if (!x.file) d.downloads = d.downloads.filter(y => y !== x); changed("downloads"); });
  changed("downloads");
  return x.id;
}
// What the page may ask for. It only ever sends a number from our own list, never a file path.
function act(kind, id) {
  const x = d.downloads.find(x => x.id === id), b = d.bookmarks.find(x => x.id === id);
  if (kind === "open") return x?.state === "done" ? (fs.existsSync(x.file) ? shell.openPath(x.file) : "That file was moved or deleted") : "";
  if (kind === "folder") { if (x?.file) shell.showItemInFolder(x.file); return ""; }
  if (kind === "pause") { const i = live.get(id); if (i) { i.isPaused() ? i.resume() : i.pause(); x.state = i.isPaused() ? "paused" : "going"; changed("downloads"); } return ""; }
  if (kind === "cancel") { live.get(id)?.cancel(); return ""; }
  if (kind === "forget") { if (live.has(id)) return ""; for (const k of ["bookmarks", "history", "downloads"]) { const n = d[k].length; d[k] = d[k].filter(x => x.id !== id); if (d[k].length !== n) changed(k); } return ""; }
  return b || "";
}
function rename(id, title) { const b = d.bookmarks.find(x => x.id === id); if (b && text(title)) { b.title = text(title); changed("bookmarks"); } }
function clear(k) {
  if (k === "history") d.history = []; else if (k === "downloads") d.downloads = d.downloads.filter(x => live.has(x.id)); else return;
  changed(k); write(); // gone from the disk right away too
}
// A page of results at a time, so a long history stays quick.
function list(k, q = "", n = 200) {
  if (!["bookmarks", "history", "downloads"].includes(k)) return { items: [], more: false };
  const w = text(q, 100).toLowerCase().split(" ").filter(Boolean), all = w.length ? d[k].filter(x => { const t = (x.title || x.name || "").toLowerCase() + " " + x.url.toLowerCase(); return w.every(s => t.includes(s)); }) : d[k];
  n = Math.min(MAX, Math.max(1, n | 0));
  return { items: all.slice(0, n), more: all.length > n, total: d[k].length };
}
const keep = v => { if (v !== undefined) { d.keep = !!v; changed("history"); } return d.keep; };
module.exports = { start(f) { tell = f; load(); }, write: () => timer && write(), visit, named, marked, mark, importFile, download, act, rename, clear, list, keep, running: () => live.size };
