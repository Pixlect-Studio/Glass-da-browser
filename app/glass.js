// Runs in every page.
// Elements get a data-lqg number; one stylesheet maps numbers to glass colours.
// Turning it off drops the stylesheet, so pages return to exactly how they were.
(() => {
  if (!(document.documentElement instanceof HTMLHtmlElement)) return;
  if (!/html/.test(document.contentType)) return;

  document.dispatchEvent(new CustomEvent("lqg-stop")); // retire a copy left by an older version

  const DEFAULTS = { on: true, clarity: 55, off: [] };
  const SKIP = new Set("HTML,HEAD,BODY,SCRIPT,STYLE,LINK,META,TEMPLATE,NOSCRIPT,BR,IMG,PICTURE,SOURCE,VIDEO,AUDIO,CANVAS,IFRAME,FRAME,FRAMESET,OBJECT,EMBED,PROGRESS,METER,OPTION".split(","));
  const FRAME_BUDGET = 1500, FULL_LIMIT = 8000, MAX_BLUR = 40;
  const A = "data-lqg", M = "data-lqg-m";
  const root = document.documentElement;

  let cfg = { ...DEFAULTS }, active = false, dark = false, fullTimer = 0, raf = 0, blurCount = 0;
  let ground = new WeakMap();        // element -> colour it sits on, as "r,g,b"
  const roots = new Set();           // document + shadow roots in use
  const queue = new Set();
  const ids = new Map();
  const rules = new CSSStyleSheet(); // one rule per distinct glass colour
  const page = new CSSStyleSheet();  // page veil + shared variables
  const freeze = new CSSStyleSheet();
  freeze.replaceSync("*,*::before,*::after{transition:none!important}");
  rules.insertRule(`[${M}]{transition:none!important}`);

  // ---------- colour ----------
  const ctx = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  const parsed = new Map();
  function parse(css) {
    let c = parsed.get(css);
    if (c) return c;
    const m = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(css);
    if (m) c = [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]].map((v, i) => i < 3 ? Math.round(v) : v);
    else { // oklch(), color(), lab()...
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "#0000";
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      c = [d[0], d[1], d[2], d[3] / 255];
    }
    if (parsed.size > 4000) parsed.clear();
    parsed.set(css, c);
    return c;
  }
  const luma = c => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  const chroma = c => (Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])) / 255;

  // Is the page itself dark? Sample what is really behind the content.
  function detectDark() {
    let d = 0, n = 0;
    for (const x of [0.04, 0.3, 0.5, 0.7, 0.96]) for (const y of [0.2, 0.5, 0.85]) {
      let el = document.elementFromPoint(innerWidth * x, innerHeight * y), c = null;
      for (; el; el = el.parentElement) {
        const p = parse(getComputedStyle(el).backgroundColor);
        if (p[3] > 0.6) { c = p; break; }
      }
      n++;
      if (c ? luma(c) < 0.45 : canvasDark()) d++;
    }
    return d > n / 2;
  }
  const canvasDark = () => {
    const s = getComputedStyle(root).colorScheme;
    return /dark/.test(s) && (!/light/.test(s) || matchMedia("(prefers-color-scheme: dark)").matches);
  };

  // ---------- styles ----------
  function paintPage() {
    const t = Math.min(100, Math.max(0, cfg.clarity)) / 100;
    const v = (a, b) => (a + (b - a) * t).toFixed(3);
    page.replaceSync(`
      :root{--lqg-p:${v(0.86, 0.24)};--lqg-f:${v(0.9, 0.46)};--lqg-s:${v(0.97, 0.78)};--lqg-n:${v(0.3, 0.04)};
        --lqg-hi:rgb(255 255 255 / ${dark ? 0.3 : 0.9});--lqg-lo:rgb(255 255 255 / ${dark ? 0.08 : 0.35});
        --lqg-sh:rgb(${dark ? "0 0 0 / .35" : "40 60 110 / .14"})}
      /* The desktop wallpaper is drawn by the browser behind the page; this is only a thin veil so text stays readable. */
      html{background:rgb(${dark ? "12 15 24" : "246 249 255"} / ${v(0.94, 0.34)})!important}
      html{scrollbar-color:rgb(${dark ? "255 255 255 / .45" : "20 40 80 / .4"}) transparent!important}
      body{background:transparent!important}
      @media print{html{background:#fff!important}}`);
  }

  // kinds: n = sits on same colour, p = panel, f = floats over content, s = keep strong tint
  function ruleFor(rgb, kind, rim, blur, hot) {
    const key = [rgb, kind, +rim, blur, +hot].join("|");
    let id = ids.get(key);
    if (id) return id;
    ids.set(key, id = String(ids.size + 1));
    let body = `background-color:rgb(${rgb.replace(/,/g, " ")} / ${kind === "x" ? 0.9 : `var(--lqg-${kind})`})!important;`;
    if (rim) body += "box-shadow:inset 0 1px 0 var(--lqg-hi),inset 1px 0 0 var(--lqg-lo),inset -1px -1px 0 var(--lqg-lo),0 8px 28px var(--lqg-sh)!important;";
    if (blur) body += `backdrop-filter:blur(16px) saturate(1.7)!important;`;
    const not = ":not(:fullscreen)" + (hot ? ":not(:hover)" : "") + (rim ? ":not(:focus-visible)" : "");
    rules.insertRule(`@media screen{[${A}="${id}"]${not}{${body}}}`, rules.cssRules.length);
    return id;
  }

  // ---------- reading and marking elements ----------
  const INTERACTIVE = /^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY|LI|TR)$/;
  const parentOf = el => el.parentElement || (el.parentNode instanceof ShadowRoot ? el.parentNode.host : null);

  function hasFixedChild(el) {
    const all = el.getElementsByTagName("*");
    for (let i = 0; i < all.length && i < 400; i++) if (getComputedStyle(all[i]).position === "fixed") return true;
    return all.length > 400;
  }

  function classify(el) {
    const cs = getComputedStyle(el), up = parentOf(el);
    const under = (up && ground.get(up)) || "";
    ground.set(el, under);
    const c = parse(cs.backgroundColor);
    if (c[3] < 0.35) return null;                       // already see-through
    const rgb = `${c[0]},${c[1]},${c[2]}`;
    ground.set(el, rgb);
    if (cs.backgroundImage !== "none" || cs.backgroundClip === "text") return null;
    const w = el.offsetWidth, h = el.offsetHeight;
    if ((w && w < 8) || (h && h < 8)) return null;      // dividers, dots, bars

    const hot = INTERACTIVE.test(el.tagName) || el.getAttribute("role") === "button";
    const field = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName);
    const pos = cs.position;
    const huge = w >= innerWidth * 0.9 && h >= innerHeight * 0.9;
    const contrary = (luma(c) < 0.45) !== dark || chroma(c) > 0.35;
    const floats = !field && (pos === "fixed" || pos === "sticky" || (pos === "absolute" && +cs.zIndex > 0) || el.tagName === "DIALOG" || el.hasAttribute("popover"));
    const round = parseFloat(cs.borderTopLeftRadius) > 0;

    if (floats && !(huge && pos !== "fixed")) {
      let blur = 0;
      if (blurCount < MAX_BLUR && !hasFixedChild(el)) {
        blurCount++;
        blur = 1;
      }
      return [rgb, contrary ? "s" : blur ? "f" : "x", !(w && w < 60), blur, hot];
    }
    if (contrary) return [rgb, "s", false, 0, hot];
    if (huge || under === rgb) return [rgb, "n", false, 0, hot];
    return [rgb, "p", round && !field && w > 60 && h > 28, 0, hot];
  }

  function mark(els, frozen) {
    const redo = frozen ? [] : els.filter(e => e.hasAttribute(A));
    for (const e of redo) { e.setAttribute(M, ""); e.removeAttribute(A); }
    const out = els.map(classify);                       // reads together, then writes together
    els.forEach((e, i) => {
      const r = out[i];
      if (r) e.setAttribute(A, ruleFor(...r));
      else if (frozen && e.hasAttribute(A)) e.removeAttribute(A);
    });
    if (redo.length) { void root.offsetHeight; for (const e of redo) e.removeAttribute(M); }
  }

  function* walk(node) {
    if (node instanceof Element) yield* one(node);
    for (const el of node.querySelectorAll("*")) yield* one(el);
  }
  function* one(el) {
    if (!(el instanceof HTMLElement) || SKIP.has(el.tagName)) return;
    yield el;
    if (el.tagName.includes("-") || el.shadowRoot) {
      let sr = null;
      try { sr = chrome.dom.openOrClosedShadowRoot(el); } catch { sr = el.shadowRoot; }
      if (sr) { adopt(sr); yield* walk(sr); }
    }
  }

  // ---------- keeping up with the page ----------
  const watcher = new MutationObserver(list => {
    for (const m of list) {
      if (m.type === "childList") {
        for (const n of m.addedNodes) if (n instanceof HTMLElement && !SKIP.has(n.tagName)) queue.add(n);
      } else if (m.target === document.body) fullSoon();
      else if (m.attributeName === "class" || /background/.test(m.target.getAttribute("style") || "")) queue.add(m.target);
    }
    if (queue.size && !raf) raf = requestAnimationFrame(flush);
  });
  const rootWatcher = new MutationObserver(l => { if (l.some(m => !m.attributeName.startsWith(A))) fullSoon(); });

  function adopt(r) {
    const need = r === document ? [page, rules] : [rules];
    const have = r.adoptedStyleSheets;
    if (!need.every(s => have.includes(s))) r.adoptedStyleSheets = [...have.filter(s => !need.includes(s)), ...need];
    if (roots.has(r)) return;
    roots.add(r);
    watcher.observe(r, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"] });
  }

  function flush() {
    raf = 0;
    if (!active) return;
    adopt(document);
    const batch = new Set();
    for (const n of queue) {
      if (batch.size >= FRAME_BUDGET) break;
      queue.delete(n);
      if (n.isConnected) for (const el of walk(n)) batch.add(el);
    }
    if (batch.size) mark([...batch], false);
    if (queue.size) raf = requestAnimationFrame(flush);
  }

  function fullSoon() {
    if (!fullTimer) fullTimer = setTimeout(() => { fullTimer = 0; if (active) full(); }, 400);
  }

  function full() {
    rules.disabled = page.disabled = true;
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, freeze];
    ground = new WeakMap();
    blurCount = 0;
    dark = detectDark();
    const all = [...walk(document)];
    for (const r of roots) if (r !== document) r.adoptedStyleSheets = [...r.adoptedStyleSheets, freeze];
    mark(all.slice(0, FULL_LIMIT), true);
    for (const e of all.slice(FULL_LIMIT)) queue.add(e);
    paintPage();
    adopt(document);
    rules.disabled = page.disabled = false;
    void root.offsetHeight;
    for (const r of roots) r.adoptedStyleSheets = r.adoptedStyleSheets.filter(s => s !== freeze);
    if (queue.size && !raf) raf = requestAnimationFrame(flush);
  }

  // ---------- switch ----------
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  function start() {
    if (active) return;
    active = true;
    adopt(document);
    rootWatcher.observe(root, { attributes: true });
    scheme.addEventListener("change", fullSoon);
    addEventListener("load", fullSoon, { once: true });
    full();
  }
  function stop() {
    if (!active) return;
    active = false;
    watcher.disconnect(); rootWatcher.disconnect();
    scheme.removeEventListener("change", fullSoon);
    clearTimeout(fullTimer); cancelAnimationFrame(raf);
    fullTimer = raf = 0;
    queue.clear();
    const mine = [rules, page, freeze];
    for (const r of roots) {
      r.adoptedStyleSheets = r.adoptedStyleSheets.filter(s => !mine.includes(s));
      for (const e of r.querySelectorAll(`[${A}]`)) e.removeAttribute(A);
    }
    roots.clear();
  }
  function apply() {
    const want = cfg.on && !cfg.off.includes(location.hostname);
    if (want && active) paintPage();
    else want ? start() : stop();
  }

  const onStore = (ch, area) => {
    if (area !== "local") return;
    for (const k in ch) if (k in DEFAULTS) cfg[k] = ch[k].newValue ?? DEFAULTS[k];
    apply();
  };
  chrome.storage.onChanged.addListener(onStore);
  document.addEventListener("lqg-stop", () => {
    stop();
    try { chrome.storage.onChanged.removeListener(onStore); } catch {}
  }, { once: true });
  chrome.storage.local.get(DEFAULTS).then(c => { cfg = c; apply(); });
})();
