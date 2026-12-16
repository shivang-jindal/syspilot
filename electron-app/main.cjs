const { app, BrowserWindow, ipcMain } = require('electron');
const os = require('node:os');
const path = require('node:path');

const DEV_URL = process.env.SYSPILOT_URL || 'http://127.0.0.1:1420/?previewAuth=1';
// SYSPILOT_FORCE_PACKAGED lets a dev run exercise the packaged file-loading
// path without building an installer.
const useDevServer = !app.isPackaged && !process.env.SYSPILOT_FORCE_PACKAGED;

function systemInfo() {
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
}

// Synchronous so the renderer's spec snapshot is available before first paint.
ipcMain.on('syspilot:system-info', (event) => {
  event.returnValue = systemInfo();
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    backgroundColor: '#000000',
    title: 'SysPilot Preview',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  if (useDevServer) {
    win.loadURL(DEV_URL);
  } else {
    win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
