// Desktop (Electron) test: SQLite persistence across restarts + silent LAN ESC/POS printing. Run: xvfb-run -a node tests/electron.test.js
const { _electron: electron } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os'), net = require('net');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '  ✔ ' : '  ✘ ') + m); };
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'azpos-'));
const jobs = []; const srv = net.createServer(s => { const ch = []; s.on('data', d => ch.push(d)); s.on('end', () => jobs.push(Buffer.concat(ch))); }).listen(0);
const port = srv.address().port;
async function launch() {
  const app = await electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', path.join(__dirname, '..')], env: { ...process.env, AZPOS_DATA_DIR: dataDir } });
  const p = await app.firstWindow(); await p.waitForSelector('#splash', { state: 'detached', timeout: 20000 }); await p.waitForSelector('.ub', { timeout: 20000 }); return { app, p };
}
(async () => {
  console.log('1) تشغيل نسخة الديسكتوب لأول مرة');
  let { app, p } = await launch(); const ev = (f, a) => p.evaluate(f, a); const w = ms => p.waitForTimeout(ms || 200);
  const pin = async d => { for (const k of d) await p.keyboard.press(k); await w(400); };
  ok(await ev(() => IS_NATIVE), 'يعمل كتطبيق ديسكتوب (Native)');
  ok(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen()), 'البرنامج بيفتح ملء الشاشة');
  ok(fs.existsSync(path.join(dataDir, 'azpos.db')), 'ملف قاعدة البيانات azpos.db اتعمل');
  await p.click('.ub:has-text("المدير")'); await pin('1234'); await p.fill('#opcash', '300'); await p.click('text=فتح جلسة جديدة'); await w();
  await ev(async () => { const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#f80'; x.fillRect(0, 0, 200, 200); const u = c.toDataURL('image/jpeg'); await Store.putFile('pimg', u); FILES.pimg = u; prod(4).image = 'pimg'; ui.cat = '2'; go('pos'); }); await w(300);
  ok(await ev(() => { const i = document.querySelector('#p4 .pimg img').getBoundingClientRect(); return i.width > 80 && i.height > 50; }), 'صورة المنتج ظاهرة في نسخة الديسكتوب (Electron)');
  await ev(() => { prod(4).image = ''; ui.cat = null; lockScreen(); });
  const upd = await ev(() => azposNative.checkUpdate()); ok(upd && upd.current === require('../package.json').version, 'التحقق من التحديثات شغال (الإصدار الحالي ' + (upd && upd.current) + ')');
  const info = await ev(() => azposNative.info()); ok(info.dbFile.startsWith(dataDir), 'مسار قاعدة البيانات صحيح');
  await p.click('.ub:has-text("المدير")'); await pin('1234');
  console.log('2) طابعة شبكة (ESC/POS) وطباعة صامتة');
  await ev(port => { S.printers.push({ id: 'p1', name: 'كاشير LAN', role: 'cashier', conn: 'lan', ip: '127.0.0.1', port, paper: 80, copies: 1, cats: [], types: [], active: true },
    { id: 'p2', name: 'مطبخ LAN', role: 'kitchen', conn: 'lan', ip: '127.0.0.1', port, paper: 58, copies: 1, cats: [], types: [], active: true }); persist('printers'); return flush(); }, port);
  await ev(() => { ui.nextType = 2; go('pos'); }); await p.click('.ctile:has-text("مشروبات")'); await p.click('#p7'); await w();
  await p.keyboard.press('F4'); await w(2500);
  ok(jobs.length >= 1, 'تذكرة المطبخ وصلت لطابعة الشبكة');
  await p.keyboard.press('F2'); await w(); await p.click('#validate'); await w(3000);
  const last = jobs[jobs.length - 1] || Buffer.alloc(0); if (process.env.DUMP) fs.writeFileSync(process.env.DUMP, last);
  ok(jobs.length >= 2, 'إيصال الكاشير اتطبع صامت (بدون نافذة)');
  ok(last.slice(0, 2).toString('hex') === '1b40' && last.includes(Buffer.from([0x1d, 0x76, 0x30])), 'البيانات ESC/POS صورة نقطية (تدعم العربي)');
  ok(last.includes(Buffer.from([0x1d, 0x56, 0x42])), 'أمر قص الورق موجود');
  ok(last.includes(Buffer.from([0x1b, 0x70, 0x00])), 'أمر فتح الدرج مع الدفع النقدي');
  ok(await ev(() => S.printJobs.every(j => j.status === 'ok')), 'سجل الطباعة: كل المهام نجحت');
  await ev(() => { S.printers[0].ip = '127.0.0.1'; S.printers[0].port = 1; persist('printers', S.printers[0]); });
  await ev(() => printReceipt(S.orders[0], { copy: true })); await w(1500);
  ok(await ev(() => S.printJobs[0].status === 'failed'), 'فشل الطابعة يظهر في السجل وقابل لإعادة المحاولة');
  const products = await ev(() => S.products.length), no = await ev(() => S.orders[0].no);
  await ev(() => flush()); await app.close();
  console.log('3) إعادة التشغيل — البيانات محفوظة في قاعدة البيانات');
  ({ app, p } = await launch());
  ok(await p.evaluate(() => S.orders.length) === 1 && await p.evaluate(() => S.orders[0].no) === no, 'الطلب محفوظ بعد قفل البرنامج وفتحه');
  ok(await p.evaluate(() => S.products.length) === products && await p.evaluate(() => !!curSession()), 'المنتجات والجلسة المفتوحة محفوظة');
  ok(await p.evaluate(() => prod(7).stock) === 59, 'رصيد المخزون محفوظ (60→59)');
  ok(fs.existsSync(path.join(dataDir, 'backups')), 'نسخة احتياطية تلقائية يومية');
  await app.close(); srv.close();
  console.log(`\nالنتيجة: ${pass} نجح، ${fail} فشل`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
