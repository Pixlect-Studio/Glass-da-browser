// The Linux side of things: the desktop wallpaper, the apps on the desktop and how to open them.
const fs = require("fs"), path = require("path"), os = require("os"), { execFile, spawn } = require("child_process");
const { fileURLToPath } = require("url");
const home = os.homedir(), read = f => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };
const isFile = f => { try { return fs.statSync(f).isFile(); } catch { return false; } };
const run = (cmd, args) => new Promise(r => execFile(cmd, args, { timeout: 4000 }, (e, out) => r(e ? "" : String(out).trim())));
const config = process.env.XDG_CONFIG_HOME || path.join(home, ".config");
const data = [process.env.XDG_DATA_HOME || path.join(home, ".local/share"), ...(process.env.XDG_DATA_DIRS || "/usr/local/share:/usr/share").split(":").filter(Boolean), "/var/lib/flatpak/exports/share", "/var/lib/snapd/desktop"];
const toPath = s => { s = (s || "").trim().replace(/^'|'$/g, ""); try { return s.startsWith("file:") ? fileURLToPath(s) : s.startsWith("/") ? s : ""; } catch { return ""; } };

// Same numbers Windows uses: 10 fill, 6 fit, 2 stretch, 0 centre, 22 span.
const STYLES = { zoom: "10", scaled: "6", stretched: "2", centered: "0", wallpaper: "0", spanned: "22" };
const rgb = s => { const m = /#([\da-f]{2})([\da-f]{2})([\da-f]{2})(?![\da-f])/i.exec(s || ""); return m ? m.slice(1).map(x => parseInt(x, 16)).join(" ") : "28 111 196"; };
// Timed wallpapers and KDE packages point at a list or folder, so pick the picture inside.
function picture(f) {
  if (/\.xml$/i.test(f)) { const t = read(f); f = (/<(?:file|from)>\s*([^<\s][^<]*?)\s*</.exec(t) || [])[1] || (/<size[^>]*>\s*([^<]+?)\s*</.exec(t) || [])[1] || ""; }
  try {
    if (f && fs.statSync(f).isDirectory()) {
      const d = path.join(f, "contents/images"), px = n => { const m = /(\d+)x(\d+)/.exec(n); return m ? m[1] * m[2] : 0; };
      const n = fs.readdirSync(d).filter(x => /\.(png|jpe?g|webp|avif)$/i.test(x)).sort((a, b) => px(b) - px(a))[0];
      return n ? path.join(d, n) : "";
    }
  } catch { return ""; }
  return isFile(f) ? f : "";
}
async function fromSettings(schema, key) {
  const dark = schema === "org.gnome.desktop.background" && /dark/.test(await run("gsettings", ["get", "org.gnome.desktop.interface", "color-scheme"]));
  let f = dark ? toPath(await run("gsettings", ["get", schema, key + "-dark"])) : "";
  f ||= toPath(await run("gsettings", ["get", schema, key]));
  const [o, c] = await Promise.all([run("gsettings", ["get", schema, "picture-options"]), run("gsettings", ["get", schema, "primary-color"])]);
  const opt = o.replace(/'/g, "");
  return { file: opt === "none" ? "" : picture(f), style: STYLES[opt] || "10", tile: opt === "wallpaper" ? "1" : "0", color: rgb(c) };
}
async function wallpaper() {
  const de = (process.env.XDG_CURRENT_DESKTOP || process.env.DESKTOP_SESSION || "").toLowerCase();
  if (/kde|plasma/.test(de)) {
    let f = "", on = false;
    for (const l of read(path.join(config, "plasma-org.kde.plasma.desktop-appletsrc")).split("\n")) {
      if (l[0] === "[") on = /\[Wallpaper\]\[org\.kde\.image\]\[General\]/.test(l);
      else if (on && !f) { const m = /^Image=(.+)$/.exec(l); if (m) f = picture(toPath(m[1])); }
    }
    return { file: f, style: "10", tile: "0", color: rgb() };
  }
  if (/xfce/.test(de)) {
    let f = "";
    for (const l of (await run("xfconf-query", ["-c", "xfce4-desktop", "-lv"])).split("\n")) { const m = /\/last-image\s+(\/.+)$/.exec(l); if (m && !f) f = picture(m[1].trim()); }
    return { file: f, style: "10", tile: "0", color: rgb() };
  }
  if (/cinnamon/.test(de)) return fromSettings("org.cinnamon.desktop.background", "picture-uri");
  if (/mate/.test(de)) return fromSettings("org.mate.background", "picture-filename");
  return fromSettings("org.gnome.desktop.background", "picture-uri");
}

// ---------- apps on the desktop ----------
function entry(file) {
  const o = {}; let on = false;
  for (const l of read(file).split("\n")) {
    if (l[0] === "[") { if (on) break; on = l.trim() === "[Desktop Entry]"; continue; }
    const m = on && /^([\w-]+)\s*=\s*(.*)$/.exec(l);
    if (m) o[m[1]] = m[2].trim();
  }
  return o;
}
let theme;
async function icon(name) {
  if (!name) return "";
  if (name[0] === "/") return isFile(name) ? name : "";
  if (!/^[\w.+@-]+$/.test(name)) return "";
  name = name.replace(/\.(png|svg|xpm)$/i, "");
  theme ??= (await run("gsettings", ["get", "org.gnome.desktop.interface", "icon-theme"])).replace(/'/g, "");
  const roots = [path.join(home, ".icons"), ...data.map(d => path.join(d, "icons"))];
  for (const t of [...new Set([theme, "hicolor", "Adwaita", "breeze", "Papirus", "Yaru"])]) if (/^[\w.+ -]+$/.test(t || "")) for (const r of roots) {
    for (const s of ["256x256", "512x512", "128x128", "96x96", "64x64", "48x48", "scalable"]) for (const k of ["apps", "places", "devices"]) for (const e of ["png", "svg"]) {
      for (const f of [path.join(r, t, s, k, `${name}.${e}`), path.join(r, t, k, parseInt(s) ? String(parseInt(s)) : s, `${name}.${e}`)]) if (isFile(f)) return f;
    }
  }
  for (const d of data) for (const e of ["png", "svg"]) { const f = path.join(d, "pixmaps", `${name}.${e}`); if (isFile(f)) return f; }
  return "";
}
async function apps() {
  const dir = process.env.GLASS_DESKTOP || toPath(await run("xdg-user-dir", ["DESKTOP"])) || path.join(home, "Desktop"), out = [];
  if (dir === home) return out; // no desktop folder set up
  let names = []; try { names = (await fs.promises.readdir(dir)).sort(); } catch {}
  for (const n of names.filter(n => /\.desktop$/i.test(n)).slice(0, 80)) {
    const p = path.join(dir, n), e = entry(p);
    if (!e.Name || e.Hidden === "true" || e.NoDisplay === "true" || /^liquid-browser/i.test(n)) continue;
    let pic = "";
    try { const f = await icon(e.Icon), b = f && fs.readFileSync(f); if (b && b.length < 3e6 && /\.(png|svg)$/i.test(f)) pic = `data:image/${/svg$/i.test(f) ? "svg+xml" : "png"};base64,${b.toString("base64")}`; } catch {}
    out.push({ p, name: e.Name, icon: pic });
  }
  return out;
}
// The desktop's own launcher starts it, the same as a double click would.
const launch = p => new Promise(r => {
  const c = spawn("gio", ["launch", p], { detached: true, stdio: "ignore" });
  c.on("error", () => r("gio is missing")); c.on("exit", n => r(n ? "didn't start" : "")); setTimeout(() => r(""), 3000); c.unref();
});
module.exports = { wallpaper, apps, launch, picture, entry, icon };
