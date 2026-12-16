const { contextBridge, ipcRenderer } = require('electron');

/**
 * Read-only OS facts for the preview app. The main process collects them;
 * this bridge only forwards the request. No writes, no process control.
 */
contextBridge.exposeInMainWorld('syspilotNative', {
  getSystemInfo: () => ipcRenderer.sendSync('syspilot:system-info'),
});
