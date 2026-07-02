const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  lookup: (word) => ipcRenderer.invoke("lookup", word),
  close: () => ipcRenderer.send("close-window"),
  togglePin: (pinned) => ipcRenderer.send("toggle-pin", pinned),
});
