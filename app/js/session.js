/* ================= Login, POS session (shift) & cash drawer ================= */
function renderLogin(){ui.pin='';ui.pinUser=null;ui.lq=ui.lq||'';
  $('#root').innerHTML=`<div class="login"><div class="lcard"><div class="lh"><h2>اختر المستخدم الخاص بك</h2><button class="ib" onclick="renderLogin()" title="تحديث">⟳</button></div>
   <div id="ubox"><div class="sbar"><input id="lq" placeholder="البحث بالاسم" value="${esc(ui.lq)}" oninput="ui.lq=this.value;drawUsers()"><span class="sic">🔍</span></div><div class="ulist" id="ulist"></div></div>
   <div id="pinbox" class="hidden"><div class="row"><button class="btn sm gho" onclick="renderLogin()">⬅ رجوع</button><div class="grow"></div></div><div class="c"><span class="av xl" id="pav"></span><h3 id="pu"></h3><div class="help">أدخل الرقم السري (PIN)</div></div>${pinPad()}</div>
   ${!S.settings.setupDone?`<div class="help mt c">أول تشغيل — المدير <b>1234</b> • كاشير <b>1111</b> • مشرف <b>2222</b></div>`:''}</div>
   <div class="lfoot">AZ TECH • AZPOS v${APP_VERSION} • ${IS_NATIVE?'🖥 ديسكتوب — قاعدة بيانات محلية (أوفلاين)':'🌐 نسخة المتصفح'}</div></div>`;
  drawUsers();ui.pinCb=h=>{const u=S.users.find(x=>x.id===ui.pinUser&&x.pin===h&&x.active);if(!u)return false;login(u);return true}}
function drawUsers(){const q=(ui.lq||'').trim(),us=S.users.filter(u=>u.active&&(!q||u.name.includes(q)));
  $('#ulist').innerHTML=us.map(u=>`<button class="ub" onclick="pickUser(${u.id})">${u.lastLogin?`<small class="ll">${dtime(u.lastLogin)}</small>`:''}<span class="av">${imgURL(u.image)?`<img src="${imgURL(u.image)}">`:esc(u.name[0])}</span><b>${esc(u.name)}</b><small>${esc(role(u).name||'')}</small></button>`).join('')||'<div class="empty">لا يوجد مستخدم بهذا الاسم</div>'}
function pickUser(id){const u=S.users.find(x=>x.id===id);ui.pinUser=id;ui.pin='';$('#ubox').classList.add('hidden');$('#pinbox').classList.remove('hidden');$('#pu').textContent=u.name;$('#pav').innerHTML=imgURL(u.image)?`<img src="${imgURL(u.image)}">`:esc(u.name[0]);$('#dots').innerHTML=dotsHTML()}
function login(u){ui.user=u;ui.pinCb=null;u.lastLogin=Date.now();persist('users',u);audit('تسجيل دخول','',u);flush();go('home')}
function lockScreen(){ui.user=null;ui.orderId=null;ui.page='login';renderLogin()}
/* session home (like the reference: user card + 4 tiles + session info) */
function renderHome(){const s=curSession(),u=ui.user,c=s?sessionCash(s):null;
  $('#root').innerHTML=`<div class="home"><button class="hm" onclick="navDrawer()" aria-label="القائمة">☰</button><div class="hwrap">
   <div class="hcard"><div class="hu"><span class="av xl">${imgURL(u.image)?`<img src="${imgURL(u.image)}">`:esc(u.name[0])}</span><b>${esc(u.name)}</b><small>${esc(role(u).name||'')}</small></div>
    <div class="hdate">${new Date().toLocaleString('ar-EG',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})}</div>
    ${s?`<div class="tiles"><button class="tile" onclick="go(tablesOn()?'floor':'pos')"><i>➜]</i>استكمال الجلسة</button><button class="tile" onclick="go('session')"><i>☰⇄</i>إنهاء الجلسة</button>
     <button class="tile" onclick="openDrawer()"><i>📥</i>فتح الدرج</button><button class="tile red" onclick="lockScreen()"><i>🔒</i>إغلاق</button></div>`
    :`<div class="pad"><div class="fld"><label>النقدية الافتتاحية في الدرج</label><input id="opcash" class="inp xl" type="number" min="0" value="${(S.sessions[0]&&S.sessions[0].counted)||0}" autofocus></div><input id="opnote" class="inp mt" placeholder="ملاحظة (اختياري)">
     <button class="btn pri w xl-btn mt" onclick="openSession()">🔓 فتح جلسة جديدة</button><div class="tiles mt"><button class="tile" onclick="go('reports')"><i>📊</i>التقارير</button><button class="tile red" onclick="lockScreen()"><i>🔒</i>إغلاق</button></div></div>`}</div>
   <div class="hinfo">${[['نوع نقطة البيع','نقطة البيع'],['الشركة',esc(S.settings.name)],['نقطة البيع',esc(posName())],['قاعدة البيانات',IS_NATIVE?'محلية (SQLite) — تعمل أوفلاين':'المتصفح (IndexedDB)'],
     ['حالة الجلسة',s?'<b class="g">مفتوحة</b>':'<b class="r">مغلقة</b>'],['رقم الجلسة',s?'#'+s.no:'—'],['بداية الجلسة',s?dtime(s.openedAt)+' — '+esc(s.openedBy):'—'],['النقدية المتوقعة',c?money(c.expected):'—'],['طلبات مفتوحة',openOrders().length]]
     .map(([a,b])=>`<div><span>${a}</span><span>${b}</span></div>`).join('')}</div></div></div>`;
  const i=$('#opcash');if(i)i.focus()}
function renderSession(){const s=curSession();
  if(!s){return go('home');$('#page').innerHTML=`<div class="content center"><div class="card sess-open"><div class="okc blue">🔓</div><h2>فتح جلسة بيع جديدة</h2><p class="help">عدّ النقدية الموجودة في الدرج وأدخل المبلغ الافتتاحي.</p>
    <div class="fld"><label>النقدية الافتتاحية</label><input id="opcash" class="inp xl" type="number" min="0" value="${(S.sessions[0]&&S.sessions[0].counted)||0}" autofocus></div>
    <div class="fld mt"><label>ملاحظة (اختياري)</label><input id="opnote" class="inp"></div><button class="btn pri w xl-btn mt" onclick="openSession()">✓ فتح الجلسة وبدء البيع</button>
    ${S.sessions.length?`<div class="lbl">آخر الجلسات</div>${sessTable(S.sessions.slice(0,5))}`:''}</div></div>`;return}
  const c=sessionCash(s),os=S.orders.filter(o=>o.sessionId===s.id),paid=os.filter(o=>o.state==='paid'),open=openOrders();
  const byPm={};paid.forEach(o=>o.payments.forEach(p=>byPm[p.method]=(byPm[p.method]||0)+p.amount));
  $('#page').innerHTML=`<div class="content"><div class="stats">
   <div class="stat"><small>الجلسة</small><b>#${s.no}</b><small>${dtime(s.openedAt)} — ${esc(s.openedBy)}</small></div><div class="stat"><small>عدد الطلبات المدفوعة</small><b>${paid.length}</b></div>
   <div class="stat"><small>المبيعات</small><b class="g">${money(sum(paid,o=>o.totals.total))}</b></div><div class="stat"><small>النقدية المتوقعة في الدرج</small><b>${money(c.expected)}</b></div><div class="stat"><small>طلبات مفتوحة</small><b class="${open.length?'r':''}">${open.length}</b></div></div>
   <div class="two"><div class="card"><div class="sec"><h3>💵 حركة الدرج</h3></div><table class="tbl"><tr><td>الافتتاحي</td><td class="l">${money(c.opening)}</td></tr><tr><td>مبيعات نقدية</td><td class="l">${money(c.sales)}</td></tr><tr><td>مرتجعات نقدية</td><td class="l">− ${money(c.refunds)}</td></tr><tr><td>إيداعات</td><td class="l">${money(c.ins)}</td></tr><tr><td>مسحوبات/مصروفات</td><td class="l">− ${money(c.outs)}</td></tr><tr class="b"><td>المتوقع</td><td class="l">${money(c.expected)}</td></tr></table>
    <div class="row pad"><button class="btn gho" onclick="cashMove('in')">⬇ إيداع نقدية</button><button class="btn gho" onclick="cashMove('out')">⬆ سحب / مصروف</button><button class="btn gho" onclick="openDrawer()">⏏ فتح الدرج</button></div>
    ${s.moves.length?`<table class="tbl">${s.moves.map(m=>`<tr><td>${m.type==='in'?'⬇ إيداع':'⬆ سحب'}</td><td>${esc(m.reason)}</td><td>${esc(m.by)} ${time(m.at)}</td><td class="l">${money(m.amount)}</td></tr>`).join('')}</table>`:''}</div>
   <div class="card"><div class="sec"><h3>💳 حسب طريقة الدفع</h3></div><table class="tbl">${Object.entries(byPm).map(([k,v])=>`<tr><td>${esc(k)}</td><td class="l">${money(v)}</td></tr>`).join('')||'<tr><td class="help">لا توجد مبيعات بعد</td></tr>'}</table>
    <div class="pad"><button class="btn dan w xl-btn" onclick="closeSessionDialog()">🔒 إغلاق الجلسة (تقفيل الوردية)</button>${open.length?`<div class="help mt warn-t">يوجد ${open.length} طلب مفتوح — يجب دفعها أو إلغاؤها قبل الإغلاق.</div>`:''}</div></div></div>
   <div class="card mt"><div class="sec"><h3>سجل الجلسات</h3></div>${sessTable(S.sessions.slice(0,15))}</div></div>`}
function sessTable(ss){return`<table class="tbl"><tr><th>#</th><th>الفتح</th><th>الإغلاق</th><th>افتتاحي</th><th>متوقع</th><th>فعلي</th><th>الفرق</th><th></th></tr>${ss.map(s=>`<tr><td>${s.no}</td><td>${dtime(s.openedAt)}<div class="help">${esc(s.openedBy)}</div></td><td>${s.closedAt?dtime(s.closedAt)+'<div class="help">'+esc(s.closedBy)+'</div>':'<span class="st ready">مفتوحة</span>'}</td><td>${fmt(s.opening)}</td><td>${s.closedAt?fmt(s.expected):'-'}</td><td>${s.closedAt?fmt(s.counted):'-'}</td><td class="${s.diff<0?'r':s.diff>0?'g':''}">${s.closedAt?fmt(s.diff):'-'}</td><td>${s.closedAt?`<button class="btn sm gho" onclick="printZ('${s.id}')">🖨 Z</button>`:''}</td></tr>`).join('')}</table>`}
function openSession(){const v=+$('#opcash').value;if(!(v>=0))return toast('أدخل مبلغًا صحيحًا','err');
  const s={id:uid(),no:++S.settings.sesSeq,openedAt:Date.now(),openedBy:ui.user.name,opening:r2(v),note:$('#opnote').value,status:'open',moves:[]};S.sessions.unshift(s);persist('sessions',s);saveSettings();audit('فتح جلسة #'+s.no+' بمبلغ '+money(v));flush();
  toast('تم فتح الجلسة #'+s.no,'ok');go(tablesOn()?'floor':'pos')}
function cashMove(type){requirePerm('cash',u=>{modal(type==='in'?'⬇ إيداع نقدية':'⬆ سحب نقدية / مصروف',`<div class="fld"><label>المبلغ</label><input id="cmv" class="inp xl" type="number" min="0" autofocus></div><div class="fld mt"><label>السبب</label><input id="cmr" class="inp"></div>
  <div class="chips mt">${(type==='in'?['فكة','إيداع من الإدارة']:['شراء خامات','مصروف نثري','توريد للإدارة','أجرة مندوب']).map(c=>`<button class="chip" onclick="$('#cmr').value=this.textContent">${c}</button>`).join('')}</div>`,
  `<button class="btn pri" id="cmok">حفظ</button><button class="btn gho" onclick="closeModal()">إلغاء</button>`);
  $('#cmok').onclick=()=>{const a=+$('#cmv').value,r=$('#cmr').value.trim();if(!(a>0)||!r)return toast('المبلغ والسبب مطلوبان','err');const s=curSession();
    s.moves.push({id:uid(),type,amount:r2(a),reason:r,by:u.name,at:Date.now()});persist('sessions',s);audit((type==='in'?'إيداع ':'سحب ')+money(a)+' — '+r,'',u);closeModal();renderSession();toast('تم التسجيل','ok')}})}
function closeSessionDialog(){if(openOrders().length)return toast('يوجد طلبات مفتوحة — ادفعها أو ألغها أولًا','err');requirePerm('close',u=>{const s=curSession(),c=sessionCash(s),den=[200,100,50,20,10,5,1,0.5],cnt={};
  const draw=()=>{const counted=den.reduce((a,d)=>a+d*(cnt[d]||0),0)+(+cnt.other||0),diff=r2(counted-c.expected);
   modal('🔒 إغلاق الجلسة #'+s.no,`<div class="help mb">عدّ النقدية في الدرج (أو اكتب الإجمالي مباشرة في "أخرى").</div><div class="den">${den.map(d=>`<label>${d}<input type="number" min="0" data-d="${d}" value="${cnt[d]||''}" placeholder="0"></label>`).join('')}<label>أخرى<input type="number" data-d="other" value="${cnt.other||''}" placeholder="0"></label></div>
   <div class="tl mt"><span>المتوقع</span><b>${money(c.expected)}</b></div><div class="tl"><span>الفعلي</span><b>${money(counted)}</b></div><div class="tl fin ${diff<0?'r':diff>0?'g':''}"><span>الفرق</span><span>${money(diff)}</span></div>`,
   `<button class="btn dan" id="clok">إغلاق الجلسة وطباعة تقرير Z</button><button class="btn gho" onclick="closeModal()">إلغاء</button>`);
   $$('[data-d]').forEach(i=>i.onchange=()=>{cnt[i.dataset.d]=+i.value||0;draw();const n=$(`[data-d="${i.dataset.d}"]`);});
   $('#clok').onclick=async()=>{Object.assign(s,{status:'closed',closedAt:Date.now(),closedBy:u.name,counted:r2(counted),expected:c.expected,diff});persist('sessions',s);audit('إغلاق جلسة #'+s.no+' فرق '+money(diff),'',u);await flush();
     closeModal();printZ(s.id);if(IS_NATIVE)azposNative.autoBackup();toast('تم إغلاق الجلسة #'+s.no,'ok');lockScreen()}};draw()})}
function printZ(id){const s=S.sessions.find(x=>x.id===id),c=sessionCash(s),os=S.orders.filter(o=>o.sessionId===id&&o.state==='paid'),rs=S.returns.filter(r=>r.sessionId===id);
  const byPm={},byT={};os.forEach(o=>{o.payments.forEach(p=>byPm[p.method]=(byPm[p.method]||0)+p.amount);const n=otype(o.type).name||'-';byT[n]=(byT[n]||0)+o.totals.total});
  const row=(a,b)=>`<tr><td>${a}</td><td class="l">${b}</td></tr>`;
  printHTMLDoc('z','جلسة #'+s.no,`<h2>تقرير Z — جلسة #${s.no}</h2><div class="c">${esc(S.settings.name)}</div><hr><table>${row('الفتح',dtime(s.openedAt)+' '+esc(s.openedBy))}${row('الإغلاق',s.closedAt?dtime(s.closedAt)+' '+esc(s.closedBy):'مفتوحة')}</table><hr>
  <table>${row('عدد الطلبات',os.length)}${row('إجمالي المبيعات',fmt(sum(os,o=>o.totals.total)))}${row('الخصومات',fmt(sum(os,o=>o.totals.disc+o.totals.lineDisc)))}${row('الضريبة',fmt(sum(os,o=>o.totals.tax)))}${row('التوصيل',fmt(sum(os,o=>o.totals.fee)))}${row('المرتجعات ('+rs.length+')',fmt(sum(rs,r=>r.amount)))}</table><hr>
  <b>طرق الدفع</b><table>${Object.entries(byPm).map(([k,v])=>row(esc(k),fmt(v))).join('')}</table><hr><b>أنواع الطلبات</b><table>${Object.entries(byT).map(([k,v])=>row(esc(k),fmt(v))).join('')}</table><hr>
  <b>الدرج</b><table>${row('افتتاحي',fmt(c.opening))}${row('نقدي',fmt(c.sales))}${row('مرتجع نقدي','-'+fmt(c.refunds))}${row('إيداع',fmt(c.ins))}${row('سحب','-'+fmt(c.outs))}${row('المتوقع',fmt(c.expected))}${s.closedAt?row('الفعلي',fmt(s.counted))+row('<b>الفرق</b>','<b>'+fmt(s.diff)+'</b>'):''}</table><hr><div class="c">${new Date().toLocaleString('ar-EG')}</div>`)}
