const { contextBridge, ipcRenderer } = require('electron');

// Strict, sandboxed bridge for seamless in-place desktop auto-updates
contextBridge.exposeInMainWorld('rssUpdater', {
  getVersion: () => ipcRenderer.invoke('rss-updater:get-version'),
  checkForUpdates: () => ipcRenderer.invoke('rss-updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('rss-updater:download'),
  installUpdate: () => ipcRenderer.invoke('rss-updater:install'),
  onUpdateStatus: (listener) => {
    if (typeof listener !== 'function') return () => {};
    const wrapped = (_event, payload) => listener(payload);
    ipcRenderer.on('rss-updater:status', wrapped);
    return () => ipcRenderer.removeListener('rss-updater:status', wrapped);
  },
});

// Minimal, explicit bridge for the Save & Exit handshake.
contextBridge.exposeInMainWorld('rssDesktop', {
  onCloseRequested: (listener) => {
    if (typeof listener !== 'function') return () => {};
    const wrapped = () => listener();
    ipcRenderer.on('rss-window:close-requested', wrapped);
    return () => ipcRenderer.removeListener('rss-window:close-requested', wrapped);
  },
  confirmClose: () => ipcRenderer.send('rss-window:confirm-close'),
});
