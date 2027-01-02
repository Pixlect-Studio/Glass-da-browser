// Shows what is on the desktop. A small helper asks Windows for the exact icons and positions;
// if that fails, the shortcuts are read from the desktop folders instead.
const { app, shell, nativeImage, screen } = require("electron");
const fs = require("fs"), path = require("path"), { spawn } = require("child_process");
const uri = (mime, b) => `data:${mime};base64,${b.toString("base64")}`;
const expand = s => (s || "").replace(/%([^%]+)%/g, (m, k) => process.env[k] || m).replace(/^"|"$/g, "");
const TYPES = /\.(lnk|url|exe|appref-ms)$/i;

// Pull the largest icon straight out of a Windows program file.
function iconFromProgram(file, index = 0) {
  const fd = fs.openSync(file, "r");
  try {
    const at = (pos, n) => { const b = Buffer.alloc(n); return b.subarray(0, fs.readSync(fd, b, 0, n, pos)); };
    const dos = at(0, 64);
    if (dos.toString("latin1", 0, 2) !== "MZ") return null;
    const pe = dos.readUInt32LE(60), h = at(pe, 24), n = h.readUInt16LE(6), os = h.readUInt16LE(20), opt = at(pe + 24, os);
    const dir = opt.readUInt32LE((opt.readUInt16LE(0) === 0x20b ? 112 : 96) + 16);
    if (!dir) return null;
    const secs = at(pe + 24 + os, n * 40);
    let base = 0, va = 0, size = 0;
    for (let i = 0; i < n; i++) { const s = secs.subarray(i * 40), v = s.readUInt32LE(12), z = s.readUInt32LE(16); if (dir >= v && dir < v + Math.max(z, s.readUInt32LE(8))) { va = v; size = z; base = s.readUInt32LE(20); } }
    if (!size || size > 80e6) return null;
    const r = at(base, size), root = dir - va;
    const list = o => { const c = r.readUInt16LE(o + 12) + r.readUInt16LE(o + 14), l = []; for (let i = 0; i < c && i < 4096; i++) { const e = o + 16 + i * 8; l.push({ id: r.readUInt32LE(e), to: r.readUInt32LE(e + 4) }); } return l; };
    const leaf = to => { for (let d = 0; to >>> 31 && d < 4; d++) to = list(root + (to & 0x7fffffff))[0].to; const o = r.readUInt32LE(root + to) - va; return r.subarray(o, o + r.readUInt32LE(root + to + 4)); };
    const type = t => { const e = list(root).find(x => x.id === t); return e ? list(root + (e.to & 0x7fffffff)) : []; };
    const groups = type(14), pick = (index < 0 ? groups.find(g => g.id === -index) : groups[index]) || groups[0];
    if (!pick) return null;
    const g = leaf(pick.to);
    let best = null;
    for (let i = 0; i < g.readUInt16LE(4); i++) { const e = g.subarray(6 + i * 14, 20 + i * 14), s = (e[0] || 256) * 100 + e.readUInt16LE(6); if (!best || s > best.s) best = { s, e }; }
    const ic = type(3).find(x => x.id === best.e.readUInt16LE(12));
    if (!ic) return null;
    const d = leaf(ic.to);
    if (d.readUInt32BE(0) === 0x89504e47) return uri("image/png", d);
    const ico = Buffer.alloc(22);
    ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4); best.e.copy(ico, 6, 0, 8); ico.writeUInt32LE(d.length, 14); ico.writeUInt32LE(22, 18);
    return uri("image/x-icon", Buffer.concat([ico, d]));
  } finally { fs.closeSync(fd); }
}
function iconFrom(file, index) {
  file = expand(file);
  if (!file || !fs.existsSync(file)) return null;
  if (/\.ico$/i.test(file)) { const b = fs.readFileSync(file); return b.length < 2e6 ? uri("image/x-icon", b) : null; }
  if (/\.png$/i.test(file)) return uri("image/png", fs.readFileSync(file));
  return /\.(exe|dll|icl|cpl|mun)$/i.test(file) ? iconFromProgram(file, index) : null;
}
async function icon(file) {
  const tries = [];
  try {
    if (/\.lnk$/i.test(file)) { const l = shell.readShortcutLink(file); tries.push([l.icon, l.iconIndex || 0], [l.target, 0]); }
    else if (/\.url$/i.test(file)) { const t = fs.readFileSync(file, "utf8"); tries.push([(/^IconFile=(.+)$/im.exec(t) || [])[1]?.trim(), +(/^IconIndex=(-?\d+)/im.exec(t) || [])[1] || 0]); }
    else tries.push([file, 0]);
  } catch {}
  for (const [f, i] of tries) try { const u = f && iconFrom(f, i); if (u) return u; } catch {}
  try { const n = await app.getFileIcon(file, { size: "large" }); if (!n.isEmpty()) return n.toDataURL(); } catch {}
  return "";
}

const helper = process.env.GLASS_ICONS || (app.isPackaged ? path.join(process.resourcesPath, "glass-desktop-icons.exe") : "");
// Turn screen positions into the same columns and rows the desktop has.
function rank(values) {
  const at = new Map(); let n = -1, start = -1e9;
  for (const v of [...new Set(values)].sort((a, b) => a - b)) { if (v - start > 24) { n++; start = v; } at.set(v, n); }
  return at;
}
function parse(out) {
  const l = []; let head = null;
  for (const line of String(out || "").split("\n")) {
    if (line[0] === "!") { note = line.slice(2).trim().replace("\t", "-"); continue; }
    if (line[0] === "#") { const [, vx, vy, size, gw, gh] = line.split("\t").map(Number); head = { vx, vy, size, gw, gh }; continue; }
    const [x, y, name, p, size, px] = line.split("\t");
    const [w, h] = (size || "").split("x").map(Number);
    if (!name || !p || px === undefined) continue;
    let icon = "";
    try { const b = Buffer.from(px, "base64"); if (w && b.length === w * h * 4) icon = nativeImage.createFromBitmap(b, { width: w, height: h }).toDataURL(); } catch {}
    l.push({ p, name, icon, x: +x, y: +y });
  }
  if (!l.length) return null;
  if (l.every(i => i.x > -90000)) {
    const cx = rank(l.map(i => i.x)), cy = rank(l.map(i => i.y));
    for (const i of l) { i.col = cx.get(i.x); i.row = cy.get(i.y); if (head) i.at = { ...head, x: i.x, y: i.y }; }
  }
  return l;
}

const cache = new Map();
let note = "", how = "waiting";
let paths = [], last = null, child = null, waiting = [], wanted = false, tell = () => {}, retry;
// Windows fills columns from the top left. Used only when the real places can't be read.
function guess(l) {
  const d = screen.getPrimaryDisplay(), rows = Math.max(1, Math.floor((d.workArea.height - 4) / 101));
  l.forEach((i, n) => { i.col = Math.floor(n / rows); i.row = n % rows; i.at = { dip: true, size: 48, gw: 76, gh: 101, vx: d.workArea.x, vy: d.workArea.y, x: 14 + i.col * 76, y: 2 + i.row * 101 }; });
}
const publish = l => {
  how = l.length && l.every(i => i.at) ? "live" : "guess";
  if (how === "guess") guess(l);
  const next = l.map(({ name, icon, col, row, at }, id) => ({ id, name, icon, col, row, at }));
  const same = last && JSON.stringify(last) === JSON.stringify(next);
  paths = l.map(i => i.p); last = next;
  waiting.splice(0).forEach(f => f(next));
  if (!same) tell();
};
// The helper stays open and reports every time the desktop changes.
function watch() {
  if (child || !wanted) return;
  if (process.platform === "linux" && !process.env.GLASS_ICONS) { clearTimeout(retry); retry = setTimeout(watch, 10000); return void fromFolders().then(publish); }
  if (!helper || !fs.existsSync(helper)) note = "helper missing";
  if (!helper || !fs.existsSync(helper)) return void fromFolders().then(publish);
  let buf = "", got = false;
  const c = child = spawn(helper, ["--watch"], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
  const slow = setTimeout(() => got || c.kill(), 12000);
  c.stdin.on("error", () => {});
  c.stdout.setEncoding("utf8").on("data", d => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n.\n")) >= 0) { const l = parse(buf.slice(0, i)); buf = buf.slice(i + 3); if (l) { got = true; publish(l); } }
    if (buf.length > 80e6) c.kill();
  });
  const over = (x, sig) => {
    if (child !== c) return;
    child = null; clearTimeout(slow);
    if (!wanted) return;
    if (!got) note = "helper " + (x?.code || x || sig || "stopped");
    if (!got) fromFolders().then(publish);
    clearTimeout(retry); retry = setTimeout(watch, got ? 4000 : 60000);
  };
  c.on("error", over); c.on("close", over);
}
function stop() { clearTimeout(retry); const c = child; child = null; c?.kill(); }
function want(on, changed) { tell = changed || tell; if (on === wanted) return; wanted = on; on ? watch() : stop(); }
const list = () => last ? Promise.resolve(last) : new Promise(r => { waiting.push(r); watch(); });
// Icons in the coordinates of one screen, or null when their places aren't known.
function placed(display) {
  if (!last?.length || !last.every(i => i.at)) return null;
  return last.map(({ id, name, icon, at }) => {
    const real = process.platform === "win32" && !at.dip, px = { x: at.vx + at.x, y: at.vy + at.y }, p = real ? screen.screenToDipPoint(px) : px;
    const k = (real ? screen.getDisplayNearestPoint(p).scaleFactor : 1) || 1, s = at.size / k, w = Math.max(at.gw / k, s + 8);
    // Windows gives the picture's left edge and the top of the cell, just above the picture.
    return { id, name, icon, s, x: Math.round(p.x - display.bounds.x - (w - s) / 2), y: Math.round(p.y - display.bounds.y), w: Math.round(w), h: Math.round(Math.max(at.gh / k, s + 40)) };
  });
}
async function fromFolders() {
  if (process.platform === "linux") return require("./linux").apps();
  const dirs = process.env.GLASS_DESKTOP ? [process.env.GLASS_DESKTOP] : process.platform === "win32" ? [app.getPath("desktop"), path.join(process.env.PUBLIC || "C:\\Users\\Public", "Desktop")] : [];
  const found = [];
  for (const d of dirs) try {
    for (const f of await fs.promises.readdir(d)) if (TYPES.test(f) && !/^(glass[- ](da-)?|liquid )browser\.lnk$/i.test(f)) found.push(path.join(d, f));
  } catch {}
  const out = [];
  for (const p of found.slice(0, 80)) {
    let stamp = 0; try { stamp = fs.statSync(p).mtimeMs; } catch { continue; }
    let c = cache.get(p);
    if (!c || c.stamp !== stamp) cache.set(p, c = { stamp, icon: await icon(p) });
    out.push({ p, name: path.basename(p).replace(TYPES, ""), icon: c.icon });
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}
// Pages only ever send a number, so nothing outside this list can be opened.
const open = async id => {
  const p = Number.isInteger(id) && paths[id];
  if (!p) return "";
  if (process.platform === "linux") return require("./linux").launch(p);
  if (!p.startsWith("::{")) return shell.openPath(p);
  // Recycle Bin, This PC and friends have no file path.
  if (/^::\{[\w-]+\}(\\::\{[\w-]+\})*$/.test(p)) spawn(path.join(process.env.SystemRoot || "C:\\Windows", "explorer.exe"), ["shell:" + p], { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
  return "";
};
module.exports = { parse, list, want, stop, placed, status: () => ({ how, note, count: last ? last.length : 0 }), open, iconFromProgram };
