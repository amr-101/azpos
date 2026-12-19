/* ================= Router, shell, navigation drawer, keyboard, boot ================= */
const PAGES={home:['الرئيسية',null],pos:['نقطة البيع',null],floor:['الطاولات',null],payment:['الدفع',null],receipt:['تم الدفع',null],orders:['الطلبات',null],kitchen:['شاشة المطبخ',null],
  drivers:['طلبات السائقين',null],inventory:['المخزون والتوالف','stock'],session:['الصندوق والجلسة',null],reports:['التقارير','reports'],settings:['الإعدادات','settings']};
const SELLING=['pos','floor','payment'];
function go(p,force){closeDrop();if(!ui.user)return renderLogin();const perm=PAGES[p]&&PAGES[p][1];
  if(perm&&!can(perm)&&!force)return requirePerm(perm,()=>go(p,true));
  if(SELLING.includes(p)&&S.settings.requireSession&&!curSession()){toast('افتح جلسة أولًا','warn');p='home'}
  if(p==='floor'&&!tablesOn())p='pos';ui.page=p;render()}
function render(){if(!ui.user)return renderLogin();applyTheme();if(ui.page==='home')return renderHome();
  const p=ui.page,full=p==='pos';
  $('#root').innerHTML=`<div class="app ${S.settings.layout==='standard'?'std':''}">${full?'':`<header class="top"><button class="hm" onclick="navDrawer()" aria-label="القائمة">☰</button><h1>${PAGES[p][0]}</h1><div class="grow"></div>
   <span class="pill">${curSession()?'🟢 جلسة #'+curSession().no:'🔴 لا توجد جلسة'}</span><span class="pill">👤 ${esc(ui.user.name)}</span>${p!=='payment'?`<button class="ib" onclick="go(curOrder()||!tablesOn()?'pos':'floor')" title="رجوع لنقطة البيع">✕</button>`:''}</header>`}
   <div id="page" class="page"></div></div>`;
  ({pos:renderPOS,floor:renderFloor,payment:renderPayment,receipt:renderReceipt,orders:renderOrders,kitchen:renderKitchen,drivers:renderDrivers,inventory:renderInventory,session:renderSession,reports:renderReports,settings:renderSettings})[p]()}
function navDrawer(){const o=openOrders().length,k=S.orders.reduce((n,x)=>n+(x.state==='cancelled'?0:x.tickets.filter(t=>!t.done&&t.items.length).length),0);
  const items=[['home','🏠','الرئيسية / الجلسة'],['pos','🛒','نقطة البيع'],...(tablesOn()?[['floor','🍽','الطاولات']]:[]),['orders','🗂','الطلبات',o],...(S.settings.kds?[['kitchen','👨‍🍳','شاشة المطبخ',k]]:[]),['drivers','🛵','طلبات السائقين'],
   ['inventory','📦','المخزون والتوالف'],['session','💵','الصندوق والجلسة'],['reports','📊','التقارير'],['settings','⚙️','الإعدادات']];
  const d=document.createElement('div');d.className='drawer-ov';d.id='drawer';d.onmousedown=e=>{if(e.target===d)d.remove()};
  d.innerHTML=`<nav class="drawer"><div class="dh"><span class="logo">AZ</span><div><b>AZPOS</b><small>${esc(S.settings.name)}</small></div></div>${items.map(([k,i,l,c])=>`<button class="${ui.page===k?'on':''}" onclick="document.getElementById('drawer').remove();go('${k}')"><i>${i}</i>${l}${c?`<span class="bdg">${c}</span>`:''}</button>`).join('')}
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
(async function boot(){try{await loadState();applyTheme();renderLogin();if(IS_NATIVE)azposNative.autoBackup().catch(()=>{})}
  catch(e){console.error(e);$('#root').innerHTML=`<div class="empty big"><i>⚠</i>تعذر فتح قاعدة البيانات<br><small>${esc(e.message)}</small></div>`}})();
