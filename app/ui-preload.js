const { contextBridge, ipcRenderer } = require("electron");
const ALLOW = ["state", "focus-url", "find-open", "find-close", "found", "toast", "wall-src", "pos", "icons"];
contextBridge.exposeInMainWorld("glass", {
  cmd: (n, a) => ipcRenderer.send("cmd", n, a),
  on: (n, f) => ALLOW.includes(n) && ipcRenderer.on(n, (_, d) => f(d))
});
