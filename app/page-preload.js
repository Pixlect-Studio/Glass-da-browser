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
