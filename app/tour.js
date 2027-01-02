// First-run welcome and a short tour. It can be skipped at any time and replayed from the menu.
(() => {
  const el = id => document.getElementById(id), api = window.home;
  let now = null, step = -1, back = null;
  const pick = (items, current, on) => items.map(([v, t]) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.setAttribute("aria-pressed", v === current); b.onclick = () => { for (const x of b.parentNode.children) x.setAttribute("aria-pressed", x === b); on(v); }; return b; });
  const legal = (before, parts, after) => { const out = [before]; parts.forEach(([k, t], i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.onclick = () => api.set("about", k); out.push(b, i < parts.length - 1 ? " and " : after); }); return out; };
  const keys = () => { const d = document.createElement("dl"); for (const [k, t] of [["Ctrl + T", "New tab"], ["Alt + Shift + G", "Glass mode on or off"], ["Ctrl + F", "Find in page"], ["Ctrl + D", "Bookmark this page"], ["Ctrl + Shift + N", "New private tab"], ["Ctrl + H", "See your history"]]) { const a = document.createElement("dt"), b = document.createElement("kbd"), c = document.createElement("dd"); b.textContent = k; a.append(b); c.textContent = t; d.append(a, c); } return [d]; };
  const STEPS = [
    { icon: 1, title: "Welcome to Liquid Browser", text: "A simple browser that can turn into liquid glass. How do you want it to look? You can change this anytime.",
      extra: () => pick([[false, "Plain"], [true, "Liquid glass"]], now.glass, v => api.set("glass", v)),
      legal: () => legal("By continuing, you agree to the ", [["terms", "Terms of use"], ["privacy", "Privacy policy"]], "."), next: "Take the tour" },
    { at: "main form", title: "Search or type a website", text: "Use this box or the bar at the top. Which search engine do you want?",
      extra: () => pick(now.engines, now.engine, v => api.set("engine", v)),
      legal: () => ["These search engines belong to their own companies and have their own privacy policies."] },
    { at: "#favs", title: "Add your own sites", text: "Click Add site to put any website here. Right-click one to change its name or picture." },
    { at: "#set", title: "Glass mode and Customize", text: "Glass mode shows your desktop through the browser. Customize changes the fonts, clock, colors and background, and has the free ad blocker. Don't want your apps to show? Turn off Desktop apps there." },
    { icon: 1, title: "You're ready", text: "A few handy shortcuts:", extra: keys, next: "Start browsing", legal: () => ["Want to see this again? Open the menu (three dots) and choose Show the tour."] }
  ];
  function put() {
    const s = STEPS[step], t = s.at && document.querySelector(s.at), r = t && t.getBoundingClientRect(), c = el("tc"), h = el("hole"), on = r && r.width > 0;
    h.className = on ? "" : "none"; c.classList.toggle("mid", !on);
    h.style.cssText = on ? `left:${r.x - 8}px;top:${r.y - 8}px;width:${r.width + 16}px;height:${r.height + 16}px` : "";
    const w = c.offsetWidth, k = c.offsetHeight; let x = (innerWidth - w) / 2, y = (innerHeight - k) / 2;
    if (on) { x = r.x + r.width / 2 - w / 2; y = r.bottom + 24 + k < innerHeight ? r.bottom + 24 : r.y - 24 - k; }
    c.style.left = Math.max(12, Math.min(innerWidth - w - 12, x)) + "px"; c.style.top = Math.max(12, Math.min(innerHeight - k - 12, y)) + "px";
  }
  function go(n) {
    step = n; const s = STEPS[n];
    el("ti").hidden = !s.icon; el("th").textContent = s.title; el("tp").textContent = s.text;
    el("tx").replaceChildren(...(s.extra ? s.extra() : [])); el("tl").replaceChildren(...(s.legal ? s.legal() : []));
    el("td").replaceChildren(...STEPS.map((_, i) => { const d = document.createElement("i"); d.className = i === n ? "on" : ""; return d; }));
    el("tback").hidden = n === 0; el("tskip").hidden = n === STEPS.length - 1; el("tskip").textContent = n ? "Skip" : "Skip tour"; el("tnext").textContent = s.next || "Next";
    put(); el("tnext").focus();
  }
  function open() { if (!now) return; el("open").textContent === "Done" && el("done").click(); back = document.activeElement; el("tour").hidden = false; go(0); }
  function close() { el("tour").hidden = true; step = -1; api.set("welcomed", true); back?.focus?.(); }
  el("tnext").onclick = () => step === STEPS.length - 1 ? close() : go(step + 1);
  el("tback").onclick = () => go(step - 1); el("tskip").onclick = close;
  el("tour").addEventListener("keydown", e => {
    if (e.key === "Escape") { e.stopPropagation(); if (step) close(); } // the first screen needs a real choice
    if (e.key === "Tab") { const f = [...el("tc").querySelectorAll("button")].filter(b => b.offsetWidth), i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
  });
  addEventListener("resize", () => step >= 0 && put());
  document.querySelectorAll("[data-about]").forEach(b => b.onclick = () => api.set("about", b.dataset.about));
  const seen = s => { now = s; if (step >= 0) requestAnimationFrame(put); };
  api.on(seen); api.onTour(open);
  api.get().then(s => { seen(s); if (!s.welcomed) open(); });
})();
