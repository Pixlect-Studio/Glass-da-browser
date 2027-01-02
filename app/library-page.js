const api = window.library, $ = s => document.querySelector(s), svg = d => { const t = document.createElement("template"); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`; return t.content.firstChild; };
const ICON = { bookmarks: '<path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"/>', history: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>', downloads: '<path d="M12 4v11m-5-4.500 5 5 5-5M5 20h14"/>', ads: '<path d="M12 3.500 5 6v5.500c0 4.300 2.900 7.500 7 9 4.100-1.500 7-4.700 7-9V6z"/><path d="m9 12 2.200 2.200L15.200 10"/>',
  x: '<path d="m7 7 10 10M17 7 7 17"/>', folder: '<path d="M4 7a1 1 0 0 1 1-1h4l2 2h8a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/>', edit: '<path d="m5 19 1-4L16 5l3 3L9 18z"/>', home: '<path d="m4 11 8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>', pause: '<path d="M9 6v12M15 6v12"/>', play: '<path d="M8 5.500v13l10-6.500z"/>' };
const NAMES = { bookmarks: "Bookmarks", history: "History", downloads: "Downloads", ads: "Ad blocker" };
let at = "", q = "", n = 200, turn = 0;
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k.filter(x => x !== null && x !== undefined)); return e; };
const say = (t = "", bad) => { $("#say").textContent = t; $("#say").classList.toggle("bad", !!bad); };
const icon = (k, label, onclick) => { const b = el("button", { className: "i", type: "button", title: label, onclick }, svg(ICON[k])); b.ariaLabel = label; return b; };
const site = u => { try { return new URL(u).host.replace(/^www\./, ""); } catch { return u; } };
const size = b => b < 1e6 ? Math.max(1, Math.round(b / 1e3)) + " KB" : b < 1e9 ? (b / 1e6).toFixed(1) + " MB" : (b / 1e9).toFixed(2) + " GB";
const link = x => el("a", { className: "t", href: x.url, title: x.url }, el("b", { textContent: x.title }), el("small", { textContent: site(x.url) }));
const day = t => { const d = new Date(t), a = new Date(); a.setHours(0, 0, 0, 0); const k = Math.round((a - new Date(d).setHours(0, 0, 0, 0)) / 864e5); return k <= 0 ? "Today" : k === 1 ? "Yesterday" : d.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric", ...(k > 300 ? { year: "numeric" } : {}) }); };
const forget = (x, what) => icon("x", `Remove ${x.title || x.name} from ${what}`, () => api.act("forget", x.id));

const ROW = {
  bookmarks: x => { const r = el("div", { className: "row" }, link(x), icon("home", "Put on the home page", async () => say(await api.act("home", x.id) || "Added to your home page")), icon("edit", `Rename ${x.title}`, () => {
      const i = el("input", { className: "name", value: x.title, maxLength: 200 }); i.ariaLabel = "Name"; let done = false;
      const end = ok => { if (done) return; done = true; if (ok && i.value.trim() && i.value.trim() !== x.title) api.rename(x.id, i.value); else fill(); };
      i.onkeydown = e => { if (e.key === "Enter") end(true); if (e.key === "Escape") end(false); }; i.onblur = () => end(true); r.replaceChildren(i); i.select(); }), forget(x, "bookmarks")); return r; },
  history: x => el("div", { className: "row" }, el("time", { textContent: new Date(x.time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) }), link(x), forget(x, "history")),
  downloads: x => {
    const on = x.state === "going" || x.state === "paused", ok = x.state === "done";
    const info = on ? `${x.state === "paused" ? "Paused, " : ""}${size(x.got)}${x.size ? " of " + size(x.size) : ""}` : ok ? `${size(x.size || x.got)}, from ${site(x.url) || "a page"}` : x.state === "cancelled" ? "Cancelled" : "Didn't finish";
    const t = el("button", { className: "t", type: "button", title: x.file || x.name, disabled: !ok, onclick: async () => { const e = await api.act("open", x.id); if (e) say(e, true); } }, el("b", { textContent: x.name }), el("small", { textContent: info }));
    if (on && x.size) t.append(el("progress", { max: x.size, value: x.got }));
    return el("div", { className: "row" }, t, on ? icon(x.state === "paused" ? "play" : "pause", x.state === "paused" ? "Resume" : "Pause", () => api.act("pause", x.id)) : ok ? icon("folder", "Show in folder", () => api.act("folder", x.id)) : null, on ? icon("x", "Cancel download", () => api.act("cancel", x.id)) : forget(x, "this list"));
  }
};
const EMPTY = { bookmarks: "No bookmarks yet. Open a website and click the star in the address bar.", history: "No history yet. Websites you open show up here.", downloads: "No downloads yet. Files you save show up here." };

async function fill() {
  const mine = ++turn;
  if (at === "ads") return ads(mine);
  const k = at, r = await api.list(k, q, n); if (mine !== turn || !r) return;
  const box = $("#list"); if (!box || box.querySelector(".name")) return;
  const out = []; let d = "";
  for (const x of r.items) { if (k === "history" && day(x.time) !== d) out.push(el("h2", { textContent: d = day(x.time) })); out.push(ROW[k](x)); }
  if (!r.items.length) out.push(el("p", { className: "none", textContent: q ? "Nothing matches that search." : EMPTY[k] }));
  if (r.more) out.push(el("button", { className: "btn", type: "button", textContent: "Show more", onclick: () => { n += 400; fill(); } }));
  box.replaceChildren(...out);
}
async function ads(mine) {
  const s = await api.ads(); if (mine !== turn || at !== "ads" || !s) return;
  const sw = (title, hint, on, change) => { const i = el("input", { type: "checkbox", className: "sw", checked: on, onchange: () => change(i.checked) }); i.setAttribute("role", "switch"); return el("label", { className: "set" }, el("span", {}, el("b", { textContent: title }), el("p", { textContent: hint })), i); };
  $("#in").replaceChildren(
    sw("Block ads and trackers", "Free, and checked only on this computer. Reload open pages to see the change. Some ads, like many on YouTube, can still get through.", s.on, v => api.setAds("on", v)),
    el("div", { className: "set" }, el("span", {}, el("b", { textContent: `${s.count.toLocaleString()} blocked so far` }), el("p", { textContent: s.updated ? "Lists updated " + new Date(s.updated).toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" }) : "Using the lists that came with this version" })),
      el("button", { className: "btn", type: "button", textContent: "Update lists", disabled: !s.on, onclick: async e => { e.target.disabled = true; say("Getting the newest lists…"); const ok = await api.setAds("update"); say(ok ? "Lists are up to date" : "Couldn't get the lists. Try again later.", !ok); fill(); } })),
    el("h2", { textContent: "Ads are allowed on" }),
    ...(s.off.length ? s.off.map(h => el("div", { className: "row" }, el("span", { className: "t" }, el("b", { textContent: h })), icon("x", `Block ads on ${h} again`, () => api.setAds("block", h)))) : [el("p", { className: "hint", textContent: "No websites. To allow ads on one, open it and click the shield in the address bar." })]),
    el("p", { className: "hint", style: "margin-top:22px", textContent: "Uses the EasyList and EasyPrivacy lists." }));
}
function open(k) {
  if (!NAMES[k]) k = "bookmarks";
  at = k; q = ""; n = 200; say(); document.title = NAMES[k]; $("h1").textContent = NAMES[k];
  document.querySelectorAll("nav button").forEach(b => b.dataset.k === k ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  if (k === "ads") { $("#in").replaceChildren(); return fill(); }
  let wait; const s = el("input", { type: "search", placeholder: `Search ${NAMES[k].toLowerCase()}`, oninput: () => { clearTimeout(wait); wait = setTimeout(() => { q = s.value; n = 200; fill(); }, 120); } }); s.ariaLabel = s.placeholder;
  const extra = k === "bookmarks" ? [el("button", { className: "btn", type: "button", textContent: "Import", title: "Bring in a bookmarks file from another browser", onclick: async () => { const r = await api.act("import"); if (r) say(r); } })]
    : [el("button", { className: "btn", type: "button", textContent: k === "history" ? "Clear history" : "Clear list", title: k === "history" ? "" : "The files themselves stay on your computer", onclick: () => api.clear(k) })];
  const keep = k === "history" ? [el("label", { className: "set" }, el("span", {}, el("b", { textContent: "Save history" }), el("p", { textContent: "Kept only on this computer." })), Object.assign(el("input", { type: "checkbox", className: "sw", id: "keep", onchange: e => api.keep(e.target.checked) })))] : [];
  $("#in").replaceChildren(el("div", { className: "top" }, s, ...extra), ...keep, el("div", { id: "list" }));
  if (k === "history") api.keep().then(v => $("#keep") && ($("#keep").checked = v));
  fill();
}
$("nav").append(...Object.keys(NAMES).map(k => { const b = el("button", { type: "button", onclick: () => { location.hash = k; } }, svg(ICON[k]), NAMES[k]); b.dataset.k = k; return b; }));
addEventListener("hashchange", () => open(location.hash.slice(1)));
const dress = s => { document.documentElement.classList.toggle("glassy", s.glass); Style.apply(s.style); };
api.look().then(dress); api.onLook(dress); api.onChange(k => (k === at) && fill());
open(location.hash.slice(1));
