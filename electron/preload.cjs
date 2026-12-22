const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('__TOKEN_FACTORY_DESKTOP__', {
  platform: process.platform,
  db: {
    listExports: () => ipcRenderer.invoke('db:list-exports'),
    addExport: (record) => ipcRenderer.invoke('db:add-export', record),
    deleteExport: (id) => ipcRenderer.invoke('db:delete-export', id),
    clearExports: () => ipcRenderer.invoke('db:clear-exports'),
  },
  llm: {
    proxyRequest: (req) => ipcRenderer.invoke('llm:proxy-request', req),
  },
});

contextBridge.exposeInMainWorld('tokenFactoryDesktop', {
  platform: process.platform,
  installUpdate: (remote) => {
    const isMac = process.platform === 'darwin';
    const targetUrl =
      (isMac ? remote && remote.macDmgUrl : remote && remote.windowsExeUrl) ||
      (remote && remote.webUrl) ||
      '';
    if (targetUrl) {
      return ipcRenderer.invoke('desktop:open-external', targetUrl);
    }
    return Promise.resolve();
  },
});
