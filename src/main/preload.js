const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Window controls
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),

  // Mouse Hook
  hook: {
    start: () => ipcRenderer.invoke('hook:start'),
    stop: () => ipcRenderer.invoke('hook:stop'),
    status: () => ipcRenderer.invoke('hook:status'),
    setMappings: (mappings) => ipcRenderer.invoke('hook:setMappings', mappings),
    onStatusChanged: (callback) => ipcRenderer.on('hook:status-changed', (_event, isActive) => callback(isActive)),
  },

  // Profile Manager
  profile: {
    list: () => ipcRenderer.invoke('profile:list'),
    load: (name) => ipcRenderer.invoke('profile:load', name),
    save: (name, mappings) => ipcRenderer.invoke('profile:save', name, mappings),
    delete: (name) => ipcRenderer.invoke('profile:delete', name),
    getActive: () => ipcRenderer.invoke('profile:getActive'),
    setActive: (name) => ipcRenderer.invoke('profile:setActive', name),
  },

  // Bluetooth
  bluetooth: {
    list: () => ipcRenderer.invoke('bluetooth:list'),
    refresh: () => ipcRenderer.invoke('bluetooth:refresh'),
    openSettings: () => ipcRenderer.invoke('bluetooth:openSettings'),
  },
});
