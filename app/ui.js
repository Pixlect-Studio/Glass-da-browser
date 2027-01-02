const $ = s => document.querySelector(s), { cmd, on } = window.glass;
const q = new URLSearchParams(location.search);
document.documentElement.classList.toggle("mac", q.get("os") === "darwin");
const url = $("#url"), els = new Map();
let state = {}, typed = false, wasGlass = null, lastLook = "", ctl = "";
const dark = matchMedia("(prefers-color-scheme: dark)");
const controls = () => { const t = state.glass ? Glass.toneAt(innerWidth - 140, 0, 140, 50) : dark.matches ? "dark" : "light"; if (t !== ctl) cmd("controls", ctl = t); };
dark.onchange = controls;
// Just the site name when idle, the whole address when you click it.
const show = () => { let v = state.url || ""; if (document.activeElement !== url) try { const u = new URL(v); if (/^https?:/.test(v)) v = u.host.replace(/^www\./, ""); } catch {} url.value = v; url.title = state.url || ""; };
const X = '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" stroke-width="2.600"/></svg>';

function tabEl(id) {
  const e = document.createElement("div");
  e.className = "tab"; e.setAttribute("role", "tab"); e.tabIndex = 0;
  e.innerHTML = `<i class="ico"></i><span></span><button class="b x" title="Close tab (Ctrl+W)">${X}</button>`;
  e.onmousedown = v => { if (v.button === 0 && !v.target.closest("button")) cmd("select", id); if (v.button === 1) v.preventDefault(); };
  e.onauxclick = v => v.button === 1 && cmd("close", id);
  e.onkeydown = v => { if (v.target === e && (v.key === "Enter" || v.key === " ")) cmd("select", id); };
  e.querySelector("button").onclick = () => cmd("close", id);
  els.set(id, e);
  return e;
}
on("state", s => {
  const switched = s.active !== state.active, moved = s.url !== state.url;
  state = s;
  if (document.documentElement.classList.toggle("glassy", s.glass) !== wasGlass) { wasGlass = s.glass; controls(); Glass.retone(); }
  const look = JSON.stringify(s.style); if (look !== lastLook) { lastLook = look; Style.apply(s.style); }
  document.body.classList.toggle("many", s.tabs.length > 1);
  document.body.classList.toggle("under", s.under);
  document.body.classList.toggle("busy", s.loading);
  const box = $("#tabs"), live = new Set(s.tabs.map(t => t.id));
  for (const [id, e] of els) if (!live.has(id)) { e.remove(); els.delete(id); }
  s.tabs.forEach((t, i) => {
    const e = els.get(t.id) || tabEl(t.id);
    if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null);
    e.classList.toggle("on", t.id === s.active);
    e.setAttribute("aria-selected", t.id === s.active);
    e.title = t.title;
    e.classList.toggle("priv", !!t.hidden); e.querySelector("span").textContent = (t.muted ? "🔇 " : t.audible ? "🔊 " : "") + t.title;
    const want = t.loading ? "spin" : t.icon || "dot";
    if (e.dataset.ico !== want) {
      e.dataset.ico = want;
      let n;
      if (t.icon && !t.loading) { n = new Image(); n.src = t.icon; n.alt = ""; n.className = "ico"; n.onerror = () => { const d = document.createElement("i"); d.className = "ico dot"; n.replaceWith(d); }; }
      else { n = document.createElement("i"); n.className = "ico " + want; }
      e.firstChild.replaceWith(n);
    }
  });
  if (switched || (moved && document.activeElement !== url) || (moved && !typed)) { typed = false; show(); }
  document.body.classList.toggle("priv", !!s.hidden); url.placeholder = s.hidden ? "Private tab: nothing here is saved" : `Search ${s.engine} or type a website`;
  $("#back").disabled = !s.back; $("#forward").disabled = !s.forward;
  $("#reload").hidden = s.loading; $("#stop").hidden = !s.loading;
  $("#fav").hidden = !s.web; $("#fav").classList.toggle("on", s.fav); $("#fav").title = $("#fav").ariaLabel = s.fav ? "Remove bookmark (Ctrl+D)" : "Bookmark this page (Ctrl+D)";
  const a = $("#ads"); a.hidden = !s.web; a.classList.toggle("off", !s.ads); $("#adx").setAttribute("d", s.ads ? "m9 12 2.200 2.200L15.200 10" : "M5 4.500 19 20"); a.lastChild.textContent = s.ads && s.blocked ? (s.blocked > 99 ? "99+" : s.blocked) : ""; a.title = a.ariaLabel = s.ads ? `${s.blocked} ads and trackers blocked` : "Ads are allowed here";
  const g = s.glass;
  $("#glass").classList.toggle("on", g); $("#glass").setAttribute("aria-pressed", g);
  $("#glass").title = s.glass && s.siteOff ? "Glass mode is on, but off for this site (change it in the menu)" : `Glass mode is ${s.glass ? "on" : "off"} (Alt+Shift+G)`;
  $("#zoom").hidden = s.zoom === 100; $("#zoom").textContent = s.zoom + "%";
});
url.oninput = () => typed = true;
url.onfocus = () => { if (!typed) show(); setTimeout(() => url.select()); };
url.onblur = () => { typed = false; show(); };
url.onkeydown = e => { if (e.key === "Escape") { url.blur(); cmd("page"); } };
$("#addr").onsubmit = e => { e.preventDefault(); if (url.value.trim()) { const v = url.value; url.blur(); cmd("go", v); } };
for (const id of ["new", "back", "forward", "home", "fav", "ads", "reload", "stop", "glass", "menu"]) $("#" + id).onclick = () => cmd(id);
on("focus-url", () => { url.focus(); url.select(); });

const find = $("#find"), fi = find.querySelector("input"), fc = find.querySelector("small");
const run = (first, back) => { if (!fi.value) fc.textContent = ""; cmd("find", { text: fi.value, first, back }); };
const shut = () => { if (!find.classList.contains("on")) return; find.classList.remove("on"); cmd("find", null); };
on("find-open", () => { find.classList.add("on"); fi.focus(); fi.select(); });
on("find-close", () => { find.classList.remove("on"); fc.textContent = ""; });
on("found", r => fc.textContent = r.of ? `${r.n}/${r.of}` : "0/0");
fi.oninput = () => run(true); fi.onkeydown = e => { if (e.key === "Enter") run(false, e.shiftKey); if (e.key === "Escape") { shut(); cmd("page"); } };
$("#next").onclick = () => run(false); $("#prev").onclick = () => run(false, true); $("#fx").onclick = () => { shut(); cmd("page"); };

let tt;
on("toast", t => {
  const b = $("#toast"), k = $("#act");
  clearTimeout(tt); b.classList.toggle("on", !!t);
  if (!t) return;
  b.querySelector("span").textContent = t.text; k.hidden = !t.show && !t.update; $("#later").hidden = !t.update;
  k.textContent = t.update ? "Update now" : "Show";
  k.onclick = () => { t.update ? cmd("update") : cmd("show", t.id); b.classList.remove("on"); };
  $("#later").onclick = () => b.classList.remove("on");
  if (!t.stay) tt = setTimeout(() => b.classList.remove("on"), 7000);
});
// ---------- wallpaper ----------
document.querySelectorAll(".g").forEach(Glass.add);
Glass.tones(controls);
// The apps behind the window, on their own layer so they line up with the real desktop over any background.
on("pos", p => { Glass.move(p); $("#apps").style.transform = `translate(${-p.sx}px,${-p.sy}px)`; });
on("icons", l => $("#apps").replaceChildren(...l.map(i => deskIcon(i, "div"))));
let job = 0;
on("wall-src", async d => {
  const mine = ++job;
  const k = Math.min(d.scale, 2560 / d.w), c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = Math.round(d.w * k); c.height = Math.round(d.h * k);
  g.fillStyle = d.color; g.fillRect(0, 0, c.width, c.height);
  if (d.bytes) try {
    const im = await createImageBitmap(new Blob([d.bytes])), W = c.width, H = c.height;
    const px = k / d.scale; // Windows places centred and tiled pictures by real pixels
    const cover = (x, y, w, h) => { const r = Math.max(w / im.width, h / im.height); g.drawImage(im, x + (w - im.width * r) / 2, y + (h - im.height * r) / 2, im.width * r, im.height * r); };
    if (d.tile) for (let y = 0; y < H; y += im.height * px) for (let x = 0; x < W; x += im.width * px) g.drawImage(im, x, y, im.width * px, im.height * px);
    else if (d.style === "22") cover(-d.span.x * k, -d.span.y * k, d.span.w * k, d.span.h * k);
    else if (d.style === "2") g.drawImage(im, 0, 0, W, H);
    else if (d.style === "6" || d.style === "0") { const r = d.style === "0" ? px : Math.min(W / im.width, H / im.height); g.drawImage(im, (W - im.width * r) / 2, (H - im.height * r) / 2, im.width * r, im.height * r); }
    else cover(0, 0, W, H);
  } catch { if (d.own) return cmd("badpicture"); }
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.95));
  if (mine !== job) return; // a newer one is on its way
  await Glass.wall($("#wall"), blob, d.w, d.h);
  cmd("wall", { bytes: new Uint8Array(await blob.arrayBuffer()), w: d.w, h: d.h, own: d.own });
});
takePictures(d => cmd("image", d));
cmd("ready");
