const { contextBridge } = require('electron');
const os = require('node:os');

/**
 * Read-only OS facts for the preview app. No privileged operations, no writes,
 * no process control. The full native command set lives in the Tauri backend.
 */
contextBridge.exposeInMainWorld('syspilotNative', {
  getSystemInfo() {
    const cpus = os.cpus();
    return {
      hostname: os.hostname(),
      platform: os.platform(),
      release: os.release(),
      arch: os.arch(),
      cpuModel: cpus[0]?.model || 'Unknown CPU',
      logicalCores: cpus.length,
      totalMemoryBytes: os.totalmem(),
      freeMemoryBytes: os.freemem(),
      uptimeSeconds: os.uptime(),
    };
  },
});
