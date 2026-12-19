// End-to-end workflow test (browser build, IndexedDB). Run: node tests/e2e.test.js
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'dist', 'index.html'));
let pass = 0, fail = 0; const errors = [];
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '  ✔ ' : '  ✘ ') + m); };
const near = (a, b) => Math.abs(a - b) < 0.011;

(async () => {
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html); }).listen(0);
  const url = `http://127.0.0.1:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 820 } });
  await ctx.addInitScript(() => { window.print = () => { (window.top.__prints = (window.top.__prints || 0) + 1); }; window.confirm = () => true; });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const ev = (f, a) => p.evaluate(f, a); const wait = (ms = 150) => p.waitForTimeout(ms);
  const pin = async d => { for (const k of d) await p.keyboard.press(k); await wait(350); };
  const click = async (sel, opt) => { await p.click(sel, opt); await wait(); };
  const modalOk = async (txt) => { await click(`.mf button:has-text("${txt}")`); };
  const ask = async (val) => { await p.fill('#askt', String(val)); await click('#askok'); };

  console.log('1) الدخول وفتح الجلسة');
  await p.goto(url); await wait(500);
  ok(await p.isVisible('text=اختر المستخدم الخاص بك'), 'شاشة اختيار المستخدم');
  await p.fill('#lq', 'كاشير'); ok(await p.locator('.ub').count() === 1, 'البحث بالاسم في المستخدمين'); await p.fill('#lq', ''); await wait();
  await click('.ub:has-text("المدير")'); await pin('9999'); ok(await p.isVisible('#dots'), 'رمز خاطئ مرفوض');
  await pin('1234'); ok(await p.isVisible('text=فتح جلسة جديدة'), 'الدخول بالمدير → شاشة الجلسة');
  await p.fill('#opcash', '500'); await click('button:has-text("فتح جلسة جديدة")');
  ok(await ev(() => curSession() && curSession().opening === 500), 'فتح جلسة بمبلغ 500');
  ok(await ev(() => ui.page) === 'floor', 'التوجه لشاشة الطاولات');

  console.log('2) طلب صالة على طاولة + إضافات وملاحظات');
  await click('.tbl-c:has(b:text-is("1"))'); await ask(2);
  ok(await ev(() => curOrder() && curOrder().table === 1 && curOrder().guests === 2), 'فتح طاولة 1 بعدد 2 أفراد');
  await click('.ctile:has-text("ساندوتشات")'); await click('#p1');
  ok(await p.isVisible('text=مطلوب'), 'نافذة الاختيارات (الحجم مطلوب)');
  await click('[data-o="2"]'); await click('[data-o="3"]'); await click('[data-n="بدون بصل"]'); await click('[data-q="1"]'); await click('#cok');
  let L = await ev(() => curOrder().lines[0]);
  ok(L.qty === 2 && L.mods.length === 2 && L.note === 'بدون بصل', 'سطر بكمية 2 + كبير + جبنة + بدون بصل');
  ok(near(await ev(() => totals(curOrder()).total), 230), 'الحساب (85+20+10)×2 = 230');
  await click('.crumb button'); await click('.ctile:has-text("مشروبات")'); await click('#p7'); await click('#p7');
  ok(near(await ev(() => totals(curOrder()).total), 270), 'كولا ×2 → الإجمالي 270');
  const t = await ev(() => totals(curOrder()));
  ok(near(t.tax, 270 - 270 / 1.14), 'ضريبة 14% شاملة محسوبة صح');

  console.log('3) المطبخ: بدون تكرار + تذكرة تعديل');
  await click('.ab:has-text("إرسال")'); await wait(500);
  const oid = await ev(() => S.orders.find(o => o.table === 1 && o.state === 'open').id);
  ok(await ev(id => ord(id).tickets.length, oid) === 1, 'تذكرة مطبخ واحدة');
  ok(await ev(() => ui.page) === 'floor', 'رجوع تلقائي للطاولات بعد الإرسال');
  await click('.tbl-c.busy'); await click('.ab:has-text("إرسال")'); await wait(500);
  ok(await ev(id => ord(id).tickets.length, oid) === 1, 'إعادة الإرسال بدون تغيير لا تنشئ تذكرة');
  await click('.tbl-c.busy'); await click('.line:has-text("كولا")'); await click('.lact button:has-text("+")');
  await click('.ab:has-text("إرسال")'); await wait(500);
  let tk = await ev(id => ord(id).tickets.map(t => t.kind + ':' + t.items.map(i => i.name + i.delta).join()), oid);
  ok(tk.length === 2 && tk[1] === 'modify:كولا1', 'تذكرة تعديل بالتغيير فقط (كولا +1) → ' + tk[1]);
  await click('.tbl-c.busy'); await click('.line:has-text("كولا")'); await click('.lact button.dl');
  ok(await ev(() => S.voids.some(v => v.name === 'كولا' && v.after)), 'حذف صنف بعد المطبخ يتسجل في المحذوفات بعد الإرسال');
  ok(await ev(id => kitchenDiff(ord(id))[0].op, oid) === 'إلغاء', 'الحذف يظهر كإلغاء في التعديل القادم');
  await click('.ab:has-text("إرسال")'); await wait(500); await click('.tbl-c.busy');

  console.log('4) ملاحظة الطلب + تقسيم الفاتورة + الدفع');
  await click('.more'); await click('.drop button:has-text("ملاحظة على الطلب")'); await ask('استعجال');
  ok(await ev(() => curOrder().note) === 'استعجال', 'ملاحظة على الطلب');
  await click('.ab:has-text("ملاحظات")'); await ask('بدون ثلج'); // no line selected → order note
  await click('.line:has-text("تيكا")'); await click('.ab:has-text("ملاحظات")'); await ask('حار جدًا');
  ok(await ev(() => curOrder().lines[0].note) === 'حار جدًا', 'ملاحظة على صنف محدد من زر ملاحظات');
  await click('.more'); await click('.drop button:has-text("تقسيم الفاتورة")');
  await click('[data-l][data-d="1"] >> nth=0'); await click('#spok');
  ok(await ev(() => ui.page) === 'payment', 'تقسيم → شاشة دفع للجزء');
  const part = await ev(() => totals(ord(ui.pay.id)).total);
  ok(near(part, 115), 'قيمة الجزء = تيكا واحدة 115');
  ok(await ev(() => ord(ui.pay.id).kitchen.sent && Object.keys(ord(ui.pay.id).kitchen.sent).length === 1), 'الجزء المنقول محسوب في المطبخ (بدون تذكرة جديدة)');
  await click('.meth button:has-text("نقدي")'); await click('.quick button:has-text("+50")'); await click('.quick button:has-text("+100")');
  ok(await p.textContent('.pstat') .then(s => s.includes('35')), 'الباقي للعميل 35 (150-115)');
  await click('#validate'); await wait(300);
  ok(await ev(() => ui.page) === 'receipt', 'شاشة تم الدفع');
  ok(await ev(() => S.orders.find(o => o.splitFrom).state) === 'paid', 'الجزء المقسوم مدفوع');
  await p.keyboard.press('Enter'); await wait(300);
  ok(await ev(id => ui.orderId === id, oid), 'Enter → رجوع للطلب الأصلي');

  console.log('5) نقل طاولة + نقل أصناف + دمج');
  await click('.more'); await click('.drop button:has-text("نقل / دمج طاولة")'); await click('.tbl-c:has(b:text-is("2"))');
  ok(await ev(id => ord(id).table, oid) === 2, 'نقل الطلب من طاولة 1 إلى 2');
  await click('.crumb button'); await click('.ctile:has-text("إضافات")'); await click('#p10');
  await click('.more'); await click('.drop button:has-text("نقل أصناف")');
  await click('[data-l][data-d="all"] >> nth=-1'); await p.selectOption('#mvt', 't3'); await click('#mvok');
  const t3 = await ev(() => S.orders.find(o => o.table === 3 && o.state === 'open'));
  ok(t3 && t3.lines[0].name === 'صوص ثومية', 'نقل صنف لطاولة 3 (فاتورة جديدة)');
  await ev(() => go('floor')); await click('.tbl-c:has(b:text-is("3"))');
  await click('.more'); await click('.drop button:has-text("نقل / دمج طاولة")'); await click('.tbl-c:has(b:text-is("2"))'); await click('#cfm');
  ok(await ev(id => ord(id).lines.some(l => l.name === 'صوص ثومية'), oid), 'دمج طاولة 3 في طاولة 2');

  console.log('6) دفع مقسم فيزا + نقدي');
  await click('.payb'); const due = await ev(() => totals(ord(ui.pay.id)).total);
  await click('.meth button:has-text("فيزا")'); await click('.keys button:has-text("5")'); await click('.keys button:has-text("0")');
  await click('.meth button:has-text("نقدي")'); await click('.quick button:has-text("بالظبط")');
  await click('#validate'); await wait(300);
  const o1 = await ev(id => ord(id), oid);
  ok(o1.state === 'paid' && near(o1.payments.reduce((s, x) => s + x.amount, 0), due) && o1.payments.length === 2, `دفع مقسم: فيزا 50 + نقدي ${due - 50}`);
  await p.keyboard.press('Enter'); await wait(300);

  console.log('7) تيك أواي + قسيمة + خصم بموافقة');
  await ev(() => go('pos')); await click('.crumb button'); await click('.ab.ty'); await click('.drop button:has-text("تيك أواي")');
  await click('.ctile:has-text("وجبات")'); await click('#p5'); await click('[data-o="7"]'); await click('#cok');
  await click('.more'); await click('.drop button:has-text("قسيمة خصم")'); await ask('welcome10');
  ok(near(await ev(() => totals(curOrder()).total), 288), 'قسيمة WELCOME10: 320 → 288');
  await p.keyboard.press('F2'); await wait(200);
  await click('.quick button:has-text("+200")'); await click('.quick button:has-text("+100")');
  await click('#validate'); await wait(300);
  ok(near(await ev(() => ord(ui.lastPaid).change), 12), 'الباقي 12 من 300');
  ok(await ev(() => prod(5).stock) === 8, 'خصم المخزون بعد البيع (9→8)');
  await p.keyboard.press('Enter'); await wait(200);

  console.log('8) دليفري: عميل محفوظ + رسوم منطقة + سائق');
  await click('.crumb button'); await click('.ab.ty'); await click('.drop button:has-text("دليفري")');
  await click('.ctile:has-text("مشروبات")'); await click('#p8');
  await p.keyboard.press('F2'); await wait(200);
  ok(await ev(() => ui.page) === 'pos', 'منع الدفع لو بيانات الدليفري ناقصة');
  await p.fill('#cphone', '01055555555'); await wait(300);
  ok(near(await ev(() => totals(curOrder()).fee), 15) && near(await ev(() => totals(curOrder()).total), 25), 'استرجاع العميل + رسوم 15 → الإجمالي 25');
  await click('.payb'); await click('#validate'); await wait(300); await p.keyboard.press('Enter'); await wait(200);
  const dl = await ev(() => S.orders.find(o => otype(o.type).kind === 'delivery').id);

  console.log('9) شاشة الطلبات + مرتجع + سائق');
  await ev(() => go('orders')); await wait(200);
  ok(await p.locator('.orow').count() >= 4, 'قائمة الطلبات');
  await click('.segtabs button:has-text("مدفوعة")'); ok((await p.locator('.orow').count()) === (await ev(() => S.orders.filter(o => o.state === 'paid').length)), 'تبويب مدفوعة');
  await p.fill('#oq', String(await ev(id => ord(id).no, oid))); await wait(200); ok((await p.locator('.orow').count()) === 1, 'البحث برقم الطلب');
  await click('.odet button:has-text("مرتجع")');
  await click('[data-r][data-d="1"] >> nth=0'); await p.fill('#rr', 'غير مطابق'); await click('#rok'); await wait(300);
  const R = await ev(() => S.returns[0]);
  ok(R && R.lines[0].qty === 1, 'مرتجع صنف واحد');
  ok(await ev(() => prod(1).stock) === 30 - 2 + 1, 'المرتجع رجع المخزون');
  await p.fill('#oq', ''); await ev(() => { ui.of.state = ''; renderOrders(); });
  await ev(id => { ui.osel = id; renderOrders(); }, dl); await click('.odet .more');
  await click('.drop button:has-text("جاهز")'); await click('.odet .more'); await click('.drop button:has-text("خرج للتوصيل")'); await click('.drow:has-text("محمد")');
  ok(await ev(id => ord(id).stage, dl) === 'out' && await ev(id => ord(id).cust.driver, dl) === 1, 'تعيين سائق وخروج للتوصيل');
  await ev(() => { ui.drv = 1; go('drivers'); }); await click('button:has-text("تم التسليم")');
  ok(await ev(id => ord(id).stage, dl) === 'done', 'شاشة السائقين: تم التسليم');

  console.log('10) المخزون والتوالف والفاقد');
  await ev(() => { ui.invf = null; go('inventory'); }); await click('.tabs button:has-text("منتجات بمخزون مباشر")'); await click('tr:has-text("بطاطس") button:has-text("هالك")');
  await p.fill('#sq', '2'); await click('.chip:has-text("تالف")'); await click('#sok');
  ok(await ev(() => prod(6).stock) === 48 && await ev(() => S.stockLog[0].type) === 'waste', 'هالك 2 بطاطس');
  await click('tr:has-text("مياه") button:has-text("جرد")'); await p.fill('#sq', '60'); await click('#sok');
  ok(await ev(() => prod(8).stock) === 60, 'جرد مياه = 60');
  await ev(() => go('pos')); await click('.crumb button'); await click('.ctile:has-text("إضافات")'); await click('#p6'); await click('[data-o="1"]'); await click('#cok');
  await click('.line'); await click('.more'); await click('.drop button:has-text("فاقد")'); await ask('وقع من الويتر');
  ok(await ev(() => !curOrder().lines.length && S.stockLog[0].reason === 'وقع من الويتر'), 'فاقد من الطلب يتسجل هالك');
  await click('.more'); await click('.drop button:has-text("إلغاء الطلب")');

  console.log('10ب) الخامات والوصفات ووحدات القياس');
  await ev(() => go('inventory')); await click('.tabs button:has-text("خامات المخزن")'); await click('tr:has-text("صدور فراخ") button:has-text("استلام")');
  await p.fill('#sq', '10'); await p.fill('#suc', '210'); await click('#sok');
  ok(near(await ev(() => item(1).cost), 190) && near(await ev(() => item(1).stock), 30), 'استلام بمتوسط التكلفة: (20×180+10×210)/30 = 190');
  ok(near(await ev(() => productCost(prod(2))), 0.15 * 380 + 2 + 0.03 * 60), 'تكلفة تيكا لحمة من الوصفة (150جم لحم + خبز + 30مل صوص)');
  const meat0 = await ev(() => item(2).stock);
  await ev(() => { ui.nextType = 2; ui.cat = null; go('pos'); }); await click('.ctile:has-text("ساندوتشات")'); await click('#p2'); await click('[data-o="1"]'); await click('[data-q="1"]'); await click('#cok');
  ok(near(await ev(() => curOrder().lines[0].cost), await ev(() => productCost(prod(2)))), 'تكلفة السطر Snapshot من الوصفة');
  await p.keyboard.press('F2'); await wait(200); await click('#validate'); await wait(300); await p.keyboard.press('Enter'); await wait(200);
  ok(near(await ev(() => item(2).stock), meat0 - 0.3) && near(await ev(() => item(3).stock), 298), 'البيع خصم الخامات بالتحويل (2 × 150جم = 0.3 كيلو، وخبز 2)');
  ok(await ev(() => S.stockLog.some(m => m.iid === 2 && m.type === 'sale')), 'حركة استهلاك خامة في السجل');
  await ev(() => { item(1).stock = 0.05; }); await click('.crumb button'); await click('.ctile:has-text("وجبات")'); await click('#p4'); await click('[data-o="6"]'); await click('#cok');
  ok(await ev(() => !curOrder() || !curOrder().lines.some(l => l.pid === 4)), 'منع البيع لو الخامات مش كفاية'); await ev(() => { item(1).stock = 30; });
  await ev(() => { ui.sub = 'products'; go('settings'); }); await click('tr:has-text("ساندوتش فراخ") button:has-text("تعديل")');
  await click('#radd'); await p.selectOption('[data-ri="3"]', '4'); await p.fill('[data-rq="3"]', '20'); await p.press('[data-rq="3"]', 'Tab'); await p.selectOption('[data-ru="3"]', 'g'); await wait(150);
  const expC = await ev(() => recipeCost(prod(3).recipe) + 0.02 * item(4).cost); await click('#fsave');
  ok(near(await ev(() => productCost(prod(3))), expC) && await ev(() => prod(3).recipe.length) === 4, 'تعديل الوصفة من فورمة المنتج (إضافة 20جم جبنة) وتحديث التكلفة');
  await ev(() => { ui.sub = 'stockCats'; renderSettings(); }); await click('.sec .ib.pri'); ok(await ev(() => S.stockCats.length) === 5, 'إضافة قسم مخزن منفصل');
  await ev(() => { ui.sub = 'uoms'; renderSettings(); }); ok(await p.locator('#sbody tr').count() >= 7, 'شاشة وحدات القياس');
  await ev(() => go('inventory')); await click('button:has-text("＋ خامة")'); await p.fill('#in', 'طماطم'); await p.selectOption('#iu', 'kg'); await p.fill('#ico', '15'); await p.fill('#is', '12'); await click('#isave');
  ok(await ev(() => S.stockItems.some(i => i.name === 'طماطم' && i.stock === 12)), 'إضافة خامة جديدة');

  console.log('11) التقارير (كل التقارير بدون أخطاء + صحة الأرقام)');
  await ev(() => go('reports'));
  for (const [k] of await ev(() => REPORTS)) { await ev(k => { ui.rf.tab = k; renderReports(); }, k); }
  ok(true, 'فتح 16 تقرير');
  await ev(() => { ui.rf.tab = 'sales'; renderReports(); });
  const salesTxt = await p.textContent('#rdoc'); const sales = await ev(() => sum(S.orders.filter(o => o.state === 'paid'), o => o.totals.total));
  ok(salesTxt.includes(sales.toLocaleString('en-US', { maximumFractionDigits: 2 })), 'إجمالي المبيعات في التقرير = ' + sales);
  await ev(() => { ui.rf.tab = 'voidAfter'; renderReports(); }); ok((await p.textContent('#rdoc')).includes('كولا'), 'تقرير المحذوف بعد الإرسال');
  await ev(() => { ui.rf.tab = 'waste'; renderReports(); }); ok((await p.textContent('#rdoc')).includes('بطاطس'), 'تقرير التوالف');
  const dlp = p.waitForEvent('download'); await click('button:has-text("Excel/CSV")'); ok(!!(await dlp), 'تصدير CSV');

  console.log('12) الإعدادات: كل الشاشات + إضافة طابعة + منتج بصورة');
  await ev(() => go('settings'));
  for (const [k] of await ev(() => SET_MENU.filter(m => m[0] !== 'logout'))) { await ev(k => { ui.sub = k; renderSettings(); }, k); await wait(60); }
  ok(true, 'فتح كل شاشات الإعدادات');
  await ev(() => { ui.sub = 'printers'; renderSettings(); }); await click('.sec:has-text("طابعات المطبخ") .ib.pri');
  await p.fill('#pn', 'مطبخ الساندوتشات'); await p.selectOption('#pc', 'lan'); await p.fill('#pi', '192.168.1.199'); await click('[data-c="1"]'); await click('#psave');
  const pr = await ev(() => S.printers[0]); ok(pr && pr.role === 'kitchen' && pr.conn === 'lan' && pr.cats[0] === 1, 'إضافة طابعة مطبخ LAN لقسم الساندوتشات');
  await ev(() => { ui.sub = 'products'; renderSettings(); }); await click('button:has-text("منتج جديد")');
  await p.fill('#fn', 'برجر'); await p.fill('#fp', '95'); await p.fill('#fco', '50');
  const fc = p.waitForEvent('filechooser'); await p.click('#fimg'); const ch = await fc;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVQYV2P8z8DwnwEIGBkZGRgYGAAt+gP9Zl4bWQAAAABJRU5ErkJggg==', 'base64');
  await ch.setFiles({ name: 'b.png', mimeType: 'image/png', buffer: png }); await wait(500); await click('#fsave');
  const bg = await ev(() => S.products.find(p => p.name === 'برجر')); ok(bg && bg.image && await ev(i => !!FILES[i], bg.image), 'منتج جديد بصورة متخزنة');
  await ev(() => { ui.sub = 'categories'; renderSettings(); }); await click('.sec .ib.pri');
  ok(await ev(() => S.categories.length) === 5, 'إضافة قسم');
  await ev(() => { ui.sub = 'types'; renderSettings(); }); await click('.sec .ib.pri');
  await p.fill('tr:last-child td:nth-child(2) input', 'محلي'); await p.press('tr:last-child td:nth-child(2) input', 'Tab'); await wait(200);
  ok(await ev(() => S.orderTypes.some(t => t.name === 'محلي')), 'إضافة نوع طلب "محلي"');
  await ev(() => { ui.sub = 'users'; renderSettings(); }); await click('button:has-text("＋ مستخدم")');
  await p.fill('#un', 'ويتر 1'); await p.selectOption('#ur', 'waiter'); await p.fill('#up', '3333'); await click('#usave'); await wait(300);
  ok(await ev(() => S.users.some(u => u.name === 'ويتر 1')), 'إضافة مستخدم بدور ويتر');
  await ev(() => { ui.sub = 'prefs'; renderSettings(); }); const np0 = await ev(() => S.settings.numpad); await click('.srow:has-text("لوحة الأرقام") .sw');
  ok(await ev(() => S.settings.numpad) === !np0, 'زرار تفعيل/إلغاء لوحة الأرقام'); await click('.srow:has-text("لوحة الأرقام") .sw');

  console.log('13) الصندوق: سحب + إغلاق جلسة + تقرير Z');
  await ev(() => go('session')); await click('button:has-text("سحب / مصروف")'); await p.fill('#cmv', '50'); await p.fill('#cmr', 'شراء خامات'); await click('#cmok');
  const c = await ev(() => sessionCash(curSession()));
  ok(near(c.expected, 500 + c.sales - c.refunds - 50), 'المتوقع = افتتاحي + نقدي − مرتجع − سحب = ' + c.expected);
  await click('button:has-text("إنهاء الجلسة وطباعة")'); await p.fill('[data-d="other"]', String(c.expected)); await p.press('[data-d="other"]', 'Tab'); await wait(200);
  await click('#clok'); await wait(500);
  const ss = await ev(() => S.sessions[0]); ok(ss.status === 'closed' && near(ss.diff, 0), 'إغلاق الجلسة بفرق 0');
  ok(await ev(() => S.printJobs.some(j => j.kind === 'z')), 'طباعة تقرير نهاية الجلسة تلقائي');
  ok(await p.isVisible('text=اختر المستخدم الخاص بك'), 'الخروج لشاشة المستخدمين بعد التقفيل');

  console.log('14) صلاحيات الكاشير وموافقة المدير');
  await click('.ub:has-text("كاشير 1")'); await pin('1111');
  const z0 = await ev(() => S.printJobs.filter(j => j.kind === 'z').length); await click('#zre'); ok(await ev(() => S.printJobs.filter(j => j.kind === 'z').length) === z0 + 1, 'زرار إعادة طباعة تقرير نهاية الجلسة');
  await p.fill('#opcash', '200'); await click('button:has-text("فتح جلسة جديدة")');
  await ev(() => { ui.nextType = 2; ui.cat = null; go('pos'); }); await click('.ctile:has-text("مشروبات")'); await click('#p7');
  await click('.more'); await click('.drop button:has-text("الخصم")');
  ok(await p.isVisible('text=يحتاج موافقة'), 'الخصم يطلب موافقة مدير');
  await pin('1111'); ok(await p.isVisible('#dots'), 'PIN الكاشير مرفوض للموافقة');
  await pin('1234'); ok(await p.isVisible('#dv'), 'موافقة المدير تفتح الخصم');
  await p.fill('#dv', '10'); await click('#dok'); ok(near(await ev(() => totals(curOrder()).total), 18), 'خصم 10% → 18');
  await ev(() => go('settings')); ok(await p.isVisible('text=يحتاج موافقة'), 'الإعدادات محمية للكاشير'); await p.keyboard.press('Escape');
  await ev(() => go('pos')); await p.keyboard.press('F4'); await wait(300);
  await click('.line'); await click('.lact button.dl'); ok(await p.isVisible('text=يحتاج موافقة'), 'حذف صنف بعد المطبخ يطلب موافقة'); await p.keyboard.press('Escape');

  console.log('14ب) شاشة المطبخ + لوحة الأرقام + النادل + التفاصيل + شكل الواجهة');
  await ev(() => go('pos')); await click('.line'); await click('.npk button:has-text("3")');
  ok(await ev(() => curOrder().lines[0].qty) === 3, 'لوحة الأرقام: الكمية 3');
  await click('.more'); await click('.drop button:has-text("النادل")'); await click('.chip:has-text("كاشير 1")');
  ok(await ev(() => curOrder().waiter) === 2, 'تعيين النادل');
  await click('.more'); await click('.drop button:has-text("إرسال ملاحظة للمطبخ")'); await ask('العميل وصل');
  await p.keyboard.press('F4'); await wait(300);
  await ev(() => go('kitchen')); const cards = await p.locator('.tk').count(); ok(cards >= 2, 'شاشة المطبخ تعرض التذاكر (' + cards + ')');
  ok((await p.textContent('.kds')).includes('العميل وصل'), 'ملاحظة المطبخ ظاهرة في KDS');
  const kid = await ev(() => curOrder().id); while (await p.locator('.tk').count()) { await click('.tk button:has-text("تم التجهيز") >> nth=0'); }
  ok(await ev(id => ord(id).stage, kid) === 'ready', 'تم التجهيز → الطلب جاهز');
  await ev(() => go('orders')); await click('.orow >> nth=0'); await click('.odet .more'); await click('.drop button:has-text("التفاصيل")');
  ok(await p.isVisible('text=سجل التدقيق'), 'نافذة التفاصيل وسجل التدقيق'); await p.keyboard.press('Escape');
  await ev(() => go('pos')); await ev(() => toggleLayout()); ok(await p.locator('.app.std, .reg').count() > 0 && await ev(() => S.settings.layout) === 'standard', 'تبديل واجهة لمس/عادي'); await ev(() => toggleLayout());

  console.log('15) الحفظ الدائم بعد إعادة التشغيل');
  const before = await ev(() => S.orders.length); await ev(() => flush()); await p.reload(); await wait(800);
  ok(await ev(() => S.orders.length) === before && await ev(() => S.products.some(p => p.name === 'برجر' && FILES[p.image])), 'البيانات والصور محفوظة بعد إعادة التحميل');
  await click('.ub:has-text("كاشير 1")'); await pin('1111'); ok(await ev(() => !!curSession()), 'الجلسة المفتوحة مستمرة بعد إعادة التشغيل');
  await p.screenshot({ path: path.join(__dirname, 'shots', 'home.png') }).catch(() => {});

  ok(errors.length === 0, 'لا توجد أخطاء JavaScript' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log(`\nالنتيجة: ${pass} نجح، ${fail} فشل`);
  await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); console.log('ERRORS', errors); process.exit(1); });
