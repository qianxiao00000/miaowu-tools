const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('miaowuWindow', {
  minimize: () => ipcRenderer.send('window:minimize'),
  toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  close: () => ipcRenderer.send('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  onMaximizedChange: (callback) => {
    const listener = (_event, maximized) => callback(Boolean(maximized));
    ipcRenderer.on('window:maximized-changed', listener);
    return () => ipcRenderer.removeListener('window:maximized-changed', listener);
  },
  isAlwaysOnTop: () => ipcRenderer.invoke('window:is-always-on-top'),
  setAlwaysOnTop: (flag) => ipcRenderer.invoke('window:set-always-on-top', Boolean(flag))
});

contextBridge.exposeInMainWorld('miaowuDoc', {
  htmlToPdf: (html, options) => ipcRenderer.invoke('doc:html-to-pdf', html, options)
});

contextBridge.exposeInMainWorld('miaowuFiles', {
  saveFile: (filename, bytes, defaultDir) =>
    ipcRenderer.invoke('file:save', { filename, bytes, defaultDir }),
  pickFolder: () => ipcRenderer.invoke('file:pick-folder'),
  showInFolder: (filePath) => ipcRenderer.invoke('file:show-in-folder', filePath),
  batchRename: (items) => ipcRenderer.invoke('file:batch-rename', items),
  getPathForFile: (file) => {
    try {
      return webUtils && typeof webUtils.getPathForFile === 'function'
        ? webUtils.getPathForFile(file)
        : '';
    } catch {
      return '';
    }
  }
});
