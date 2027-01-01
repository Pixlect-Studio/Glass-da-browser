// Paste or drop a picture to make it the background.
window.takePictures = send => {
  const pick = async (dt, e) => {
    const f = [...(dt?.files || [])].find(x => x.type.startsWith("image/"));
    if (f) { e.preventDefault(); send(new Uint8Array(await f.arrayBuffer())); return true; }
  };
  addEventListener("paste", e => { pick(e.clipboardData, e); });
  const tip = document.createElement("div");
  tip.id = "tip"; tip.textContent = "Drop your picture here"; tip.hidden = true;
  document.body.append(tip);
  const ok = e => [...e.dataTransfer.types].some(t => t === "Files" || t === "text/uri-list");
  let t;
  addEventListener("dragover", e => { if (!ok(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; tip.hidden = false; clearTimeout(t); t = setTimeout(() => tip.hidden = true, 250); });
  addEventListener("drop", async e => {
    tip.hidden = true;
    if (!ok(e)) return;
    e.preventDefault();
    const html = e.dataTransfer.getData("text/html"), link = e.dataTransfer.getData("text/uri-list").split(/\r?\n/).find(l => l && l[0] !== "#");
    if (await pick(e.dataTransfer, e)) return;
    const src = html && new DOMParser().parseFromString(html, "text/html").querySelector("img")?.src;
    if (src || link) send(src || link);
  });
};
