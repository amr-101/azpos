/* ================= Router, shell, navigation drawer, keyboard, boot ================= */
const PAGES={home:['الرئيسية',null],pos:['نقطة البيع','p_pos'],floor:['الطاولات','p_floor'],payment:['الدفع','p_pos'],receipt:['تم الدفع',null],orders:['الطلبات','p_orders'],kitchen:['شاشة المطبخ','p_kitchen'],
  drivers:['طلبات السائقين','p_drivers'],customers:['العملاء','p_customers'],dashboard:['داشبورد المدير','p_dashboard'],purchases:['المشتريات والموردين','p_purchases'],expenses:['المصروفات','p_expenses'],sessions:['سجل الجلسات','p_sessions'],inventory:['المخزون والتوالف','stock'],session:['الصندوق والجلسة','p_session'],reports:['التقارير','reports'],settings:['الإعدادات','settings']};
const canSettings=(u=ui.user)=>Object.keys(PERMS).some(k=>k.startsWith('set:')&&can(k,u));
const SELLING=['pos','floor','payment'];
const PAGE_FEAT={dashboard:'dashboard',purchases:'purchases',expenses:'expenses'};
function go(p,force){closeDrop();if(!ui.user)return renderLogin();if(PAGE_FEAT[p]&&!feat(PAGE_FEAT[p])){toast('الميزة دي مقفولة من الإعدادات ← الميزات','warn');p='home'}const perm=PAGES[p]&&PAGES[p][1];
  if(p==='settings'&&!force&&!canSettings())return requirePerm('set:app',()=>go(p,true));
  if(perm&&perm!=='settings'&&!can(perm)&&!force)return requirePerm(perm,()=>go(p,true));
  if(SELLING.includes(p)&&S.settings.requireSession&&!curSession()){toast('افتح جلسة أولًا','warn');p='home'}
  if(p==='floor'&&!tablesOn())p='pos';ui.page=p;render()}
function render(){if(!ui.user)return renderLogin();applyTheme();if(ui.page==='home')return renderHome();
  const p=ui.page,full=p==='pos';
  $('#root').innerHTML=`<div class="app ${S.settings.layout==='standard'?'std':''}">${full?'':`<header class="top"><button class="hm" onclick="navDrawer()" aria-label="القائمة">☰</button><h1>${PAGES[p][0]}</h1><div class="grow"></div>
   <span class="pill">${curSession()?'🟢 جلسة #'+curSession().no:'🔴 لا توجد جلسة'}</span><span class="pill">👤 ${esc(ui.user.name)}</span>${p!=='payment'?`<button class="ib" onclick="go(curOrder()||!tablesOn()?'pos':'floor')" title="رجوع لنقطة البيع">✕</button>`:''}</header>`}
   <div id="page" class="page"></div></div>`;
  ({dashboard:renderDashboard,purchases:renderPurchases,expenses:renderExpenses,customers:renderCustomers,sessions:renderSessions,pos:renderPOS,floor:renderFloor,payment:renderPayment,receipt:renderReceipt,orders:renderOrders,kitchen:renderKitchen,drivers:renderDrivers,inventory:renderInventory,session:renderSession,reports:renderReports,settings:renderSettings})[p]()}
function navDrawer(){const o=openOrders().length,k=S.orders.reduce((n,x)=>n+(x.state==='cancelled'?0:x.tickets.filter(t=>!t.done&&t.items.length).length),0);
  const items=[['home','🏠','الرئيسية / الجلسة'],...(feat('dashboard')?[['dashboard','📈','داشبورد المدير']]:[]),['pos','🛒','نقطة البيع'],...(tablesOn()?[['floor','🍽','الطاولات']]:[]),['orders','🗂','الطلبات',o],...(S.settings.kds?[['kitchen','👨‍🍳','شاشة المطبخ',k]]:[]),['drivers','🛵','طلبات السائقين'],['customers','👥','العملاء'],
   ['inventory','📦','المخزون والتوالف'],...(feat('purchases')?[['purchases','🚚','المشتريات والموردين']]:[]),...(feat('expenses')?[['expenses','💸','المصروفات']]:[]),['session','💵','الصندوق والجلسة'],['sessions','📋','سجل الجلسات'],['reports','📊','التقارير'],['settings','⚙️','الإعدادات']];
  const d=document.createElement('div');d.className='drawer-ov';d.id='drawer';d.onmousedown=e=>{if(e.target===d)d.remove()};
  d.innerHTML=`<nav class="drawer"><div class="dh"><img src="${LOGO}" alt=""><div><b>AZPOS</b><small>${esc(S.settings.name)}</small></div></div>${items.map(([k,i,l,c])=>`<button class="${ui.page===k?'on':''}" onclick="document.getElementById('drawer').remove();go('${k}')"><i>${i}</i>${l}${(k==='settings'?!canSettings():PAGES[k][1]&&!can(PAGES[k][1]))?' <small>🔒</small>':''}${c?`<span class="bdg">${c}</span>`:''}</button>`).join('')}
   <div class="grow"></div><button onclick="document.getElementById('drawer').remove();lockScreen()"><i>🔒</i>قفل الشاشة / تبديل المستخدم</button><div class="help pad">👤 ${esc(ui.user.name)} • v${APP_VERSION}</div></nav>`;document.body.appendChild(d)}
function applyTheme(){document.documentElement.style.setProperty('--blue',S.settings.accent||'#4636a8')}
document.addEventListener('keydown',e=>{const k=e.key;
  if(!ui.user||ui.pinCb&&isModal()){if(/^\d$/.test(k))pinKey(k);else if(k==='Backspace')pinKey('b');else if(k==='Escape'&&isModal())closeModal();return}
  if(k==='Escape'){if($('#drop'))return closeDrop();if($('#drawer'))return $('#drawer').remove();if(isModal())return closeModal();return}
  if(isModal()||$('#drawer'))return;const typing=/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if(ui.page==='payment'){if(typing)return;if(/^[\d.]$/.test(k))payKey(k);else if(k==='Backspace')payKey('⌫');else if(k==='Enter'){e.preventDefault();const b=$('#validate');if(b&&!b.disabled)validatePay()}return}
  if(ui.page==='receipt'&&k==='Enter'){e.preventDefault();return afterReceipt()}
  if(ui.page!=='pos')return;
  if(k==='F2'){e.preventDefault();startPay()}else if(k==='F4'){e.preventDefault();kitchenNow()}else if(k==='F8'){e.preventDefault();newOrderBtn()}
  else if(k==='/'&&!typing){e.preventDefault();$('#q').focus()}
  else if(!typing&&ui.sel&&(k==='+'||k==='-')){e.preventDefault();bump(k==='+'?1:-1)}else if(!typing&&ui.sel&&k==='Delete')delLine()});
setInterval(()=>{if(!isModal()&&ui.user){if(ui.page==='kitchen')renderKitchen();if(ui.page==='floor'&&!ui.pick)renderFloor()}},30000);
window.addEventListener('error',e=>{console.error(e.error||e.message);toast('⚠ خطأ غير متوقع: '+(e.message||''),'err')});
const SPLASH_T0=Date.now();
function hideSplash(){const s=$('#splash');if(!s)return;setTimeout(()=>{s.classList.add('out');setTimeout(()=>s.remove(),650)},Math.max(0,2700-(Date.now()-SPLASH_T0)))}
(async function boot(){try{await loadState();applyTheme();renderLogin();hideSplash();if(IS_NATIVE)azposNative.autoBackup().catch(()=>{})}
  catch(e){console.error(e);hideSplash();$('#root').innerHTML=`<div class="empty big"><i>⚠</i>تعذر فتح قاعدة البيانات<br><small>${esc(e.message)}</small></div>`}})();
/* ---------- update check: 15s after start and whenever the dashboard (home) opens ---------- */
let updLast=0,updShown='';
async function checkUpdates(manual){if(!IS_NATIVE||!azposNative.checkUpdate)return manual&&toast('التحقق من التحديثات متاح في نسخة الديسكتوب','warn');
  if(!manual&&Date.now()-updLast<10*60e3)return;updLast=Date.now();const r=await azposNative.checkUpdate().catch(e=>({error:e.message}));
  if(!r||!r.available){if(manual)toast(r&&r.error?'تعذر التحقق: '+r.error:r&&r.dev?'نسخة تطوير — التحقق يعمل في النسخة المثبتة':'أنت على آخر إصدار v'+APP_VERSION,r&&r.error?'err':'ok');return}
  if(!manual&&updShown===r.version)return;updShown=r.version;if(isModal()&&!manual)return toast('🔔 تحديث جديد v'+r.version+' متاح','ok',{label:'عرض',fn:()=>updateDialog(r)});updateDialog(r)}
function updateDialog(r){modal('🔔 تحديث جديد متاح',`<div class="c"><div class="okc blue">⬆</div><h3>AZPOS v${esc(r.version)}</h3><div class="help">النسخة الحالية v${APP_VERSION}</div></div>${r.notes?`<div class="lbl">الجديد في التحديث</div><div class="rcpt" style="white-space:pre-wrap;font-family:inherit">${esc(r.notes)}</div>`:''}
  <div class="help mt">بياناتك محفوظة ومش بتتأثر بالتحديث.</div><div id="updp" class="mt"></div>`,`<button class="btn pri grow" id="updgo">${r.portable?'فتح صفحة التحميل':'⬇ تحميل وتثبيت التحديث'}</button><button class="btn gho" onclick="closeModal()">لاحقًا</button>`);
  $('#updgo').onclick=async()=>{const b=$('#updgo');b.disabled=true;b.textContent='جاري التحميل…';const x=await azposNative.downloadUpdate().catch(e=>toast('فشل التحميل: '+e.message,'err'));if(x==='portable')closeModal()}}
if(IS_NATIVE&&azposNative.onUpdate){azposNative.onUpdate('progress',v=>{const e=$('#updp');if(e)e.innerHTML=`<div class="bar"><i style="width:${v}%"></i></div><div class="help c">${v}%</div>`});
  azposNative.onUpdate('ready',()=>{flush();modal('✅ التحديث جاهز','<p class="big-p">تم تحميل التحديث. البرنامج هيقفل ويتثبت التحديث ويفتح تاني.</p>',`<button class="btn pri" onclick="flush().then(()=>azposNative.installUpdate())">إعادة التشغيل والتثبيت الآن</button><button class="btn gho" onclick="closeModal()">عند الإغلاق</button>`)});
  azposNative.onUpdate('error',m=>{const e=$('#updp');if(e)e.innerHTML='<span class="r">'+esc(m)+'</span>'});setTimeout(()=>checkUpdates(false),15000)}
