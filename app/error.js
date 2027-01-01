const q = new URLSearchParams(location.search), u = q.get("url") || "", d = q.get("desc") || "", code = +q.get("code"), $ = i => document.getElementById(i);
let host = u; try { host = new URL(u).hostname; } catch {}
const [h, p] = code === -106 ? ["You're offline", "Check your internet connection, then try again."]
  : code === -105 ? [`Can't find ${host}`, "Check the address for typos."]
  : code <= -200 && code > -300 ? [`${host} isn't secure`, "The site's security certificate has a problem, so the page was blocked to protect you."]
  : code === 0 ? ["This page crashed", "Reloading usually fixes it."] : [`Can't open ${host}`, "The site didn't respond properly. Try again in a moment."];
$("h").textContent = h; $("p").textContent = p; $("u").textContent = code ? d : "";
if (/^https?:/.test(u)) $("r").href = u; else $("r").remove();
