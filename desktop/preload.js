const {contextBridge, ipcRenderer: ipc} = require('electron');
contextBridge.exposeInMainWorld('kwDesktop', {
  ports: () => ipc.invoke('ports'), save: (name, text) => ipc.invoke('save', name, text),
  open: (id, cfg) => ipc.send('open', id, cfg), write: (id, bytes) => ipc.send('write', id, bytes), close: id => ipc.send('close', id),
  record: bytes => ipc.send('record', bytes), logs: () => ipc.send('logs'),
  onLink: cb => ipc.on('link', (_e, id, type, data) => cb(id, type, data)),
});
