// Everything the Customize panel can change. Used by the window, the home page and the main process.
(root => {
  const FONTS = { system: "Classic", inter: "Clean", nunito: "Rounded", "source-serif-4": "Serif", "playfair-display": "Elegant", "space-grotesk": "Modern", oswald: "Tall", orbitron: "Future", "jetbrains-mono": "Code", caveat: "Handwritten", pacifico: "Script", bangers: "Comic", "press-start-2p": "Pixel" };
  const DEFAULTS = { font: "system", siteFont: false, clockFont: "system", clockSize: 100, clockWeight: 200, clockColor: "", clock: true, date: true, h24: false, place: "center", accent: "#0a6cff", tint: "", frost: 25, bend: 100, icon: 62, shape: "rounded", tile: "glass", names: true, search: true, favs: true };
  const font = v => FONTS[v] || (/^pc:[\p{L}\p{N} ._&+()-]{1,80}$/u.test(v) ? v : null), color = v => v === "" || /^#[\da-f]{6}$/i.test(v);
  const RULES = { font, clockFont: font, clockSize: [50, 180], clockWeight: [100, 900], clockColor: color, place: ["top", "center", "bottom"], accent: v => v && color(v), tint: color, frost: [0, 100], bend: [0, 200], icon: [44, 96], shape: ["rounded", "circle", "square"], tile: ["glass", "color", "blank"] };
  // Keep only known settings with sensible values.
  function clean(o, base = DEFAULTS) {
    const out = { ...DEFAULTS, ...base };
    for (const k in o || {}) {
      if (!Object.hasOwn(DEFAULTS, k)) continue;
      const v = o[k], r = RULES[k];
      if (typeof v !== typeof DEFAULTS[k]) continue;
      if (typeof v === "number") { if (Number.isFinite(v)) out[k] = Math.min(r[1], Math.max(r[0], v)); }
      else if (typeof v === "boolean" || (Array.isArray(r) ? r.includes(v) : r(v))) out[k] = v;
    }
    return out;
  }
  const sys = '"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif';
  const family = v => v.startsWith("pc:") ? `"${v.slice(3)}",${sys}` : v === "system" ? sys : `"gb-${v}",${sys}`;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  function apply(s) {
    const e = document.documentElement.style, f = s.frost / 100, set = (k, v) => v === "" ? e.removeProperty(k) : e.setProperty(k, v);
    set("--font", family(s.font)); set("--on", s.accent);
    const c = rgb(s.accent); set("--on-ink", 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] > 160 ? "#0b1526" : "#fff");
    set("--ga", (0.2 + 0.62 * f).toFixed(3)); set("--blur", (0.3 + 15 * f * f + 1.5 * f).toFixed(2) + "px");
    set("--wash", s.tint ? `rgb(${rgb(s.tint).join(" ")}/${(0.34 + 0.4 * f).toFixed(2)})` : "transparent");
    root.Glass?.tune({ bend: s.bend / 100, tint: s.tint ? [...rgb(s.tint), 0.34 + 0.4 * f] : null });
    set("--cf", family(s.clockFont)); set("--cs", s.clockSize / 100); set("--cw", s.clockWeight); set("--cc", s.clockColor);
    set("--is", s.icon + "px"); set("--ir", { rounded: "32%", circle: "50%", square: "10%" }[s.shape]);
  }
  const api = { FONTS, DEFAULTS, clean, family, apply };
  if (typeof module === "object") module.exports = api; else root.Style = api;
})(globalThis);
