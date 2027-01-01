// Picks an icon for each site, best first: the site's own app icon, a built-in logo (Simple Icons, CC0), then its small favicon.
const { app, net, nativeImage } = require("electron");
const fs = require("fs"), path = require("path");
const dir = app.getPath("userData"), file = path.join(dir, "site-icons.json");
fs.rm(path.join(dir, "logos.json"), { force: true }, () => {});
let have = {}; try { have = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
const brands = require("./brands.json");
const svg = (inner, box) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}" width="160" height="160">${inner}</svg>`).toString("base64")}`;
function builtIn(url) {
  let h; try { h = new URL(url).hostname.replace(/^www\./, ""); } catch { return null; }
  for (; h.includes("."); h = h.slice(h.indexOf(".") + 1)) {
    const i = brands.icons[brands.sites[h]];
    if (!i) continue;
    const [r, g, b] = [0, 2, 4].map(n => parseInt(i[0].slice(n, n + 2), 16)), ink = 0.299 * r + 0.587 * g + 0.114 * b > 175 ? "#111" : "#fff";
    return { d: svg(`<rect width="40" height="40" fill="#${i[0]}"/><path transform="translate(8 8)" fill="${ink}" d="${i[1]}"/>`, 40), full: true, glyph: svg(`<path d="${i[1]}"/>`, 24) };
  }
  return null;
}
const tried = new Map(), SMALLEST = 96;
const EXTRA = { "google.com": ["https://www.google.com/images/branding/googleg/1x/googleg_standard_color_128dp.png"], "wikipedia.org": ["https://www.wikipedia.org/static/apple-touch/wikipedia.png"], "github.com": ["https://github.com/fluidicon.png"] };
const get = async (u, max) => {
  const r = /^data:/i.test(u) ? await fetch(u) : await net.fetch(u, { credentials: "omit", signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw 0;
  const b = Buffer.from(await r.arrayBuffer());
  if (!b.length || b.length > max) throw 0;
  return { b, url: r.url || u };
};
// Returns the picture ready to show, and whether it fills its square. Empty if it is too small to look good.
function check(b, small) {
  const head = b.toString("utf8", 0, 1500);
  if (/<svg[\s>]/i.test(head) && !/<html/i.test(head)) return { d: `data:image/svg+xml;base64,${b.toString("base64")}`, full: false };
  const big = b.length > 30 && b.toString("latin1", 8, 12) === "WEBP";
  if (big) return { d: `data:image/webp;base64,${b.toString("base64")}`, full: false };
  if (b.length > 30 && b.readUInt32BE(0) === 0x00000100) return small ? { d: `data:image/x-icon;base64,${b.toString("base64")}`, full: false, small } : null;
  let im = nativeImage.createFromBuffer(b); if (im.isEmpty()) return null;
  let { width: w, height: h } = im.getSize();
  if (Math.min(w, h) < SMALLEST) return small && Math.min(w, h) >= 16 ? { d: im.toDataURL(), full: false, small } : null;
  if (Math.max(w, h) > 256) { im = im.resize(w > h ? { width: 256, quality: "best" } : { height: 256, quality: "best" }); ({ width: w, height: h } = im.getSize()); }
  const px = im.toBitmap(), m = Math.round(w * 0.04), solid = (x, y) => px[(y * w + x) * 4 + 3] > 240;
  // Solid edges (corners may be rounded) means it was made to fill the tile.
  const full = Math.abs(w - h) < 4 && solid(w >> 1, m) && solid(w >> 1, h - 1 - m) && solid(m, h >> 1) && solid(w - 1 - m, h >> 1) && solid(w >> 2, m) && solid(m, h >> 2);
  return { d: im.toDataURL(), full };
}
async function find(url) {
  const c = [], add = (size, href, base) => { try { const u = new URL(href, base).href; if (/^(https?|data):/.test(u)) c.push([size, u]); } catch {} };
  try {
    const { b, url: base } = await get(url, 8e6), html = b.toString("utf8");
    let manifest = "";
    for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
      const at = n => { const m = new RegExp(`\\b${n}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag); return m ? m[2] ?? m[3] ?? m[4] : ""; };
      const rel = at("rel").toLowerCase(), href = at("href").replace(/&amp;/g, "&");
      if (!href) continue;
      if (rel === "manifest") { manifest = href; continue; }
      if (!/icon/.test(rel) || /mask/.test(rel)) continue;
      const size = Math.max(0, ...(at("sizes").match(/\d+/g) || []).map(Number)) || (/apple/.test(rel) ? 180 : /\.svg|image\/svg/i.test(href) ? 150 : 1);
      add(/apple/.test(rel) ? 1000 + size : Math.min(size, 512), href, base);
    }
    if (manifest) try {
      const mu = new URL(manifest, base).href, j = JSON.parse((await get(mu, 1e6)).b.toString("utf8"));
      for (const i of j.icons || []) if (i.src && !/monochrome/.test(i.purpose || "")) { const s = Math.max(0, ...(String(i.sizes || "").match(/\d+/g) || []).map(Number)); add((/maskable/.test(i.purpose || "") ? 900 : 600) + Math.min(s, 256) / 10, i.src, mu); }
    } catch {}
  } catch {}
  c.sort((a, b) => b[0] - a[0]);
  const u = new URL(url), extra = EXTRA[u.hostname.replace(/^www\./, "")] || [];
  for (const x of [...extra, ...c.slice(0, 7).map(x => x[1]), u.origin + "/apple-touch-icon.png", u.origin + "/apple-touch-icon-precomposed.png"])
    try { const r = check((await get(x, 3e6)).b); if (r && r.d.length < 8e5) return r; } catch {}
  // Nothing big: fall back to the small one, shown small so it stays sharp.
  for (const x of [...c.map(x => x[1]).reverse().slice(0, 5), u.origin + "/favicon.ico"])
    try { const r = check((await get(x, 1e6)).b, true); if (r) return r; } catch {}
  return null;
}
const fails = new Map();
const key = u => { try { const x = new URL(u); return x.origin + x.pathname; } catch { return ""; } };
const logo = u => { const h = have[key(u)], b = h && !h.small ? null : builtIn(u); return b || h || null; };
async function load(list, done) {
  const want = new Set(list.map(key));
  await Promise.all([...want].filter(k => /^https?:/.test(k) && !have[k] && Date.now() - (tried.get(k) || 0) > 6e4).map(async k => {
    tried.set(k, Date.now());
    const d = await find(k);
    if (!d) { // no connection yet, or the site said no: try again a few times
      const n = (fails.get(k) || 0) + 1; fails.set(k, n);
      if (n < 5) setTimeout(() => { tried.delete(k); load([k], done); }, n * 15000).unref?.();
      return;
    }
    have[k] = d;
    try { fs.writeFileSync(file, JSON.stringify(have)); } catch {}
    done();
  }));
}
const glyph = u => builtIn(u)?.glyph || "";
module.exports = { logo, glyph, load };
