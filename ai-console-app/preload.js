const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('zorkSecrets', {
  has: () => ipcRenderer.invoke('secrets:has'),
  set: (value) => ipcRenderer.invoke('secrets:set', value),
  clear: () => ipcRenderer.invoke('secrets:clear'),
});
