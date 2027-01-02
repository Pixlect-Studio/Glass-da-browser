// A small pretend computer: a desktop, a taskbar and windows. Nothing here leaves the page.
window.OS = (() => {
  const $ = s => document.querySelector(s), el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
  const pic = (b, f, p) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="96" height="96"><rect x="1" y="1" width="46" height="46" rx="11" fill="${b}"/><g fill="none" stroke="${f}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${p}</g></svg>`);
  const APPS = {
    browser: { name: "Liquid Browser", icon: "../site/icon.png", w: 1080, h: 690 },
    notes: { name: "Notes", icon: pic("#ffd75e", "#7a5200", '<path d="M15 16h18M15 23h18M15 30h11"/>'), w: 420, h: 380 },
    calc: { name: "Calculator", icon: pic("#3d6bff", "#fff", '<rect x="14" y="10" width="20" height="28" rx="4"/><path d="M19 17h10M19 25h.1M24 25h.1M29 25h.1M19 32h.1M24 32h.1M29 32h.1"/>'), w: 300, h: 430 },
    paint: { name: "Paint", icon: pic("#ff8f3f", "#fff", '<path d="M14 34c0-5 3-7 6-6s3 6-6 6zM21 27L35 12l2 2-13 15"/>'), w: 620, h: 440 },
    walls: { name: "Wallpapers", icon: pic("#36c98d", "#fff", '<circle cx="18" cy="18" r="3"/><path d="M12 34l9-10 6 6 4-4 6 8z"/>'), w: 560, h: 400 }
  };
  const X = { min: '<path d="M6 12h12"/>', max: '<rect x="6" y="6" width="12" height="12" rx="2"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>' };
  const wins = new Map(), heard = { move: [], wall: [] }; let z = 10, top = null, wallpaper = { url: "wave.webp", bytes: null };
  const small = () => innerWidth <= 760, size = () => ({ w: innerWidth, h: innerHeight }), tell = k => heard[k].forEach(f => f());
  const controls = w => el("div", { className: "k" }, ...["min", "max", "close"].map(k => { const b = el("button", { type: "button", innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true">${X[k]}</svg>`, title: { min: "Minimize", max: "Maximize", close: "Close" }[k], onclick: () => w[k]() }); b.ariaLabel = b.title; return b; }));
  function focus(w) { if (top === w) return; top?.el.classList.remove("on"); top = w; if (w) { w.el.classList.add("on"); w.el.style.zIndex = ++z; } dock(); }
  function open(id) {
    menu(); start(false); const old = wins.get(id);
    if (old) { old.el.classList.remove("min"); focus(old); old.place(); return old; }
    const a = APPS[id], s = size(), n = wins.size * 28, W = Math.min(a.w, s.w - 24), H = Math.min(a.h, s.h - 96);
    const w = { id, full: small(), x: id === "browser" ? Math.max(12, Math.min(s.w - W - 30, (s.w - W) / 2 + 40)) : Math.max(12, Math.min(s.w - W - 12, 130 + n)), y: id === "browser" ? Math.max(10, (s.h - H - 76) / 2) : 50 + n, w: W, h: H, el: el("section", { className: "w on" }) };
    w.el.ariaLabel = a.name;
    w.place = () => { w.el.classList.toggle("full", w.full); const st = w.el.style; if (w.full) { st.left = st.top = "0"; st.width = "100%"; st.height = small() ? "calc(100% - 72px)" : "100%"; } else { st.left = w.x + "px"; st.top = w.y + "px"; st.width = w.w + "px"; st.height = w.h + "px"; } w.moved?.(); };
    w.min = () => { w.el.classList.add("min"); focus([...wins.values()].filter(x => x !== w && !x.el.classList.contains("min")).sort((p, q) => q.el.style.zIndex - p.el.style.zIndex)[0] || null); };
    w.max = () => { w.full = !w.full; w.place(); }; w.close = () => { w.gone?.(); w.el.remove(); wins.delete(id); if (top === w) top = null; focus([...wins.values()].filter(x => !x.el.classList.contains("min")).at(-1) || null); dock(); };
    w.drag = (e, grow, began) => { // works from inside the browser's own frame too, so it only uses screen positions
      if (e.button || (w.full && grow) || small()) return; const sx = e.screenX, sy = e.screenY, o = { ...w }, t = e.currentTarget; t.setPointerCapture?.(e.pointerId); document.body.classList.add("drag"); focus(w);
      let off = false; const go = v => { const dx = v.screenX - sx, dy = v.screenY - sy, s = size(); if (!off && Math.abs(dx) + Math.abs(dy) < 5) return; if (!off) { off = true; began?.(); } if (w.full) { w.full = false; w.x = o.x = Math.max(0, e.screenX - screenX - w.w / 2); w.y = o.y = 0; } if (grow) { w.w = Math.max(id === "browser" ? 500 : 260, Math.min(s.w, o.w + dx)); w.h = Math.max(300, Math.min(s.h, o.h + dy)); } else { w.x = Math.max(80 - w.w, Math.min(s.w - 80, o.x + dx)); w.y = Math.max(0, Math.min(s.h - 90, o.y + dy)); } w.place(); };
      const end = () => { t.removeEventListener("pointermove", go); t.removeEventListener("pointerup", end); t.removeEventListener("pointercancel", end); document.body.classList.remove("drag"); };
      t.addEventListener("pointermove", go); t.addEventListener("pointerup", end); t.addEventListener("pointercancel", end);
    };
    w.controls = () => controls(w);
    if (id !== "browser") { const t = el("header", { className: "t" }, el("img", { src: a.icon, alt: "" }), el("span", { textContent: a.name }), controls(w)); t.onpointerdown = e => e.target.closest("button") || w.drag(e); t.ondblclick = e => e.target.closest("button") || w.max(); w.el.append(t, w.body = el("div", { className: "bd" })); w.el.classList.add(id); }
    const g = el("div", { className: "sz" }); g.onpointerdown = e => w.drag(e, true); w.el.append(g);
    w.el.addEventListener("pointerdown", () => focus(w), true); wins.set(id, w); $("#desk").append(w.el); focus(w); w.place(); MAKE[id](w); dock(); return w;
  }
  const keep = { notes: "Things to try:\n\n1. Turn on Glass mode (the droplet button)\n2. Drag the browser over these icons\n3. Open The Daily Drop and watch the ads disappear\n4. Press Customize and change the fonts\n5. Add your own picture" };
  const MAKE = {
    browser: w => LiquidDemo(w, api),
    notes: w => { const t = el("textarea", { value: keep.notes, spellcheck: false, oninput: () => keep.notes = t.value }); t.ariaLabel = "Notes"; w.body.append(t); },
    calc: w => { const o = el("output", { textContent: "0" }), g = el("div", { className: "g" }); let a = null, op = "", now = "0", fresh = true;
      const show = v => o.textContent = String(v).length > 12 ? Number(v).toPrecision(8).replace(/\.?0+(e|$)/, "$1") : v, run = () => { const x = a, y = +now, r = { "+": x + y, "−": x - y, "×": x * y, "÷": y ? x / y : NaN }[op]; return Number.isFinite(r) ? +r.toPrecision(12) : "Can't do that"; };
      const key = k => { if (/[\d.]/.test(k)) { if (fresh) { now = "0"; fresh = false; } if (k === "." && now.includes(".") || now.length > 11) return; now = now === "0" && k !== "." ? k : now + k; show(now); } else if (k === "C") { a = null; op = ""; now = "0"; fresh = true; show(now); } else if (k === "⌫") { now = fresh ? "0" : now.slice(0, -1) || "0"; show(now); } else if (k === "±") { now = String(-now); fresh = false; show(now); } else { if (op && !fresh) { const r = run(); show(r); now = String(r); a = typeof r === "number" ? r : null; if (a === null) { op = ""; now = "0"; fresh = true; return; } } else a = +now; op = k === "=" ? "" : k; fresh = true; } };
      for (const k of ["C", "±", "⌫", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "="]) { const b = el("button", { type: "button", textContent: k, className: /[÷×−+=]/.test(k) ? "o" : "", onclick: () => key(k) }); if (k === "0") b.style.gridColumn = "span 2"; if (k === "⌫") b.ariaLabel = "Delete"; g.append(b); } w.body.append(o, g); },
    paint: w => { const c = el("canvas"), p = el("div", { className: "p" }), g = c.getContext("2d"); let col = "#3d6bff", last = null; g.canvas.width = 1240; c.height = 796; g.lineCap = "round"; c.ariaLabel = "Drawing";
      const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * c.width, (e.clientY - r.top) / r.height * c.height]; }, line = e => { if (!last) return; const q = at(e); g.strokeStyle = col; g.lineWidth = 11; g.beginPath(); g.moveTo(...last); g.lineTo(...q); g.stroke(); last = q; };
      c.onpointerdown = e => { c.setPointerCapture(e.pointerId); last = at(e); line(e); }; c.onpointermove = line; c.onpointerup = c.onpointercancel = () => last = null;
      for (const [v, n] of [["#3d6bff", "Blue"], ["#e0344b", "Red"], ["#ffb800", "Yellow"], ["#1f9d4d", "Green"], ["#151a28", "Black"], ["#ffffff", "White"]]) { const b = el("button", { type: "button", title: n, onclick: () => { col = v; for (const x of p.children) x.setAttribute("aria-pressed", x === b); } }); b.ariaLabel = n; b.style.background = v; b.setAttribute("aria-pressed", v === col); p.append(b); }
      p.append(el("button", { type: "button", className: "c", textContent: "Clear", onclick: () => g.clearRect(0, 0, 9999, 9999) })); w.body.append(c, p); },
    walls: w => { const g = el("div", { className: "g" }); for (const [u, n] of [["wave.webp", "Wave"], ["meadow.webp", "Meadow"], ["coral.webp", "Coral"]]) { const b = el("button", { type: "button", title: n, onclick: () => paper(u) }); b.ariaLabel = n; b.style.backgroundImage = `url(${u})`; b.dataset.u = u; g.append(b); } const mark = () => { for (const b of g.children) b.setAttribute("aria-pressed", b.dataset.u === wallpaper.url); }; mark(); heard.wall.push(mark);
      w.body.append(el("p", { textContent: "In Glass mode, the browser shows this wallpaper through its glass." }), g, el("button", { type: "button", className: "up", textContent: "Use my own picture", onclick: () => choose(f => paper(URL.createObjectURL(f))) })); }
  };
  const choose = f => { const i = el("input", { type: "file", accept: "image/*", onchange: () => i.files[0] && f(i.files[0]) }); i.click(); };
  async function paper(url) { try { const b = new Uint8Array(await (await fetch(url)).arrayBuffer()); await createImageBitmap(new Blob([b])).then(x => x.close()); wallpaper = { url, bytes: b }; $("#desk").style.backgroundImage = `url("${url}")`; tell("wall"); } catch { say("That picture couldn't be opened."); } }
  // ---------- taskbar, start menu and pop-up menus ----------
  const dock = () => $("#apps").replaceChildren(...Object.entries(APPS).filter(([id]) => id !== "walls" || wins.has(id)).map(([id, a]) => { const w = wins.get(id), on = w && top === w && !w.el.classList.contains("min"), b = el("button", { type: "button", className: "a" + (w ? " open" : "") + (on ? " on" : ""), title: a.name, onclick: () => on ? w.min() : open(id) }, el("img", { src: a.icon, alt: "" })); b.ariaLabel = a.name; if (small() && id !== "browser" && id !== "notes" && id !== "calc") b.hidden = true; return b; }));
  const start = v => { $("#st").hidden = !v; $("#go").setAttribute("aria-expanded", v); };
  function menu(items, x, y) {
    $("#mn")?.remove(); if (!items) return; const m = el("div", { id: "mn" }); m.setAttribute("role", "menu");
    for (const i of items) { if (!i) { m.append(el("hr")); continue; } const b = el("button", { type: "button", disabled: !!i.off, onclick: () => { menu(); i.do(); } }, el("i", { textContent: i.on ? "✓" : "" }), i.t); b.setAttribute("role", "on" in i ? "menuitemcheckbox" : "menuitem"); if ("on" in i) b.ariaChecked = !!i.on; m.append(b); }
    document.body.append(m); const r = m.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, x - r.width)) + "px"; m.style.top = Math.max(8, Math.min(innerHeight - r.height - 8, y)) + "px"; m.querySelector("button:not(:disabled)")?.focus({ preventScroll: true });
  }
  let st; const say = t => { const b = $("#tip"); b.firstElementChild.textContent = t; b.hidden = false; clearTimeout(st); st = setTimeout(() => b.hidden = true, 6000); };
  // Icons sit in one column. The browser shows these same places through its glass.
  const spots = () => small() ? [] : Object.entries(APPS).map(([id, a], i) => ({ id, name: a.name, icon: new URL(a.icon, location.href).href, x: 16, y: 16 + i * 100, w: 84, h: 100, s: 48 })).filter(a => a.y + 96 < innerHeight - 76);
  const icons = () => { document.querySelectorAll(".ic").forEach(x => x.remove()); for (const a of spots()) { const b = el("button", { type: "button", className: "ic", onclick: () => open(a.id) }, el("img", { src: a.icon, alt: "", draggable: false }), a.name); b.style.cssText = `left:${a.x}px;top:${a.y}px`; $("#desk").prepend(b); } };
  const api = { open, menu, say, choose, size, spots, small, wall: () => wallpaper, on: (k, f) => heard[k].push(f), off: (k, f) => heard[k] = heard[k].filter(x => x !== f), focus, close: () => { menu(); start(false); },
    async start() {
      const tick = () => $("#ck").textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); tick(); setInterval(tick, 5000);
      $("#st div").append(...Object.entries(APPS).map(([id, a]) => el("button", { type: "button", onclick: () => open(id) }, el("img", { src: a.icon, alt: "" }), a.name)));
      $("#go").onclick = () => { menu(); start($("#st").hidden); }; $("#tip button").onclick = () => $("#tip").hidden = true;
      addEventListener("pointerdown", e => { if (!e.target.closest("#mn")) menu(); if (!e.target.closest("#st,#go")) start(false); }, true); addEventListener("keydown", e => { if (e.key === "Escape") { menu(); start(false); } });
      addEventListener("resize", () => { icons(); dock(); wins.forEach(w => { if (small()) w.full = true; w.w = Math.min(w.w, innerWidth); w.x = Math.min(w.x, innerWidth - 80); w.y = Math.max(0, Math.min(w.y, innerHeight - 90)); w.place(); }); tell("wall"); });
      icons(); dock(); await paper("wave.webp"); open("browser"); if (small()) $("#tip span").innerHTML = "This is a pretend computer. Turn on <b>Glass mode</b> and open a website."; setTimeout(() => $("#tip").hidden = true, 15000);
    } };
  return api;
})();
