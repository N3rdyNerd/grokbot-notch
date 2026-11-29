const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("grokbotNotchHost", {
  postMessage(payload) {
    ipcRenderer.send("notch-host", payload);
  },
  dragHold() {
    ipcRenderer.send("notch-drag-start");
  },
  dragEnd() {
    ipcRenderer.send("notch-drag-end");
  },
  getSettings() {
    return ipcRenderer.invoke("settings-get");
  },
  setSettings(patch) {
    return ipcRenderer.invoke("settings-set", patch);
  },
  setHotkeysSuspended(suspended) {
    return ipcRenderer.invoke("hotkeys-suspended", Boolean(suspended));
  },
  onSettings(callback) {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, settings) => callback(settings);
    ipcRenderer.on("settings-changed", listener);
    return () => ipcRenderer.removeListener("settings-changed", listener);
  }
});
