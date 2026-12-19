// AZPOS desktop shell (Electron). Works fully offline; data lives in one SQLite file.
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const { Store } = require('./db');
let autoUpdater = null; try { ({ autoUpdater } = require('electron-updater')); } catch (e) {}
const { rasterFromBitmap, sendRaw, FEED_CUT, DRAWER } = require('./escpos');

if (!app.requestSingleInstanceLock()) app.quit();
// POS PCs often have old/weak GPUs that corrupt images (colored noise). Software rendering is stable and fast enough for this UI.
app.disableHardwareAcceleration();

// Data folder: portable build → next to the exe; installed → per-user AppData (survives updates/uninstall)
function dataDir() {
  if (process.env.AZPOS_DATA_DIR) return process.env.AZPOS_DATA_DIR;
  if (process.env.PORTABLE_EXECUTABLE_DIR) return path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'AZPOS-data');
  if (!app.isPackaged) return path.join(__dirname, '..', 'data');
  return path.join(app.getPath('userData'), 'data');
}
const DB_FILE = () => path.join(dataDir(), 'azpos.db');
let store, win;

function createWindow() {
  win = new BrowserWindow({
    width: 1366, height: 850, minWidth: 1000, minHeight: 640, show: false, backgroundColor: '#14318f',
    title: 'AZPOS', icon: path.join(__dirname, '..', 'build', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  win.once('ready-to-show', () => { win.setFullScreen(true); win.show(); }); // opens full screen; F11 toggles
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (i.control && i.shift && i.key.toLowerCase() === 'i') win.webContents.toggleDevTools();
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  store = new Store(DB_FILE());
  createWindow();
});
app.on('window-all-closed', () => { store && store.close(); app.quit(); });

/* ---------- database IPC ---------- */
ipcMain.handle('db:load', () => store.loadAll());
ipcMain.handle('db:apply', (_e, ops) => store.apply(ops));
ipcMain.handle('file:put', (_e, id, dataURL) => store.putFile(id, dataURL));
ipcMain.handle('file:del', (_e, id) => store.delFile(id));
ipcMain.handle('sys:info', () => ({ version: app.getVersion(), dataDir: dataDir(), dbFile: DB_FILE(), platform: process.platform }));
ipcMain.handle('sys:openData', () => shell.openPath(dataDir()));
ipcMain.handle('db:backup', async () => {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const r = await dialog.showSaveDialog(win, { title: 'حفظ نسخة احتياطية', defaultPath: `AZPOS-backup-${stamp}.db`, filters: [{ name: 'AZPOS DB', extensions: ['db'] }] });
  if (r.canceled) return null;
  await store.backup(r.filePath);
  return r.filePath;
});
ipcMain.handle('db:autobackup', async () => { // daily automatic copy kept for 14 days
  const dir = path.join(dataDir(), 'backups'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `azpos-${new Date().toISOString().slice(0, 10)}.db`);
  if (!fs.existsSync(f)) await store.backup(f);
  fs.readdirSync(dir).sort().slice(0, -14).forEach(x => fs.unlinkSync(path.join(dir, x)));
  return f;
});
ipcMain.handle('db:restore', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'استعادة نسخة احتياطية', filters: [{ name: 'AZPOS DB', extensions: ['db'] }], properties: ['openFile'] });
  if (r.canceled) return null;
  const src = r.filePaths[0];
  const probe = new (require('better-sqlite3'))(src, { readonly: true });
  const ok = probe.prepare("SELECT name FROM sqlite_master WHERE name='docs'").get(); probe.close();
  if (!ok) throw new Error('الملف ليس نسخة AZPOS صالحة');
  await store.backup(path.join(dataDir(), `before-restore-${Date.now()}.db`));
  store.close();
  for (const ext of ['', '-wal', '-shm']) { try { fs.unlinkSync(DB_FILE() + ext); } catch (e) {} }
  fs.copyFileSync(src, DB_FILE());
  app.relaunch(); app.exit(0);
});

/* ---------- printing ---------- */
ipcMain.handle('print:list', async () => (await win.webContents.getPrintersAsync()).map(p => ({ name: p.name, isDefault: p.isDefault })));

async function renderHidden(html, widthPx, zoom = 1) {
  const w = new BrowserWindow({ show: false, width: widthPx, height: 400, useContentSize: true, webPreferences: { offscreen: true } });
  await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  if (zoom !== 1) { w.webContents.setZoomFactor(zoom); await new Promise(r => setTimeout(r, 120)); }
  await w.webContents.executeJavaScript('document.fonts.ready.then(()=>1)');
  const h = Math.ceil(await w.webContents.executeJavaScript('document.documentElement.scrollHeight') * zoom);
  w.setContentSize(widthPx, h);
  await new Promise(r => setTimeout(r, 150));
  return { w, h };
}
async function printJob({ html, printer, drawer }) {
  const paper = +printer.paper || 80;
  if (printer.conn === 'lan') {
    const width = paper === 58 ? 384 : 576;
    const { w, h } = await renderHidden(html, width, width / (paper === 58 ? 212 : 290)); // scale 54/74mm layout to full printer dots
    try {
      let img = await w.webContents.capturePage({ x: 0, y: 0, width, height: h });
      if (img.getSize().width !== width) img = img.resize({ width });
      const sz = img.getSize();
      const bytes = rasterFromBitmap(img.toBitmap(), sz.width, sz.height);
      const parts = [];
      for (let c = 0; c < (+printer.copies || 1); c++) parts.push(bytes, FEED_CUT);
      if (drawer) parts.push(DRAWER);
      await sendRaw(printer.ip, +printer.port || 9100, Buffer.concat(parts));
    } finally { w.destroy(); }
    return true;
  }
  // Windows-installed printer (USB / network driver): silent print, no dialog
  const { w, h } = await renderHidden(html, paper === 58 ? 220 : 302);
  try {
    await new Promise((resolve, reject) => w.webContents.print({
      silent: true, deviceName: printer.device || '', printBackground: true, copies: +printer.copies || 1,
      margins: { marginType: 'none' }, pageSize: { width: paper * 1000, height: Math.max(50000, Math.ceil(h * 25.4 / 96 * 1000) + 5000) },
    }, (ok, err) => ok ? resolve() : reject(new Error(err || 'فشل الطباعة'))));
  } finally { w.destroy(); }
  return true;
}
ipcMain.handle('print:job', async (_e, job) => {
  try { await printJob(job); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('print:drawer', async (_e, printer) => {
  try {
    if (printer.conn !== 'lan') throw new Error('فتح الدرج يحتاج طابعة شبكة (LAN) — أو فعّل فتح الدرج من تعريف الطابعة في الويندوز');
    await sendRaw(printer.ip, +printer.port || 9100, DRAWER); return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
});

/* ---------- updates (GitHub Releases). Only builds published with "[publish]" reach customers ---------- */
const isPortable = !!process.env.PORTABLE_EXECUTABLE_DIR;
if (autoUpdater) {
  autoUpdater.autoDownload = false; autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('download-progress', p => win && win.webContents.send('upd:progress', Math.round(p.percent)));
  autoUpdater.on('update-downloaded', () => win && win.webContents.send('upd:ready'));
  autoUpdater.on('error', e => win && win.webContents.send('upd:error', String(e && e.message || e)));
}
ipcMain.handle('upd:check', async () => {
  if (!app.isPackaged || !autoUpdater) return { available: false, current: app.getVersion(), dev: true };
  try {
    const r = await autoUpdater.checkForUpdates(); const info = r && r.updateInfo;
    const available = !!(r && (r.isUpdateAvailable ?? (info && info.version !== app.getVersion())));
    const notes = info && (Array.isArray(info.releaseNotes) ? info.releaseNotes.map(n => n.note).join('\n') : info.releaseNotes) || '';
    return { available, version: info && info.version, notes: String(notes).replace(/<[^>]+>/g, ''), current: app.getVersion(), portable: isPortable };
  } catch (e) { return { available: false, error: e.message, current: app.getVersion() }; }
});
ipcMain.handle('upd:download', async () => { if (isPortable) { shell.openExternal('https://github.com/amr-101/azpos/releases/latest'); return 'portable'; } await autoUpdater.downloadUpdate(); return true; });
ipcMain.handle('upd:install', () => { store && store.close(); autoUpdater.quitAndInstall(false, true); });
