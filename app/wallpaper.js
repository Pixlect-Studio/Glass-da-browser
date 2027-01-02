// Finds the desktop wallpaper, and spots when it changes.
const { app, screen } = require("electron");
const fs = require("fs"), path = require("path"), { execFile } = require("child_process");
const themes = process.platform === "win32" ? path.join(app.getPath("appData"), "Microsoft", "Windows", "Themes") : "";
const reg = key => new Promise(done => execFile(path.join(process.env.SystemRoot || "C:\\Windows", "System32", "reg.exe"), ["query", key], { windowsHide: true, timeout: 5000 }, (e, out) => {
  const o = {};
  for (const l of String(out || "").split(/\r?\n/)) { const m = /^\s{4}(.+?)\s{4}REG_\w+\s{4}(.*)$/.exec(l); if (m) o[m[1].toLowerCase()] = m[2].trim(); }
  done(o);
}));
const time = f => { try { const s = fs.statSync(f); return s.isFile() && s.size ? s.mtimeMs + ":" + s.size : 0; } catch { return 0; } };

class Wallpaper {
  constructor(h) { this.h = h; this.image = { bytes: null, w: 1920, h: 1080 }; this.key = ""; this.display = null; this.active = false; }
  on(v) { if (v !== this.active) { this.active = v; if (v) this.check(true); } }
  async find() {
    const own = this.h.own();
    if (own && time(own)) return { file: own, style: "10", tile: "0", color: "20 24 32", own: true };
    if (process.env.GLASS_WALLPAPER) return { file: process.env.GLASS_WALLPAPER, style: "10", tile: "0", color: "0 0 0" };
    if (process.platform === "linux") return require("./linux").wallpaper();
    if (process.platform !== "win32") return { file: "", color: "28 111 196" };
    const [d, c] = await Promise.all([reg("HKCU\\Control Panel\\Desktop"), reg("HKCU\\Control Panel\\Colors")]);
    const color = /^\d+ \d+ \d+$/.test(c.background || "") ? c.background : "28 111 196";
    const original = d.wallpaper || "", copy = path.join(themes, "TranscodedWallpaper");
    // An empty path means a plain colour. Otherwise prefer the copy Windows is really showing.
    const file = !original ? "" : time(copy) ? copy : time(original) ? original : "";
    return { file, style: d.wallpaperstyle || "10", tile: d.tilewallpaper || "0", color };
  }
  async check(force) {
    if (!this.active) return;
    if (this.busy || !this.display) { this.again ||= force; return; }
    this.busy = true;
    try {
      const w = await this.find(), d = this.display;
      const key = [w.file, w.file && time(w.file), w.style, w.tile, w.color, d.id, d.bounds.width, d.bounds.height, d.scaleFactor].join("|");
      if (key !== this.key || force) {
        const bytes = w.file ? await fs.promises.readFile(w.file) : null;
        this.key = key;
        const all = screen.getAllDisplays().map(x => x.bounds), l = Math.min(...all.map(b => b.x)), t = Math.min(...all.map(b => b.y));
        const span = { x: d.bounds.x - l, y: d.bounds.y - t, w: Math.max(...all.map(b => b.x + b.width)) - l, h: Math.max(...all.map(b => b.y + b.height)) - t };
        this.h.toUi({ bytes, own: !!w.own, style: w.style, tile: w.tile === "1", color: `rgb(${w.color})`, w: d.bounds.width, h: d.bounds.height, scale: d.scaleFactor, span });
      }
    } catch {}
    this.busy = false;
    if (this.again) { this.again = false; this.check(true); }
  }
  use(d) {
    const o = this.display;
    this.display = d;
    if (!o || o.id !== d.id || o.bounds.width !== d.bounds.width || o.bounds.height !== d.bounds.height || o.scaleFactor !== d.scaleFactor) this.check(!!o);
  }
  composed(d) { if (d && d.bytes) { this.image = { bytes: d.bytes, w: d.w, h: d.h, own: !!d.own }; this.h.ready(); } }
  start() {
    let t;
    try { if (themes) fs.watch(themes, () => { clearTimeout(t); t = setTimeout(() => this.check(), 600); }).on("error", () => {}); } catch {}
    setInterval(() => this.check(), 15000).unref();
  }
}
module.exports = { Wallpaper };
