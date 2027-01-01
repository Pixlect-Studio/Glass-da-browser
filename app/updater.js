// Looks at the latest GitHub release, downloads it, checks it, and offers a restart.
const { app, net } = require("electron");
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { spawn } = require("child_process");
const NAME = "Liquid-Browser-Setup.exe";
let repo, toast, ready = "", busy = false;
const newer = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const offer = v => toast({ text: `Version ${v} is ready`, update: true, stay: true });
async function check(loud) {
  if (busy) return;
  busy = true;
  try {
    if (ready) return offer(ready.v);
    const r = await net.fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { Accept: "application/vnd.github+json" }, credentials: "omit", cache: "no-store" });
    if (r.status === 404) { if (loud) toast({ text: "No updates have been published yet" }); return; }
    if (!r.ok) throw 0;
    const rel = await r.json(), v = (/^v?(\d+\.\d+\.\d+)$/.exec(rel.tag_name || "") || [])[1];
    if (!v || !newer(v, app.getVersion())) { if (loud) toast({ text: "You have the newest version" }); return; }
    const a = (rel.assets || []).find(x => x.name === NAME), sum = a && (/^sha256:([\da-f]{64})$/i.exec(a.digest || "") || [])[1];
    if (!sum || !new RegExp(`^https://github\\.com/${repo.split("/")[0]}/[\\w.-]+/releases/download/`).test(a.browser_download_url)) throw 0;
    if (process.platform !== "win32") return;
    if (loud) toast({ text: `Downloading version ${v}…`, stay: true });
    const f = await net.fetch(a.browser_download_url, { credentials: "omit" });
    if (!f.ok) throw 0;
    const data = Buffer.from(await f.arrayBuffer());
    if (crypto.createHash("sha256").update(data).digest("hex") !== sum.toLowerCase()) throw 0;
    const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "glass-update-")), file = path.join(dir, NAME);
    fs.writeFileSync(file, data);
    ready = { v, file };
    offer(v);
  } catch { if (loud) toast({ text: "Couldn't check for updates. Try again later." }); }
  finally { busy = false; }
}
function install() {
  if (!ready) return;
  // Runs quietly: replaces the old version, then opens the new one.
  const p = spawn(ready.file, ["/S"], { detached: true, stdio: "ignore" });
  p.on("error", () => toast({ text: "Couldn't start the update" }));
  p.on("spawn", () => { p.unref(); app.quit(); });
}
function start(o) {
  ({ repo, toast } = o);
  if (!app.isPackaged) return;
  setTimeout(check, 8000);
  setInterval(check, 4 * 3600e3);
}
module.exports = { start, check, install, newer };
