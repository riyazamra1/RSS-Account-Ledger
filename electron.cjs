const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const http = require('http');

let mainWindow = null;
let serverProcess = null;
let autoUpdater = null;
let allowWindowClose = false;

try {
  ({ autoUpdater } = require('electron-updater'));
} catch {
  autoUpdater = null;
}

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('rss-updater:status', payload);
  }
}

function setupAutoUpdater() {
  if (!autoUpdater) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    sendUpdateStatus({
      status: 'checking',
      message: 'Checking for new RSS Account Ledger release...',
    });
  });

  autoUpdater.on('update-available', (info) => {
    sendUpdateStatus({
      status: 'available',
      version: info && info.version ? String(info.version) : undefined,
      releaseNotes:
        info && typeof info.releaseNotes === 'string' ? info.releaseNotes : undefined,
      message: `New version v${info && info.version ? info.version : ''} found. Downloading in background...`,
    });
  });

  autoUpdater.on('update-not-available', (info) => {
    sendUpdateStatus({
      status: 'up-to-date',
      version: info && info.version ? String(info.version) : app.getVersion(),
      message: `RSS Account Ledger v${app.getVersion()} is up to date.`,
    });
  });

  autoUpdater.on('download-progress', (progressObj) => {
    const pct = progressObj && typeof progressObj.percent === 'number' ? progressObj.percent : 0;
    sendUpdateStatus({
      status: 'downloading',
      percent: pct,
      message: `Downloading update (${Math.round(pct)}%)...`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    sendUpdateStatus({
      status: 'downloaded',
      version: info && info.version ? String(info.version) : undefined,
      percent: 100,
      message: `Version v${info && info.version ? info.version : ''} downloaded. Click Update & Restart Now (no uninstall needed).`,
    });
  });

  autoUpdater.on('error', () => {
    sendUpdateStatus({
      status: 'up-to-date',
      version: app.getVersion(),
      message: `Running offline on RSS Account Ledger v${app.getVersion()}.`,
    });
  });

  ipcMain.handle('rss-updater:get-version', () => app.getVersion());

  ipcMain.handle('rss-updater:check', async () => {
    if (!app.isPackaged) {
      return {
        ok: false,
        message: `Running RSS Account Ledger v${app.getVersion()} (dev build). Packaged installers auto-update seamlessly.`,
      };
    }
    try {
      await autoUpdater.checkForUpdates();
      return { ok: true };
    } catch {
      return {
        ok: false,
        message: `Offline or update feed unavailable — running v${app.getVersion()}.`,
      };
    }
  });

  ipcMain.handle('rss-updater:download', async () => {
    if (!app.isPackaged) return { ok: false };
    try {
      await autoUpdater.downloadUpdate();
      return { ok: true };
    } catch {
      return { ok: false, message: 'Failed to download update.' };
    }
  });

  ipcMain.handle('rss-updater:install', () => {
    if (app.isPackaged) {
      // Seamless in-place update without uninstall/reinstall; keeps userData intact
      autoUpdater.quitAndInstall(false, true);
    }
  });
}

function checkServerReady(callback) {
  const req = http.get('http://127.0.0.1:3000/api/health', (res) => {
    if (res.statusCode === 200 || res.statusCode === 404) {
      callback();
    } else {
      setTimeout(() => checkServerReady(callback), 500);
    }
  });
  req.on('error', () => {
    setTimeout(() => checkServerReady(callback), 500);
  });
}

function startServer() {
  const bundledServer = path.join(__dirname, 'dist-electron', 'server.cjs');
  if (fs.existsSync(bundledServer)) {
    process.env.PORT = process.env.PORT || '3000';
    process.env.NODE_ENV = 'production';
    process.env.RSS_APP_ROOT = __dirname;
    require(bundledServer);
    return;
  }

  const serverScript = path.join(__dirname, 'server.ts');
  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  serverProcess = spawn(npxCmd, ['tsx', serverScript], {
    cwd: __dirname,
    stdio: 'inherit',
    env: { ...process.env, PORT: '3000', NODE_ENV: 'production', RSS_APP_ROOT: __dirname },
  });
}

ipcMain.on('rss-window:confirm-close', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  allowWindowClose = true;
  mainWindow.close();
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    title: 'RSS Account Ledger',
    icon: path.join(__dirname, 'public', 'assets', 'rss_account_ledger_logo_only.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  checkServerReady(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.loadURL('http://127.0.0.1:3000');
    }
  });

  mainWindow.on('close', (event) => {
    if (allowWindowClose) {
      allowWindowClose = false;
      return;
    }
    event.preventDefault();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('rss-window:close-requested');
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  setupAutoUpdater();
  startServer();
  createWindow();

  if (autoUpdater && app.isPackaged) {
    setTimeout(() => {
      autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    }, 4000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (serverProcess) {
    try {
      serverProcess.kill();
    } catch {
      // ignore
    }
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
