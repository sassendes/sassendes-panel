const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  tweak: (name) => ipcRenderer.invoke(`tweak:${name}`),
  nuke: (name) => ipcRenderer.invoke(`nuke:${name}`),
  oneclick: () => ipcRenderer.invoke('tweak:oneclick'),
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    maximize: () => ipcRenderer.send('window:maximize'),
    close: () => ipcRenderer.send('window:close'),
  },
});
