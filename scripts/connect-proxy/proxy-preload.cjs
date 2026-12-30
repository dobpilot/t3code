if (process.isMainFrame && location.protocol === "t3code:" && location.host === "app") {
  electron.contextBridge.exposeInMainWorld("t3Proxy", {
    get: () => electron.ipcRenderer.invoke("t3:proxy-settings", "get"),
    save: (value) => electron.ipcRenderer.invoke("t3:proxy-settings", "save", value),
    check: (value) => electron.ipcRenderer.invoke("t3:proxy-settings", "check", value),
  });
}
