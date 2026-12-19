// SQLite store unit test. Run under Electron's Node (native module is built for Electron): npm run test:db
const { Store } = require('../electron/db'); const fs = require('fs'), os = require('os'), path = require('path');
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '  ✔ ' : '  ✘ ') + m); };
const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'azdb-')), 'azpos.db');
let s = new Store(f);
s.apply([{ op: 'put', col: 'orders', docs: [{ id: 'a', no: 1 }, { id: 'b', no: 2 }] }, { op: 'replace', col: 'products', docs: [{ id: 1, name: 'كولا' }] }]);
s.putFile('img1', 'data:image/png;base64,iVBORw0KGgo=');
s.apply([{ op: 'put', col: 'orders', docs: [{ id: 'a', no: 1, paid: true }] }, { op: 'del', col: 'orders', ids: ['b'] }]);
let st = s.loadAll();
ok(st.cols.orders.length === 1 && st.cols.orders[0].paid === true, 'تحديث وحذف سجلات');
ok(st.cols.products[0].name === 'كولا', 'العربي يتخزن صح');
ok(st.files.img1.startsWith('data:image/png;base64,'), 'الصور تتخزن داخل قاعدة البيانات');
try { s.apply([{ op: 'put', col: 'orders', docs: [{ id: 'c' }] }, { op: 'put', col: null, docs: [{ id: 'x' }] }]); } catch (e) { }
ok(!s.loadAll().cols.orders.some(o => o.id === 'c'), 'المعاملة الفاشلة تترجع بالكامل (Transaction)');
s.backup(f + '.bak').then(() => { ok(fs.existsSync(f + '.bak'), 'النسخ الاحتياطي'); s.close(); s = new Store(f);
  ok(s.loadAll().cols.orders.length === 1, 'البيانات باقية بعد إعادة الفتح'); s.close(); console.log(fail ? 'فشل' : 'db: كله نجح'); process.exit(fail ? 1 : 0); });
