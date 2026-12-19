const { contextBridge, ipcRenderer } = require('electron');
const call = (ch, ...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld('azposNative', {
  load: () => call('db:load'),
  apply: ops => call('db:apply', ops),
  putFile: (id, dataURL) => call('file:put', id, dataURL),
  delFile: id => call('file:del', id),
  info: () => call('sys:info'),
  openData: () => call('sys:openData'),
  backup: () => call('db:backup'),
  autoBackup: () => call('db:autobackup'),
  restore: () => call('db:restore'),
  printers: () => call('print:list'),
  print: job => call('print:job', job),
  drawer: printer => call('print:drawer', printer),
  checkUpdate: () => call('upd:check'),
  downloadUpdate: () => call('upd:download'),
  installUpdate: () => call('upd:install'),
  onUpdate: (ev, cb) => ipcRenderer.on('upd:' + ev, (_e, v) => cb(v)),
});
