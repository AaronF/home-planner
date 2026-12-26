// The page's only way into the Mac app: reading and writing the chosen plans folder, and reading other
// project folders (see folder.js).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('homePlannerApp', {
  folderInfo: () => ipcRenderer.sendSync('folder-info'),
  read: name => ipcRenderer.sendSync('folder-read', name),
  write: (name, text) => ipcRenderer.sendSync('folder-write', name, text),
  readBin: name => ipcRenderer.invoke('folder-read-bin', name),
  writeBin: (name, data) => ipcRenderer.invoke('folder-write-bin', name, data),
  choose: () => ipcRenderer.invoke('folder-choose'),
  setFolder: dir => ipcRenderer.sendSync('folder-set', dir),
  onChange: fn => ipcRenderer.on('folder-changed', (e, names) => fn(names)),
  newFolder: (name, parent) => ipcRenderer.invoke('folder-new', name, parent),
  readFrom: (dir, name) => ipcRenderer.sendSync('project-read', dir, name),
  theme: to => ipcRenderer.send('theme', to),
  onSettings: fn => ipcRenderer.on('settings', () => fn()),
  readBinFrom: (dir, name) => ipcRenderer.invoke('project-read-bin', dir, name),
});
