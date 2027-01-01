// Real refraction: each glass shape gets a displacement map that bends the wallpaper near its rim.
window.Glass = (() => {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), done = new Map();
  svg.style.cssText = "position:absolute;width:0;height:0"; svg.setAttribute("aria-hidden", "true");
  document.body.append(svg);
  const el = (t, a, ...k) => { const e = document.createElementNS(NS, t); for (const n in a) e.setAttribute(n, a[n]); e.append(...k); return e; };
  function lens(w, h, r) {
    const key = `${w}x${h}x${r}`;
    if (done.has(key)) return done.get(key);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"), im = g.createImageData(w, h), d = im.data, bezel = Math.min(26, h / 2, w / 2), bend = Math.min(34, h * 0.6);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2, qx = Math.abs(px) - w / 2 + r, qy = Math.abs(py) - h / 2 + r;
      const ax = Math.max(qx, 0), ay = Math.max(qy, 0), len = Math.hypot(ax, ay), inside = r - len - Math.min(Math.max(qx, qy), 0);
      let nx = 0, ny = 0;
      if (len) { nx = ax / len; ny = ay / len; } else if (qx > qy) nx = 1; else ny = 1;
      const t = Math.min(1, Math.max(0, 1 - inside / bezel)), m = 1 - Math.sqrt(1 - t * t); // curved like a droplet's edge
      d[i] = 128 - nx * Math.sign(px) * m * 127; d[i + 1] = 128 - ny * Math.sign(py) * m * 127; d[i + 2] = 128; d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const id = "lens" + done.size;
    svg.append(el("filter", { id, x: 0, y: 0, width: w, height: h, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" },
      el("feImage", { href: c.toDataURL(), x: 0, y: 0, width: w, height: h, result: "m", preserveAspectRatio: "none" }),
      el("feDisplacementMap", { in: "SourceGraphic", in2: "m", scale: bend * 2 * power, "data-full": bend * 2, xChannelSelector: "R", yChannelSelector: "G" })));
    done.set(key, id);
    if (done.size > 60) { const [k, v] = done.entries().next().value; document.getElementById(v)?.remove(); done.delete(k); }
    return id;
  }
  let power = 1, wash = null;
  let small = null, sx = 1, sy = 1, pos = { x: 0, y: 0, k: 1 }, wallEl = null, onTone = () => {};
  const shapes = new Set();
  function fit(e) {
    const w = e.offsetWidth, h = e.offsetHeight;
    if (w < 4 || h < 4) return;
    const r = Math.min(parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0, w / 2, h / 2);
    e.style.setProperty("--lens", `url(#${lens(w, h, Math.round(r))}) blur(var(--blur,1.5px)) saturate(1.35)`);
    tone(e);
  }
  // How bright is the wallpaper behind this spot?
  function look(x, y, w, h) {
    if (!small) return [28, 111, 196];
    const W = small.canvas.width, H = small.canvas.height;
    const l = Math.min(W - 1, Math.max(0, (x + pos.x) / pos.k * sx | 0)), t = Math.min(H - 1, Math.max(0, (y + pos.y) / pos.k * sy | 0));
    const d = small.getImageData(l, t, Math.max(1, Math.min(W - l, Math.ceil(w / pos.k * sx))), Math.max(1, Math.min(H - t, Math.ceil(h / pos.k * sy)))).data;
    const c = [0, 0, 0], n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) c[j] += d[i + j] / n;
    return c;
  }
  const toneOf = c => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255 > 0.62 ? "light" : "dark";
  const toneAt = (...r) => toneOf(look(...r));
  const tone = e => { const b = e.getBoundingClientRect(); if (!b.width) return; const c = look(b.x, b.y, b.width, b.height); if (wash && !("sample" in e.dataset)) for (let j = 0; j < 3; j++) c[j] = c[j] * (1 - wash[3]) + wash[j] * wash[3]; e.dataset.tone = toneOf(c); e.style.setProperty("--shade", c.map(v => v * 0.28 | 0).join(" ")); };
  const ro = new ResizeObserver(l => l.forEach(x => fit(x.target)));
  let q = 0;
  const retone = () => { if (!q) q = requestAnimationFrame(() => { q = 0; for (const e of shapes) e.isConnected ? tone(e) : (shapes.delete(e), ro.unobserve(e)); document.querySelectorAll("[data-sample]").forEach(tone); onTone(); }); };
  addEventListener("resize", retone);
  return {
    add(e) { if (!shapes.has(e)) { shapes.add(e); ro.observe(e, { box: "border-box" }); } return e; },
    retone, toneAt,
    tune(o) { power = o.bend; wash = o.tint; for (const m of svg.querySelectorAll("feDisplacementMap")) m.setAttribute("scale", m.dataset.full * power); retone(); }, tones(f) { onTone = f; },
    async wall(node, src, w, h) { // src: ImageBitmap source
      wallEl = node;
      const bmp = await createImageBitmap(src), c = document.createElement("canvas"); c.width = 160; c.height = 90;
      small = c.getContext("2d", { willReadFrequently: true }); small.drawImage(bmp, 0, 0, 160, 90); bmp.close(); sx = 160 / w; sy = 90 / h;
      const old = node.dataset.url, u = URL.createObjectURL(src), im = new Image(); im.src = u; await im.decode().catch(() => {});
      node.style.width = w + "px"; node.style.height = h + "px"; node.style.backgroundImage = `url(${u})`; node.dataset.url = u;
      if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
      retone();
    },
    move(p) { pos = { x: p.x, y: p.y, k: p.k || 1 }; if (wallEl) wallEl.style.transform = `translate(${-p.x}px,${-p.y}px) scale(${p.k || 1})`; retone(); }
  };
})();
