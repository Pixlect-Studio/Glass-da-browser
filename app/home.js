const $ = s => document.getElementById(s), api = window.home;
let look = Style.DEFAULTS, changes = 0;
const tick = () => { const d = new Date(); $("t").textContent = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hourCycle: look.h24 ? "h23" : "h12" }).replace(/\s?[AP]\.?M\.?/i, ""); $("day").textContent = d.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }); };
tick(); setInterval(tick, 1000);
// Turns any site's icon into a one-colour glass shape: its background goes clear, the symbol stays.
const shapes = new Map();
function glassShape(src, full) {
  if (!shapes.has(src)) shapes.set(src, (async () => {
    try {
      const im = new Image(); im.src = src; await im.decode();
      const n = 128, c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true }); c.width = c.height = n;
      const k = Math.min(n / im.naturalWidth, n / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
      g.drawImage(im, (n - w) / 2, (n - h) / 2, w, h);
      const d = g.getImageData(0, 0, n, n), p = d.data, tally = new Map();
      // The background is the colour along the edges, or the most common one when the edges are clear.
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4; if (p[i + 3] < 200 || (full && x > 9 && x < n - 10 && y > 9 && y < n - 10)) continue;
        const q = (p[i] >> 4) << 8 | (p[i + 1] >> 4) << 4 | p[i + 2] >> 4, t = tally.get(q) || [0, 0, 0, 0]; t[0]++; t[1] += p[i]; t[2] += p[i + 1]; t[3] += p[i + 2]; tally.set(q, t);
      }
      const top = [...tally.values()].sort((a, b) => b[0] - a[0])[0]; if (!top) return "";
      const bg = [1, 2, 3].map(i => top[i] / top[0]), far = i => Math.hypot(p[i] - bg[0], p[i + 1] - bg[1], p[i + 2] - bg[2]);
      let most = 0; for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 200) most = Math.max(most, far(i));
      const plain = most < 60, base = full ? 0 : plain ? 1 : 0.42; if (full && plain) return "";
      let x0 = n, y0 = n, x1 = 0, y1 = 0, ink = 0;
      for (let i = 0; i < p.length; i += 4) {
        const m = plain ? 0 : Math.min(1, Math.max(0, far(i) / most - 0.12) * 1.7), a = p[i + 3] / 255 * (base + (1 - base) * m);
        p[i] = p[i + 1] = p[i + 2] = 0; p[i + 3] = a * 255;
        if (a > 0.15) { const x = i / 4 % n, y = i / 4 / n | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); ink++; }
      }
      if (ink < n * n * 0.01) return "";
      g.putImageData(d, 0, 0);
      const o = document.createElement("canvas"); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext("2d").drawImage(c, -x0, -y0);
      return o.toDataURL();
    } catch { return ""; }
  })());
  return shapes.get(src);
}
let last = "";
function draw(s) {
  if (!changes) dress(s.style);
  const h = document.documentElement;
  h.classList.toggle("glassy", s.glass); tiles(); h.classList.toggle("apps", s.glass && s.apps);
  $("ads").checked = s.ads; $("apps").checked = s.apps; if (!(s.glass && s.apps)) { $("desk").hidden = $("live").hidden = true; h.classList.remove("live"); last = ""; }
  $("livesw").checked = s.live; $("lv").hidden = $("note").hidden = !s.apps;
  if (s.glass && s.apps) apps();
  $("auto").checked = s.auto; $("moves").checked = !s.fixed; $("mv").hidden = s.auto || !s.picture; document.querySelectorAll("#theme input").forEach(i => i.checked = i.value === s.theme); $("pick").textContent = s.picture ? "Change picture" : "Choose picture";
  $("glass").checked = s.glass; if (document.activeElement !== $("clarity")) $("clarity").value = s.clarity;
  $("engine").replaceChildren(...s.engines.map(([k, n]) => new Option(n, k, false, k === s.engine)));
  $("q").placeholder = `Search ${s.engines.find(e => e[0] === s.engine)[1]} or type a website`;
  $("favs").replaceChildren(...s.favorites.map(f => {
    const d = document.createElement("div"), a = document.createElement("a"), b = Glass.add(document.createElement("b")), t = document.createElement("span"), x = document.createElement("button");
    d.className = "f"; b.className = "g"; a.href = f.url; a.title = f.url;
    const em = document.createElement("em"); em.textContent = [...f.title.trim()][0]?.toUpperCase() || "•"; b.append(em);
    if (f.icon) { const i = new Image(); i.src = f.icon; i.alt = ""; i.draggable = false; b.classList.add("pic"); b.classList.toggle("full", f.full); b.classList.toggle("small", f.small); b.append(i); }
    const put = g => { if (!g || b.querySelector(".gl")) return; const i = document.createElement("i"); i.className = "gl"; i.style.setProperty("--m", `url("${g}")`); b.classList.add("hasgl", "pic"); b.append(i); };
    f.glyph ? put(f.glyph) : f.icon && glassShape(f.icon, f.full).then(put);
    t.dataset.sample = ""; t.textContent = f.title; a.append(b, t);
    x.textContent = "×"; x.title = x.ariaLabel = `Remove ${f.title}`; x.onclick = () => api.set("unfav", f.url);
    const e = document.createElement("button"); e.className = "ed"; e.textContent = "✎"; e.title = e.ariaLabel = `Edit ${f.title}`; e.onclick = () => editSite(f);
    a.oncontextmenu = v => { v.preventDefault(); editSite(f); };
    d.append(a, e, x); return d;
  }), addTile());
  Glass.retone();
}
document.querySelectorAll(".g").forEach(Glass.add);
const place = p => { Glass.move(p); $("live").firstChild.style.transform = `translate(${-p.sx}px,${-p.sy}px)`; };
const wall = async () => { const w = await api.wall(); if (w && w.bytes) await Glass.wall($("wall"), new Blob([w.bytes], { type: "image/jpeg" }), w.w, w.h); if (w) place(w); };
wall(); api.onWall(wall); api.onPos(place); api.onApps(() => $("apps").checked && apps());
async function apps() {
  const got = await api.apps();
  if (!got || !document.documentElement.classList.contains("apps")) return;
  const l = got.apps, key = JSON.stringify(got);
  document.documentElement.classList.toggle("live", got.live);
  $("desk").hidden = got.live; $("live").hidden = !got.live;
  if (key === last) return;
  last = key;
  $("note").textContent = got.status;
  if (got.live) return $("live").firstChild.replaceChildren(...l.map(a => { const b = deskIcon(a, "button"); b.title = a.name; b.onclick = () => api.set("app", a.id); return b; }));
  // Same columns and rows as the real desktop.
  const placed = l.length && l.every(a => a.col >= 0 && a.row >= 0);
  $("desk").style.setProperty("--rows", placed ? Math.max(...l.map(a => a.row)) + 1 : Math.max(4, Math.floor(innerHeight / 101)));
  document.documentElement.style.setProperty("--cols", placed ? Math.max(...l.map(a => a.col)) + 1 : 2);
  $("desk").replaceChildren(...l.map(a => {
    const b = document.createElement("button"), t = document.createElement("span");
    let i;
    if (a.icon) { i = new Image(); i.src = a.icon; i.alt = ""; i.draggable = false; } else { i = document.createElement("i"); i.textContent = [...a.name][0] || "?"; }
    t.textContent = b.title = a.name; b.append(i, t); if (placed) b.style.gridArea = `${a.row + 1} / ${a.col + 1}`; b.onclick = () => api.set("app", a.id);
    return b;
  }));
}
takePictures(d => $("site").open ? sitePicture(d) : api.set("image", d));
$("pick").onclick = () => api.set("picture", true); $("auto").onchange = e => api.set("auto", e.target.checked);
$("ads").onchange = e => api.set("ads", e.target.checked);
document.querySelectorAll("[data-lib]").forEach(b => b.onclick = () => api.set("library", b.dataset.lib));
$("moves").onchange = e => api.set("fixed", !e.target.checked);
document.querySelectorAll("#theme input").forEach(i => i.onchange = () => api.set("theme", i.value));
$("livesw").onchange = e => api.set("live", e.target.checked);
$("apps").onchange = e => api.set("apps", e.target.checked);
api.get().then(draw); api.on(draw);
document.querySelector("form").onsubmit = e => { e.preventDefault(); if ($("q").value.trim()) api.set("go", $("q").value); };
$("glass").onchange = e => api.set("glass", e.target.checked);
$("clarity").oninput = e => api.set("clarity", +e.target.value);
$("engine").onchange = e => api.set("engine", e.target.value);

// ---------- customize ----------
let wait = {}, timer;
// Coloured icons in the plain look; glass, colour or empty in glass mode.
const tiles = () => { const c = document.documentElement.classList, g = c.contains("glassy"); c.toggle("co", !g || look.tile === "color"); c.toggle("t-color", look.tile === "color"); c.toggle("blank", g && look.tile === "blank"); };
function dress(v) {
  look = v; Style.apply(v); tick();
  const c = document.documentElement.classList;
  for (const k of ["clock", "date", "search", "favs", "names"]) c.toggle("no-" + k, !v[k]);
  tiles();
  for (const k of ["top", "center", "bottom"]) c.toggle("p-" + k, v.place === k);
  document.querySelectorAll("#panel [data-k]").forEach(i => { if (i.type === "radio") i.checked = i.value === v[i.dataset.k]; else if (i.type === "checkbox") i.checked = v[i.dataset.k]; else if (i !== document.activeElement) i.value = v[i.dataset.k]; });
  document.querySelectorAll(".fonts").forEach(g => [...g.children].forEach(b => b.setAttribute("aria-pressed", b.value === v[g.dataset.f])));
  document.querySelectorAll("[data-pc]").forEach(b => { const f = v[b.dataset.pc]; b.textContent = f.startsWith("pc:") ? `From your PC: ${f.slice(3)}` : "Use a font from your PC"; b.style.fontFamily = f.startsWith("pc:") ? Style.family(f) : ""; });
  document.querySelectorAll(".sws").forEach(g => { const now = v[g.dataset.c].toLowerCase(); let hit = false; for (const b of g.querySelectorAll("button")) { const on = b.value === now; hit ||= on; b.setAttribute("aria-pressed", on); } const p = g.querySelector("input"); p.setAttribute("aria-pressed", !hit); if (now) p.value = now; });
}
// Show the change right away, then save it.
function change(o) {
  dress(Style.clean(o, look)); Object.assign(wait, o); changes++;
  clearTimeout(timer); timer = setTimeout(() => { api.set("style", wait); wait = {}; setTimeout(() => changes = 0, 150); }, 120);
}
document.querySelectorAll("#panel [data-k]").forEach(i => i.oninput = () => (i.type !== "radio" || i.checked) && change({ [i.dataset.k]: i.type === "checkbox" ? i.checked : i.type === "range" ? +i.value : i.value }));
document.querySelectorAll(".fonts").forEach(g => g.append(...Object.entries(Style.FONTS).map(([id, name]) => { const b = document.createElement("button"), t = document.createElement("b"); b.type = "button"; b.value = id; t.textContent = g.dataset.text || "Aa"; t.style.fontFamily = Style.family(id); b.append(t, name); b.onclick = () => change({ [g.dataset.f]: id }); return b; })));
const SW = ["#0a6cff", "#00a3a3", "#1f9d4d", "#e0a100", "#f06a00", "#e0344b", "#e0409a", "#8a4be0", "#1d1d1f", "#ffffff"];
document.querySelectorAll(".sws").forEach(g => {
  const k = g.dataset.c, make = (v, name) => { const b = document.createElement("button"); b.type = "button"; b.value = v; b.title = name || v; if (v) b.style.background = v; else { b.className = "none"; b.textContent = name; } b.onclick = () => change({ [k]: v }); return b; };
  const p = document.createElement("input"); p.type = "color"; p.title = p.ariaLabel = "Any color"; p.oninput = () => change({ [k]: p.value });
  g.append(...(g.dataset.none ? [make("", g.dataset.none)] : []), ...SW.map(v => make(v)), p);
});
const show = on => { $("panel").hidden = !on; document.documentElement.classList.toggle("panel", on); $("open").textContent = on ? "Done" : "Customize"; };
$("open").onclick = () => show($("panel").hidden); $("done").onclick = () => { show(false); $("open").focus(); }; api.onCustomize(() => show(true));
addEventListener("keydown", e => { if (e.key === "Escape" && !$("pc").open && !$("panel").hidden) show(false); });
$("reset").onclick = () => { clearTimeout(timer); wait = {}; changes = 0; api.set("style", "reset"); };
// Every font installed on this computer
let mine = null, target = "font";
const fontList = () => { const f = $("pcq").value.toLowerCase(); $("pcl").replaceChildren(...mine.filter(n => n.toLowerCase().includes(f)).map(n => { const b = document.createElement("button"); b.type = "button"; b.textContent = n; b.style.fontFamily = `"${n}"`; b.onclick = () => { change({ [target]: "pc:" + n }); $("pc").close(); }; return b; })); if (!$("pcl").children.length) $("pcl").textContent = "No fonts found"; };
document.querySelectorAll("[data-pc]").forEach(b => b.onclick = async () => {
  target = b.dataset.pc;
  try { mine ||= [...new Set((await queryLocalFonts()).map(f => f.family))].filter(n => Style.clean({ font: "pc:" + n }).font === "pc:" + n).sort((a, b) => a.localeCompare(b)); } catch { mine = null; }
  $("pcq").value = ""; $("pc").showModal(); mine ? fontList() : $("pcl").textContent = "Couldn't read your fonts";
});
$("pcq").oninput = () => mine && fontList(); $("pcx").onclick = () => $("pc").close();

// ---------- your own sites ----------
let editing = null, newPic; // newPic: undefined = leave as it is, null = the site's own icon, otherwise your picture
function addTile() {
  const d = document.createElement("div"), b = document.createElement("button"), p = Glass.add(document.createElement("b")), t = document.createElement("span");
  d.className = "f"; b.type = "button"; b.className = "add"; b.title = "Add a site"; b.ariaLabel = "Add a site"; p.className = "g"; p.textContent = "+"; t.textContent = "Add site"; t.dataset.sample = "";
  b.append(p, t); b.onclick = () => editSite(null); d.append(b); return d;
}
function sitePreview() {
  const own = newPic || (newPic === undefined && editing?.icon ? { d: editing.icon, full: editing.full } : null), s = $("sp").firstChild;
  $("sp").classList.toggle("full", !!own?.full);
  if (own) { const i = new Image(); i.src = own.d; i.alt = ""; s.replaceChildren(i); }
  else s.textContent = [...($("sn").value.trim() || $("su").value.trim().replace(/^https?:\/\/(www\.)?/i, ""))][0]?.toUpperCase() || "+";
  $("sa").hidden = !(newPic || (newPic === undefined && editing?.own));
}
function editSite(f) {
  editing = f; newPic = undefined;
  $("sh").textContent = f ? "Edit site" : "Add a site"; $("su").value = f ? f.url : ""; $("sn").value = f ? f.title : ""; $("se").textContent = ""; $("sd").hidden = !f;
  sitePreview(); $("site").showModal(); $("su").focus();
}
async function sitePicture(src) {
  try {
    const blob = src instanceof Blob ? src : typeof src === "string" ? await (await fetch(src)).blob() : new Blob([src]);
    const im = await createImageBitmap(blob), c = document.createElement("canvas"), g = c.getContext("2d"), n = c.width = c.height = 192;
    const k = Math.max(n / im.width, n / im.height), fit = Math.min(n / im.width, n / im.height);
    g.imageSmoothingQuality = "high"; g.drawImage(im, (n - im.width * k) / 2, (n - im.height * k) / 2, im.width * k, im.height * k);
    const px = g.getImageData(0, 0, n, n).data, solid = (x, y) => px[(y * n + x) * 4 + 3] > 240, full = [[96, 6], [96, 185], [6, 96], [185, 96]].every(p => solid(...p));
    if (!full) { g.clearRect(0, 0, n, n); g.drawImage(im, (n - im.width * fit) / 2, (n - im.height * fit) / 2, im.width * fit, im.height * fit); }
    newPic = { d: c.toDataURL("image/png"), full }; $("se").textContent = ""; sitePreview();
  } catch { $("se").textContent = "That picture couldn't be opened. Save it first, then choose the file."; }
}
$("sp").onclick = $("sc").onclick = () => $("sf").click();
$("sf").onchange = e => { if (e.target.files[0]) sitePicture(e.target.files[0]); e.target.value = ""; };
$("sa").onclick = () => { newPic = null; if (editing?.own) editing = { ...editing, icon: "", own: false }; sitePreview(); };
$("su").oninput = $("sn").oninput = () => { $("se").textContent = ""; sitePreview(); };
$("sx").onclick = () => $("site").close();
$("sd").onclick = () => { api.set("unfav", editing.url); $("site").close(); };
$("site").querySelector("form").onsubmit = async e => {
  e.preventDefault();
  const err = await api.site({ was: editing?.url, url: $("su").value, title: $("sn").value, pic: newPic === undefined ? undefined : newPic ? newPic.d : "", full: newPic?.full });
  if (err) $("se").textContent = err; else $("site").close();
};
