const { contextBridge, ipcRenderer } = require("electron");
if (location.protocol === "glass:" && location.hostname === "home") contextBridge.exposeInMainWorld("home", {
  get: () => ipcRenderer.invoke("home-get"),
  set: (k, v) => ipcRenderer.send("home-set", k, v),
  apps: () => ipcRenderer.invoke("home-apps"),
  site: v => ipcRenderer.invoke("home-site", v),
  wall: () => ipcRenderer.invoke("home-wall"),
  onWall: f => ipcRenderer.on("wall", () => f()),
  onTour: f => ipcRenderer.on("tour", () => f()),
  onCustomize: f => ipcRenderer.on("customize", () => f()),
  onApps: f => ipcRenderer.on("apps", () => f()),
  onPos: f => ipcRenderer.on("pos", (_, p) => f(p)),
  on: f => ipcRenderer.on("home", (_, s) => f(s))
});
if (location.protocol === "glass:" && location.hostname === "library") contextBridge.exposeInMainWorld("library", {
  list: (k, q, n) => ipcRenderer.invoke("lib", "list", k, q, n), act: (k, id) => ipcRenderer.invoke("lib", "act", k, id), rename: (id, t) => ipcRenderer.invoke("lib", "rename", id, t),
  clear: k => ipcRenderer.invoke("lib", "clear", k), keep: v => ipcRenderer.invoke("lib", "keep", v), look: () => ipcRenderer.invoke("lib", "look"),
  ads: () => ipcRenderer.invoke("lib", "ads"), setAds: (k, v) => ipcRenderer.invoke("lib", "setAds", k, v),
  onLook: f => ipcRenderer.on("look", (_, s) => f(s)), onChange: f => ipcRenderer.on("changed", (_, k) => f(k))
});
