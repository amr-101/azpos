/* ================= Register (POS), product configurator, payment, floor/tables ================= */
const curOrder=()=>{const o=ui.orderId&&ord(ui.orderId);return o&&o.state==='open'?o:null};
const tablesOn=()=>S.settings.tables&&S.orderTypes.some(t=>t.active&&t.kind==='dinein');
const defaultType=()=>{const d=S.orderTypes.find(t=>t.active&&t.id==S.settings.defaultType);return(d||S.orderTypes.find(t=>t.active)||{}).id};
const tableReq=t=>tablesOn()&&!!(t||{}).tableRequired;
const custBefore=t=>(t||{}).custStep!=='after';
function ensureOrder(){let o=curOrder();if(!o){o=newOrder(ui.nextType||defaultType());ui.orderId=o.id;ui.nextType=null}return o}
const openOrders=()=>S.orders.filter(o=>o.state==='open');

function renderPOS(){const o=curOrder(),ty=o?otype(o.type):otype(ui.nextType||defaultType()),nOpen=openOrders().length;
  $('#page').innerHTML=`<div class="reg"><header class="abar">
   <button class="ab ty" onclick="typeMenu(this)"><i>${ty.icon||'•'}</i>${esc(ty.name||'نوع الطلب')} ▾</button>
   <button class="ab" onclick="notesBtn()"><i>📝</i>ملاحظات</button><button class="ab" onclick="delBtn()"><i>🗑</i>حذف</button>
   <button class="ab" onclick="tableBtn()" ${tablesOn()?'':'disabled'}><i>🍽</i>الطاولة</button><button class="ab" onclick="preBill()"><i>🖨</i>طباعة</button>
   <button class="ab" onclick="kitchenNow()"><i>🛎</i>إرسال</button><div class="grow"></div>
   <button class="ab green" onclick="go('orders')"><i>🗂</i>الطلبات${nOpen?`<span class="bdg">${nOpen}</span>`:''}</button>
   <button class="ab orange" onclick="newOrderBtn()"><i>＋</i>جديد</button><button class="ab hmb" onclick="navDrawer()" aria-label="القائمة">☰</button></header>
  <div class="regb"><section class="menu"><div class="sbar"><button class="sx" onclick="ui.q='';ui.cat=null;renderPOS()" title="مسح">✕</button>
   <input id="q" placeholder="ابحث هنا أو امسح الباركود…" value="${esc(ui.q)}" oninput="ui.q=this.value;drawGrid()" onkeydown="if(event.key==='Enter')scanEnter()" autocomplete="off">
   <div class="crumb" id="cats"></div></div><div class="grid" id="grid"></div></section><aside class="op" id="op"></aside></div></div>`;
  drawCats();drawGrid();drawOrder()}
function drawCats(){const c=ui.cat&&ui.cat!=='fav'?cat(ui.cat):null;
  $('#cats').innerHTML=`<button class="${!ui.cat?'on':''}" onclick="ui.cat=null;ui.q='';$('#q').value='';drawCats();drawGrid()">🏠 الرئيسية</button>${ui.cat?`<span>›</span><b>${ui.cat==='fav'?'⭐ المفضلة':esc(c?c.name:'')}</b>`:''}`}
function visibleProducts(){const q=ui.q.trim().toLowerCase();return S.products.filter(p=>p.active&&(cat(p.cat)||{}).active!==false&&(q?(p.name.toLowerCase().includes(q)||p.barcode===q):ui.cat==='fav'?p.fav:p.cat==ui.cat))}
function openCat(id){ui.cat=id;drawCats();drawGrid()}
function drawGrid(){const g=$('#grid');if(!ui.q.trim()&&!ui.cat){const cs=S.categories.filter(c=>c.active).sort((a,b)=>(a.sort||0)-(b.sort||0));
   g.className='grid cats-grid';g.innerHTML=(S.products.some(p=>p.fav&&p.active)?`<button class="ctile" onclick="openCat('fav')"><span class="cimg fav">⭐</span><b>المفضلة</b></button>`:'')+cs.map(c=>{const im=imgURL(c.image);
   return`<button class="ctile" style="--c:${c.color}" onclick="openCat(${c.id})">${im?`<span class="cimg"><img src="${im}" alt=""></span>`:''}<b>${esc(c.name)}</b><small>${S.products.filter(p=>p.active&&p.cat==c.id).length} صنف</small></button>`}).join('')||'<div class="empty"><i>🗂</i>لا توجد أقسام — أضفها من الإعدادات</div>';return}
  g.className='grid';const ps=visibleProducts(),o=curOrder(),inO={};if(o)o.lines.forEach(l=>inO[l.pid]=(inO[l.pid]||0)+l.qty);
  g.innerHTML=ps.length?ps.map(p=>{const c=cat(p.cat)||{},out=p.track&&p.stock<=0&&!S.settings.allowNegative,img=imgURL(p.image);
   return`<button class="prod ${out?'out':''}" style="--c:${c.color||'#4636a8'}" id="p${p.id}" onclick="tapProduct(${p.id})" oncontextmenu="event.preventDefault();configure(${p.id})">
   ${inO[p.id]?`<span class="q">${fmt(inO[p.id])}</span>`:''}<div class="pimg">${img?`<img src="${img}" alt="">`:`<span>${p.emoji||esc(p.name[0])}</span>`}</div>
   <div class="pinfo"><div class="nm">${esc(p.name)}</div><div class="pr">${money(p.price)}</div>${activeOffer(p)?`<div class="tag ofr">🏷 ${esc(activeOffer(p).name)}</div>`:''}${out?'<div class="tag r">نفد</div>':p.track&&p.stock<=5?`<div class="tag warn">باقي ${fmt(p.stock)}</div>`:''}</div></button>`}).join('')
  :`<div class="empty"><i>🔎</i>لا توجد أصناف${ui.q?' تطابق "'+esc(ui.q)+'"':''}</div>`}
/* top bar actions */
function typeMenu(btn){dropMenu(btn,S.orderTypes.filter(t=>t.active).map(t=>[`${t.icon||''} ${esc(t.name)}`,()=>setType(t.id)]))}
function notesBtn(){const o=curOrder();if(!o)return toast('ابدأ طلبًا أولًا','warn');ui.sel?lineNote():orderNote()}
function delBtn(){const o=curOrder();if(!o)return;if(ui.sel)return delLine();toast('اختر الصنف المراد حذفه من الطلب','warn')}
function tableBtn(){const o=curOrder();if(o&&o.table)return transferTable();if(o&&o.lines.length){ui.pick={mode:'assign',orderId:o.id};return go('floor')}go('floor')}
function newOrderBtn(){ui.orderId=null;ui.sel=null;ui.cat=null;ui.q='';renderPOS()}
/* generic dropdown */
function dropMenu(anchor,items){closeDrop();const r=anchor.getBoundingClientRect(),m=document.createElement('div');m.className='drop';m.id='drop';
  m.innerHTML=items.map((it,i)=>it?`<button data-i="${i}" ${it[2]?'disabled':''}>${it[0]}</button>`:'<hr>').join('');document.body.appendChild(m);
  const w=m.offsetWidth;m.style.top=Math.min(r.bottom+6,innerHeight-m.offsetHeight-8)+'px';m.style.left=Math.max(8,Math.min(r.left,innerWidth-w-8))+'px';
  m.onclick=e=>{const b=e.target.closest('[data-i]');if(!b)return;closeDrop();items[+b.dataset.i][1]()};setTimeout(()=>document.addEventListener('mousedown',closeDropOut),0)}
function closeDropOut(e){if(!e.target.closest('#drop'))closeDrop()}
function closeDrop(){const d=$('#drop');if(d)d.remove();document.removeEventListener('mousedown',closeDropOut)}
function moreMenu(btn){const o=curOrder(),has=o&&o.lines.length,ty=o?otype(o.type):{};
  dropMenu(btn,[['＋ نوع الطلب',()=>typeMenu(btn)],['＋ الخصم',orderDiscount,!has],['＋ قسيمة خصم',couponDialog,!has],['＋ فاقد',wasteLine,!ui.sel],['＋ إرسال ملاحظة للمطبخ',kitchenNote,!o],
   ['＋ عدد الزوار',()=>setGuests(),!o],['＋ تقسيم الفاتورة',splitDialog,!has],['＋ نقل أصناف لفاتورة أخرى',moveDialog,!has],['＋ نقل / دمج طاولة',transferTable,!o||ty.kind!=='dinein'||!tablesOn()],
   ['＋ إضافة / تعديل النادل',waiterDialog,!o],...(feat('loyalty')?[['🎁 استبدال نقاط الولاء',redeemPoints,!has||!validPhone((o||{cust:{}}).cust.phone)]]:[]),['＋ ملاحظة على الطلب',orderNote,!o],null,['⏏ فتح الدرج',openDrawer],['✖ إلغاء الطلب',cancelCurrent,!o]])}
function couponDialog(){const o=curOrder();askText('🎟 قسيمة خصم','كود القسيمة',v=>{const c=S.coupons.find(c=>c.active&&c.code.toLowerCase()===v.toLowerCase());if(!c)return toast('كود غير صالح أو غير مفعّل','err');
  o.disc={type:c.type,v:c.value};o.coupon=c.code;olog(o,'قسيمة '+c.code);saveOrder(o);drawOrder();toast('تم تطبيق القسيمة '+c.code,'ok')})}
function kitchenNote(){const o=curOrder();askText('🛎 ملاحظة للمطبخ','تُرسل فورًا كتذكرة للمطبخ',v=>{const t={key:o.id+':n'+uid(),v:o.kitchen.version,kind:'modify',items:[],note:v,at:Date.now(),done:false};
  t.items=[{name:'📣 '+v,delta:0,op:'ملاحظة',mods:[],note:''}];o.tickets.push(t);olog(o,'ملاحظة للمطبخ: '+v);saveOrder(o);printKitchenTicket(o,t);toast('تم إرسال الملاحظة للمطبخ','ok')},{chips:['استعجال الطلب','العميل وصل','أوقف التحضير مؤقتًا']})}
function redeemPoints(){const o=curOrder(),c=custByPhone(o.cust.phone),L=S.settings.loyalty;if(!c)return toast('العميل لازم يكون مسجل','warn');const have=(c.points||0),pv=+L.pointValue||0;
  if(have<(+L.minRedeem||0))return toast(`رصيد النقاط ${have} — أقل حد للاستبدال ${L.minRedeem}`,'warn');const t=totals({...o,pointsDisc:0}),max=Math.min(have,Math.floor((t.total-t.fee)/pv));
  askText('🎁 استبدال نقاط — '+esc(c.name),`الرصيد ${have} نقطة (النقطة = ${fmt(pv)}) — أقصى استبدال ${max}`,v=>{const n=Math.floor(+v);if(!(n>0)||n>max)return toast('عدد نقاط غير صحيح','err');o.pointsUsed=n;o.pointsDisc=r2(n*pv);olog(o,`استبدال ${n} نقطة = ${money(o.pointsDisc)}`);saveOrder(o);drawOrder();toast('تم خصم '+money(o.pointsDisc),'ok')},{type:'number',val:max})}
function waiterDialog(){const o=curOrder();modal('🧑‍🍳 النادل',`<div class="chips">${S.users.filter(u=>u.active).map(u=>`<button class="chip ${o.waiter===u.id?'on':''}" onclick="closeModal();setWaiter(${u.id})">${esc(u.name)}</button>`).join('')}</div>`)}
function setWaiter(id){const o=curOrder();o.waiter=id;olog(o,'النادل: '+S.users.find(u=>u.id===id).name);saveOrder(o);drawOrder()}
function wasteLine(){const o=curOrder(),l=o&&o.lines.find(x=>x.id===ui.sel);if(!l)return toast('اختر الصنف أولًا','warn');requirePerm('stock',u=>askText('🗑 فاقد — '+esc(l.name),'سبب الفاقد (الصنف هيتشال من الطلب ويتسجل هالك)',reason=>{
  const p=prod(l.pid),q=l.qty,s=sentQty(o,l);if(hasRecipe(p))consumeRecipe([l],'waste','فاقد من طلب #'+o.no,reason);else if(p){const m={id:uid(),at:Date.now(),user:u.name,pid:p.id,name:p.name,qty:-q,type:'waste',ref:'فاقد من طلب #'+o.no,reason,cost:r2((l.cost||0)*q)};if(p.track){p.stock=r2(p.stock-q);persist('products',p)}S.stockLog.unshift(m);persist('stockLog',m)}
  recordVoid(o,l,q,s>0,u);if(s){o.kitchen.sent[l.id].qty=0}o.lines=o.lines.filter(x=>x!==l);olog(o,`فاقد ${l.name} ×${q} — ${reason}`);saveOrder(o);ui.sel=null;drawOrder();drawGrid();toast('تم تسجيل الفاقد','ok')},{chips:['وقع من الويتر','خطأ تحضير','العميل رفضه']}))}
/* order panel */
function drawOrder(){const o=curOrder(),el=$('#op');if(!el)return;const t=o?totals(o):null,ty=o?otype(o.type):otype(ui.nextType||defaultType()),tb=o&&table(o.table),w=o&&S.users.find(u=>u.id===o.waiter);
  el.innerHTML=`<div class="oh"><div class="grow"><button class="lnk" onclick="custDialog()" ${o?'':'disabled'}>${o&&o.cust.name?'👤 '+esc(o.cust.name):'إضافة عميل'}</button>
   <small>${esc(ty.name||'')}${o?' • #'+o.no:''}${tb?' • 🍽 طاولة '+esc(tb.name)+' 👥'+(o.guests||0):''}${w?' • 🧑‍🍳 '+esc(w.name):''}${o&&o.kitchen.version?' • <span class="ok-t">🛎 '+o.kitchen.version+'</span>':''}</small></div>
   <span class="cnt">${o?fmt(t.qty):0}</span><button class="more" onclick="moreMenu(this)" aria-label="المزيد">⋯</button></div>
  ${o?custLine(o,ty):''}
  <div class="lines" id="lines">${o&&o.lines.length?o.lines.map(l=>{const s=sentQty(o,l);return`<div class="line ${l.id===ui.sel?'sel':''}" onclick="selLine('${l.id}')">
    <span class="lq">${fmt(l.qty)}</span><div class="ln"><b>${esc(l.name)}</b>${l.mods.length?`<small>${l.mods.map(m=>esc(m.name)).join('، ')}</small>`:''}${l.note?`<small class="nt">📝 ${esc(l.note)}</small>`:''}${l.disc?`<small class="dsc">خصم ${l.disc}%</small>`:''}${s?`<small class="ok-t">✓ في المطبخ ${fmt(s)}</small>`:''}</div><b class="lt">${fmt(lineTotal(l))}</b>
    ${l.id===ui.sel?`<div class="lact"><button onclick="event.stopPropagation();bump(-1)">−</button><button onclick="event.stopPropagation();bump(1)">+</button><button onclick="event.stopPropagation();lineNote()">📝 ملاحظة</button>${(prod(l.pid)||{mods:[]}).mods.length?`<button onclick="event.stopPropagation();configure(${l.pid},curOrder().lines.find(x=>x.id==='${l.id}'))">✎</button>`:''}<button class="dl" onclick="event.stopPropagation();delLine()">🗑</button></div>`:''}</div>`}).join('')
   :`<div class="empty"><span class="eic">🛎</span><span class="help">اختر قسم ثم صنف لإضافته للطلب</span></div>`}</div>
  ${o&&o.note?`<div class="onote" onclick="orderNote()">🗒 ${esc(o.note)}</div>`:''}
  <div class="tot">${t?`<div class="tl"><span>المبلغ بدون ضريبة</span><span>${money(t.total-t.tax*(S.settings.taxMode==='exclusive'?1:1)-t.fee)}</span></div>${t.disc||t.lineDisc?`<div class="tl dsc"><span>الخصم${o.coupon?' ('+esc(o.coupon)+')':''}</span><span>− ${money(t.disc+t.lineDisc)}</span></div>`:''}
   ${t.service?`<div class="tl"><span>خدمة ${svcRate(ty)}%</span><span>${money(t.service)}</span></div>`:''}${ty.kind==='delivery'?`<div class="tl"><span>التوصيل</span><span>${o.cust.zone?money(t.fee):'<span class="warn-t">اختر المنطقة</span>'}</span></div>`:''}${t.tax?`<div class="tl"><span>الضريبة ${S.settings.taxRate}%</span><span>${money(t.tax)}</span></div>`:''}`:''}</div>
  ${S.settings.numpad?`<div class="np"><div class="npk">${['1','2','3','4','5','6','7','8','9','.','0','⌫'].map(k=>`<button onclick="npKey('${k}')">${k}</button>`).join('')}</div><div class="npm">${[['qty','الكمية'],['disc','خصم %'],['price','السعر']].map(([m,l])=>`<button class="${ui.npMode===m?'on':''}" onclick="npSetMode('${m}')">${l}</button>`).join('')}</div></div>`:''}
  <button class="payb" onclick="startPay()" ${o&&o.lines.length?'':'disabled'}><span>ادفع الآن</span><b>${money(t?t.total:0)}</b></button>`;
  const ln=$('#lines .sel');if(ln)ln.scrollIntoView({block:'nearest'})}
function scanEnter(){const q=ui.q.trim();if(!q)return;const v=visibleProducts();const p=S.products.find(p=>p.active&&p.barcode===q)||(v.length===1?v[0]:null);
  if(p){ui.q='';$('#q').value='';tapProduct(p.id)}else toast('لم يتم العثور على صنف بهذا الاسم/الباركود','err')}
function tapProduct(id){const p=prod(id);if((p.mods||[]).some(g=>(S.modGroups.find(x=>x.id==g)||{}).active))return configure(id);addAndShow(p,[],'',1)}
function addAndShow(p,mods,note,qty,replaceLine){const existed=curOrder(),o=ensureOrder();if(replaceLine){o.lines=o.lines.filter(l=>l!==replaceLine)}
  const l=addProduct(o,p,mods,note,qty);if(!l){if(!existed&&!o.lines.length){S.orders=S.orders.filter(x=>x!==o);unpersist('orders',o.id);if(S.settings.seq===o.no){S.settings.seq--;saveSettings()}ui.orderId=null;drawOrder()}return}ui.sel=l.id;ui.npBuf='';drawOrder();drawGrid();const el=$('#p'+p.id);if(el){el.classList.remove('pop');void el.offsetWidth;el.classList.add('pop')}}

/* ---------- product configurator (Odoo-like attributes + comments) ---------- */
function configure(pid,line){const p=prod(pid),groups=(p.mods||[]).map(g=>S.modGroups.find(x=>x.id==g)).filter(g=>g&&g.active);
  const notes=S.notes.filter(n=>n.active&&(!n.cats||!n.cats.length||n.cats.includes(p.cat)));
  const st={sel:new Set(line?line.mods.map(m=>m.id):groups.filter(g=>g.type==='single'&&g.required).map(g=>g.options[0]&&g.options[0].id)),notes:new Set(),free:'',qty:line?line.qty:1};
  if(line&&line.note){line.note.split(' • ').forEach(n=>notes.some(x=>x.text===n)?st.notes.add(n):st.free=n)}
  const draw=()=>{const extra=groups.flatMap(g=>g.options).filter(o=>st.sel.has(o.id)).reduce((s,o)=>s+o.price,0);
   modal(`${p.emoji||''} ${esc(p.name)} <span class="muted">${money(p.price)}</span>`,`${groups.map(g=>`<div class="lbl">${esc(g.name)} ${g.required?'<span class="req">مطلوب</span>':''}<span class="muted">${g.type==='single'?'اختيار واحد':'متعدد'}</span></div>
     <div class="chips">${g.options.map(o=>`<button class="chip ${st.sel.has(o.id)?'on':''}" data-g="${g.id}" data-o="${o.id}">${esc(o.name)}${o.price?` <small>+${fmt(o.price)}</small>`:''}</button>`).join('')}</div>`).join('')}
    <div class="lbl">ملاحظات للمطبخ</div><div class="chips">${notes.map(n=>`<button class="chip note ${st.notes.has(n.text)?'on':''}" data-n="${esc(n.text)}">${esc(n.text)}</button>`).join('')}</div>
    <input class="inp mt" id="cfree" placeholder="ملاحظة أخرى…" value="${esc(st.free)}">
    <div class="row mt" style="justify-content:space-between"><div class="stepper"><button data-q="-1">−</button><span>${st.qty}</span><button data-q="1">+</button></div><b class="price-lg">${money((p.price+extra)*st.qty)}</b></div>`,
    `<button class="btn pri grow" id="cok">${line?'تحديث الصنف':'إضافة للطلب'}</button><button class="btn gho" onclick="closeModal()">إلغاء</button>`,'cfg');
   $$('[data-o]').forEach(b=>b.onclick=()=>{const g=groups.find(x=>x.id==b.dataset.g),id=+b.dataset.o;
     if(g.type==='single'){g.options.forEach(o=>st.sel.delete(o.id));st.sel.add(id)}else st.sel.has(id)?st.sel.delete(id):st.sel.add(id);st.free=$('#cfree').value;draw()});
   $$('[data-n]').forEach(b=>b.onclick=()=>{const k=b.dataset.n;st.notes.has(k)?st.notes.delete(k):st.notes.add(k);st.free=$('#cfree').value;draw()});
   $$('[data-q]').forEach(b=>b.onclick=()=>{st.qty=Math.max(1,st.qty+ +b.dataset.q);st.free=$('#cfree').value;draw()});
   $('#cok').onclick=()=>{const miss=groups.filter(g=>g.required&&!g.options.some(o=>st.sel.has(o.id)));if(miss.length)return toast('اختر: '+miss.map(g=>g.name).join('، '),'err');
     const mods=groups.flatMap(g=>g.options.filter(o=>st.sel.has(o.id)).map(o=>({id:o.id,group:g.name,name:o.name,price:o.price})));
     const note=[...st.notes,$('#cfree').value.trim()].filter(Boolean).join(' • ');closeModal();
     if(line&&sentQty(curOrder(),line))return toast('لا يمكن تعديل اختيارات صنف أُرسل للمطبخ — أضفه كسطر جديد','warn');
     addAndShow(p,mods,note,st.qty,line)}};draw()}

function custForm(o){const c=o.cust,cu=custByPhone(c.phone),zs=S.zones.filter(z=>z.active),ds=S.drivers.filter(d=>d.active);
  return`<div class="dlv"><div class="w row"><input id="cphone" class="grow ltr" inputmode="tel" maxlength="11" placeholder="📞 01xxxxxxxxx" value="${esc(c.phone)}" oninput="setCust('phone',this.value)" onkeydown="if(event.key==='Enter')custSearch()"><button class="btn sm pri" id="csearch" onclick="custSearch()">🔍 بحث</button></div>
   ${c.phone&&!validPhone(c.phone)&&c.phone.length>=3?'<div class="w help r">الرقم لازم 11 رقم ويبدأ بـ 010 / 011 / 012 / 015</div>':c.found==='new'?'<div class="w help warn-t">عميل جديد — ملفه هيتسجل تلقائي مع الطلب</div>':cu?`<div class="w help g">✓ عميل مسجل — ${custStats(cu).paid.length} طلب سابق <a class="blue" onclick="openCustomer('${cu.phone}')">الملف</a></div>`:''}
   <input id="cname" class="w" placeholder="اسم العميل" value="${esc(c.name)}" oninput="setCust('name',this.value)">
   ${cu&&cu.addresses.length?`<select id="caddr" class="w" onchange="pickAddr(this.value)">${cu.addresses.map(a=>`<option value="${a.id}" ${c.addrId===a.id?'selected':''}>📍 ${esc(a.label)} — ${esc(a.address)}</option>`).join('')}<option value="new">＋ إضافة عنوان جديد</option></select>`:''}
   <select onchange="setCust('zone',this.value)"><option value="">المنطقة</option>${zs.map(z=>`<option value="${z.id}" ${c.zone==z.id?'selected':''}>${esc(z.name)} (${fmt(z.fee)})</option>`).join('')}</select>
   <select onchange="setCust('driver',this.value)"><option value="">🛵 السائق</option>${ds.map(d=>`<option value="${d.id}" ${c.driver==d.id?'selected':''}>${esc(d.name)}</option>`).join('')}</select>
   <input id="caddress" class="w" placeholder="العنوان بالتفصيل" value="${esc(c.address)}" oninput="setCust('address',this.value)"></div>`}
function refreshCust(){if($('#custdlg'))custDialog();else drawOrder()}
function setCust(k,v){const o=curOrder();if(!o)return;if(k==='phone'){v=String(v).replace(/\D/g,'').slice(0,11);const i=$('#cphone');if(i&&i.value!==v)i.value=v;if(o.cust.phone!==v){o.cust.found='';o.cust.addrId=''}}
  o.cust[k]=v;if(k==='address')o.cust.addrId='';saveOrder(o);if(k==='phone'&&v.length===11&&validPhone(v))return custSearch(true);if(k==='zone')refreshCust()}
function custSearch(auto){const o=curOrder();if(!o)return;const ph=o.cust.phone;if(!validPhone(ph)){if(!auto)toast('رقم الموبايل لازم 11 رقم ويبدأ بـ 010 أو 011 أو 012 أو 015','err');return refreshCust()}
  const cu=custByPhone(ph);if(cu){o.cust.found='old';o.cust.name=cu.name;const a=cu.addresses.find(x=>x.id===o.cust.addrId)||cu.addresses[0];if(a)Object.assign(o.cust,{addrId:a.id,address:a.address,zone:a.zone});
    toast('✓ العميل موجود: '+cu.name+(cu.addresses.length>1?' — عنده '+cu.addresses.length+' عناوين، اختار العنوان':''),'ok')}
  else{o.cust.found='new';if(!auto)toast('رقم جديد — اكتب الاسم والعنوان وهيتعمل ملف للعميل','warn')}
  saveOrder(o);refreshCust();setTimeout(()=>{const n=$('#cname');if(n&&!o.cust.name)n.focus()},50)}
function pickAddr(id){const o=curOrder(),cu=custByPhone(o.cust.phone);if(id==='new'){const inDlg=!!$('#custdlg');return addrForm(cu.phone,null,a=>{Object.assign(o.cust,{addrId:a.id,address:a.address,zone:a.zone});saveOrder(o);inDlg?custDialog():refreshCust()})}
  const a=cu.addresses.find(x=>x.id===id);Object.assign(o.cust,{addrId:a.id,address:a.address,zone:a.zone});saveOrder(o);refreshCust()}
function switchOrder(id){ui.orderId=id;ui.sel=null;ui.npBuf='';drawOrder();drawGrid()}
function selLine(id){ui.sel=id;ui.npBuf='';ui.npAuth=null;drawOrder()}
function setType(id){const t=otype(id);let o=curOrder();
  if(!o){ui.nextType=id;if(t.kind==='dinein'&&tableReq(t))return go('floor');if(t.kind==='delivery'&&custBefore(t)){o=ensureOrder();return drawOrder(),custDialog()}return drawOrder()}
  if(t.kind==='dinein'&&tableReq(t)&&!o.table){ui.pick={mode:'assign',orderId:o.id};return go('floor')}
  if(t.kind!=='dinein'&&o.table){o.table=null}o.type=id;olog(o,'نوع الطلب: '+t.name);saveOrder(o);drawOrder();if(t.kind==='delivery'&&custBefore(t)&&!custOK(o))custDialog()}
const custOK=o=>validPhone(o.cust.phone)&&o.cust.name&&o.cust.zone&&o.cust.address;
function custLine(o,ty){const c=o.cust;
  const pts=feat('loyalty')&&custByPhone(c.phone)?` • 🎁 ${custByPhone(c.phone).points||0} نقطة`:'';
  if(ty.kind==='delivery')return custOK(o)?`<button class="cline" onclick="custDialog()"><b>🛵 ${esc(c.name)} • <span class="ltr">${esc(c.phone)}</span>${pts}</b><small>${esc((zone(c.zone)||{}).name||'')} — ${esc(c.address)}${c.driver?' • '+esc((S.drivers.find(d=>d.id==c.driver)||{}).name||''):''}</small><i>✎</i></button>`
    :`<button class="cline need" onclick="custDialog()"><b>＋ بيانات عميل الدليفري</b><small>مطلوبة قبل الدفع أو الإرسال</small></button>`;
  if(ty.kind==='dinein'&&tablesOn()&&!o.table)return`<button class="cline ${tableReq(ty)?'need':''}" onclick="ui.pick={mode:'assign',orderId:'${o.id}'};go('floor')"><b>🍽 اختيار طاولة</b><small>${tableReq(ty)?'مطلوب':'اختياري'}</small></button>`;
  return''}
function bump(d){const o=curOrder(),l=o&&o.lines.find(x=>x.id===ui.sel);if(!l)return;setQty(o,l,l.qty+d,()=>{if(!o.lines.includes(l))ui.sel=null;drawOrder();drawGrid()})}
function delLine(){const o=curOrder(),l=o&&o.lines.find(x=>x.id===ui.sel);if(!l)return;const snap={...l},idx=o.lines.indexOf(l);
  setQty(o,l,0,()=>{ui.sel=null;drawOrder();drawGrid();if(!sentQty(o,snap))toast('تم حذف '+snap.name,'',{label:'↶ تراجع',fn:()=>{o.lines.splice(idx,0,snap);saveOrder(o);drawOrder();drawGrid()}})})}
function npSetMode(m){if(m==='qty'){ui.npMode=m;ui.npBuf='';return drawOrder()}const p=m==='disc'?'discount':'price';requirePerm(p,()=>{ui.npMode=m;ui.npBuf='';ui.npAuth=m;drawOrder()})}
function npKey(k){const o=curOrder(),l=o&&o.lines.find(x=>x.id===ui.sel);if(!l)return toast('اختر صنفًا من الطلب أولًا','warn');
  if(ui.npMode!=='qty'&&ui.npAuth!==ui.npMode){ui.npMode='qty'}
  if(k==='⌫'){if(!ui.npBuf){if(ui.npMode==='qty')return delLine();ui.npBuf='0'}else ui.npBuf=ui.npBuf.slice(0,-1)}else{if(k==='.'&&ui.npBuf.includes('.'))return;ui.npBuf=(ui.npBuf+k).slice(0,8)}
  const v=+ui.npBuf||0;
  if(ui.npMode==='qty'){if(!v)return drawOrder();setQty(o,l,v,()=>{drawOrder();drawGrid()});return}
  if(ui.npMode==='disc'){l.disc=Math.min(100,v);olog(o,`خصم ${l.disc}% على ${l.name}`)}else{olog(o,`تعديل سعر ${l.name}: ${l.price}→${v}`);l.price=v}saveOrder(o);drawOrder()}
function lineNote(){const o=curOrder(),l=o&&o.lines.find(x=>x.id===ui.sel);if(!l)return toast('اختر صنفًا أولًا','warn');
  askText('📝 ملاحظة على '+esc(l.name),'الملاحظة (تظهر في تذكرة المطبخ)',v=>{l.note=v;saveOrder(o);drawOrder()},{val:l.note,required:false,chips:S.notes.filter(n=>n.active&&(!n.cats.length||n.cats.includes(l.cat))).map(n=>n.text)})}
function orderNote(){const o=curOrder();if(!o)return;askText('🗒 ملاحظة على الطلب','تظهر على الإيصال وتذكرة المطبخ',v=>{o.note=v;olog(o,'ملاحظة الطلب: '+v);saveOrder(o);drawOrder()},{val:o.note,required:false,chips:['استعجال','العميل منتظر','بدون أدوات بلاستيك','تغليف هدية']})}
function setGuests(cb){const o=curOrder();askText('👥 عدد الأفراد','عدد الأفراد على الطاولة',v=>{if(o){o.guests=+v||0;saveOrder(o);drawOrder()}cb&&cb(+v||0)},{type:'number',val:o?o.guests:'',chips:['1','2','3','4','5','6']})}
function orderDiscount(){const o=curOrder();if(!o||!o.lines.length)return;requirePerm('discount',u=>{const d={...o.disc};
  const draw=()=>{modal('🏷 خصم على الطلب',`<div class="seg mb"><button class="${d.type==='pct'?'on':''}" data-t="pct">نسبة %</button><button class="${d.type==='amt'?'on':''}" data-t="amt">مبلغ</button></div>
   <input class="inp xl" id="dv" type="number" min="0" value="${d.v||''}" placeholder="0" autofocus><div class="chips mt">${(d.type==='pct'?[5,10,15,20,25,50]:[5,10,20,50,100]).map(v=>`<button class="chip" data-v="${v}">${v}${d.type==='pct'?'%':''}</button>`).join('')}</div>`,
   `<button class="btn pri" id="dok">تطبيق</button><button class="btn dan" id="d0">إزالة الخصم</button><button class="btn gho" onclick="closeModal()">رجوع</button>`);
   $$('[data-t]').forEach(b=>b.onclick=()=>{d.type=b.dataset.t;d.v=0;draw()});$$('[data-v]').forEach(b=>b.onclick=()=>{$('#dv').value=b.dataset.v});
   const ap=v=>{o.disc={type:d.type,v};olog(o,`خصم الطلب ${v}${d.type==='pct'?'%':''} بواسطة ${u.name}`);saveOrder(o);closeModal();drawOrder()};
   $('#dok').onclick=()=>{let v=Math.max(0,+$('#dv').value||0);if(d.type==='pct')v=Math.min(100,v);ap(v)};$('#d0').onclick=()=>ap(0)};draw()})}
function custDialog(then){const o=curOrder();if(!o)return;if(then)ui.custThen=then;const dl=otype(o.type).kind==='delivery';
  modal(dl?'🛵 بيانات عميل الدليفري':'👤 بيانات العميل',`<div class="form1" id="custdlg">${custForm(o)}</div><div class="help mt">اكتب الموبايل واضغط بحث: لو العميل مسجل بتظهر بياناته وعناوينه، ولو جديد بيتعمل له ملف تلقائي.</div>`,`<button class="btn pri grow" id="custok">✓ حفظ ومتابعة</button><button class="btn gho" onclick="ui.custThen=null;closeModal();drawOrder()">لاحقًا</button>`);
  $('#custok').onclick=()=>{const c=o.cust;if(c.phone&&!validPhone(c.phone))return toast('رقم الموبايل لازم 11 رقم ويبدأ بـ 010/011/012/015','err');
    if(dl){const m=[!c.phone&&'الموبايل',!c.name&&'الاسم',!c.zone&&'المنطقة',!c.address&&'العنوان'].filter(Boolean);if(m.length)return toast('ناقص: '+m.join('، '),'err')}
    closeModal();drawOrder();const t=ui.custThen;ui.custThen=null;if(t)t()}}
function validateOrder(o){if(!o.lines.length){toast('الطلب فارغ','warn');return false}const t=otype(o.type);
  if(o.cust.phone&&!validPhone(o.cust.phone)){toast('رقم الموبايل غير صحيح (11 رقم يبدأ بـ 010/011/012/015)','err');return false}
  if(t.kind==='delivery'){const m=[!o.cust.phone&&'الموبايل',!o.cust.name&&'الاسم',!o.cust.zone&&'المنطقة',!o.cust.address&&'العنوان'].filter(Boolean);if(m.length){toast('بيانات الدليفري ناقصة: '+m.join('، '),'warn');custDialog(ui.pendingAct);return false}}
  if(t.kind==='dinein'&&tableReq(t)&&!o.table){toast('اختر طاولة للطلب','err');ui.pick={mode:'assign',orderId:o.id};go('floor');return false}return true}
function kitchenNow(){const o=curOrder();if(!o)return;ui.pendingAct=kitchenNow;if(!validateOrder(o))return;sendKitchen(o);drawOrder();if(o.table&&S.settings.backToFloor!==false)setTimeout(()=>go('floor'),400)}
function preBill(){const o=curOrder();if(o){olog(o,'طباعة فاتورة مبدئية');saveOrder(o);printReceipt(o)}}
function cancelCurrent(){const o=curOrder();if(!o)return;
  if(!o.lines.length&&!o.kitchen.version){o.state='cancelled';olog(o,'إلغاء طلب فارغ');saveOrder(o);ui.orderId=null;return o.table?go('floor'):renderPOS()}
  cancelOrder(o,()=>{ui.orderId=null;o.table?go('floor'):renderPOS()})}
function cancelOrder(o,after){requirePerm(o.kitchen.version?'cancel':'transfer',u=>askText('إلغاء الطلب #'+o.no,'سبب الإلغاء (إلزامي)',reason=>{
  if(o.kitchen.version){const items=Object.entries(o.kitchen.sent).filter(([,s])=>s.qty).map(([lid,s])=>({...s,lid,delta:-s.qty,op:'إلغاء'}));
    if(items.length){const t={key:o.id+':x',v:o.kitchen.version+1,kind:'cancel',items,at:Date.now(),done:true};o.tickets.forEach(x=>x.done=true);o.tickets.push(t);printKitchenTicket(o,t)}}
  o.state='cancelled';olog(o,'إلغاء — '+reason+' (بموافقة '+u.name+')');audit('إلغاء طلب: '+reason,'#'+o.no,u);saveOrder(o);toast('تم إلغاء الطلب #'+o.no,'warn');after&&after()},{chips:['العميل ألغى','خطأ في الإدخال','تأخير','صنف غير متوفر']}))}

/* ---------- move items / split bill ---------- */
function pickerHTML(o,picks,max){return`<table class="tbl">${o.lines.map(l=>`<tr><td><b>${esc(l.name)}</b>${l.mods.length?`<div class="help">${l.mods.map(m=>esc(m.name)).join('، ')}</div>`:''}</td><td class="muted">${fmt(l.qty)}</td>
  <td><div class="stepper sm"><button data-l="${l.id}" data-d="-1">−</button><span>${fmt(picks[l.id]||0)}</span><button data-l="${l.id}" data-d="1">+</button><button class="all" data-l="${l.id}" data-d="all">الكل</button></div></td><td class="l">${fmt(lineUnit(l)*(picks[l.id]||0))}</td></tr>`).join('')}</table>`}
function bindPicker(o,picks,redraw){$$('[data-l]').forEach(b=>b.onclick=()=>{const l=o.lines.find(x=>x.id===b.dataset.l);picks[l.id]=b.dataset.d==='all'?l.qty:Math.min(l.qty,Math.max(0,(picks[l.id]||0)+ +b.dataset.d));redraw()})}
function moveDialog(){const o=curOrder();if(!o)return;requirePerm('transfer',()=>{const picks={};let target='new';
  const draw=()=>{const others=openOrders().filter(x=>x.id!==o.id);
   modal('↔ نقل أصناف لفاتورة أخرى',`<div class="lbl">اختر الأصناف والكمية</div>${pickerHTML(o,picks)}
   <div class="lbl">إلى</div><select class="inp" id="mvt"><option value="new">＋ طلب جديد (${esc(otype(o.type).name)})</option>${tablesOn()?S.tables.filter(t=>t.active&&t.id!==o.table).map(t=>`<option value="t${t.id}" ${target==='t'+t.id?'selected':''}>🍽 طاولة ${esc(t.name)}${openOrders().some(x=>x.table==t.id)?' (مشغولة)':''}</option>`).join(''):''}
    ${others.filter(x=>!x.table).map(x=>`<option value="${x.id}" ${target===x.id?'selected':''}>🧾 طلب #${x.no} — ${esc(otype(x.type).name)}</option>`).join('')}</select>`,
   `<button class="btn pri" id="mvok">نقل</button><button class="btn gho" onclick="closeModal()">إلغاء</button>`,'wide');
   bindPicker(o,picks,()=>{target=$('#mvt').value;draw()});$('#mvt').onchange=e=>target=e.target.value;
   $('#mvok').onclick=()=>{if(!Object.values(picks).some(Boolean))return toast('اختر صنفًا واحدًا على الأقل','warn');target=$('#mvt').value;let dst;
     if(target==='new'){dst=newOrder(o.type,null)}else if(target[0]==='t'){const tid=+target.slice(1);dst=openOrders().find(x=>x.table==tid)||newOrder(S.orderTypes.find(t=>t.kind==='dinein').id,tid)}else dst=ord(target);
     moveLines(o,picks,dst);closeModal();toast('تم نقل الأصناف إلى طلب #'+dst.no,'ok');if(!o.lines.length){o.state='cancelled';olog(o,'أُغلق بعد نقل كل الأصناف');saveOrder(o);ui.orderId=dst.id}ui.sel=null;renderPOS()}};draw()})}
function splitDialog(){const o=curOrder();if(!o)return;requirePerm('transfer',()=>{const picks={};
  const draw=()=>{const part=sum(o.lines,l=>lineUnit(l)*(picks[l.id]||0));modal('✂ تقسيم الفاتورة',`<div class="help mb">حدد ما سيدفعه هذا العميل الآن، والباقي يبقى في الطلب الأصلي.</div>${pickerHTML(o,picks)}
   <div class="tl fin mt"><span>قيمة الجزء</span><span>${money(part)}</span></div><div class="row mt"><span class="help">تقسيم بالتساوي على:</span>${[2,3,4].map(n=>`<button class="chip" data-eq="${n}">${n}</button>`).join('')}</div>`,
   `<button class="btn ok" id="spok">💰 دفع الجزء المحدد</button><button class="btn gho" onclick="closeModal()">إلغاء</button>`,'wide');
   bindPicker(o,picks,draw);
   $$('[data-eq]').forEach(b=>b.onclick=()=>{const n=+b.dataset.eq;o.lines.forEach(l=>picks[l.id]=r2(l.qty/n));draw()});
   $('#spok').onclick=()=>{if(!Object.values(picks).some(Boolean))return toast('اختر أصنافًا للتقسيم','warn');
     if(o.lines.every(l=>(picks[l.id]||0)>=l.qty))return toast('اخترت الطلب كله — استخدم زر الدفع مباشرة','warn');
     const dst=newOrder(o.type,o.table,0);dst.cust={...o.cust};dst.splitFrom=o.no;moveLines(o,picks,dst);closeModal();ui.returnTo=o.id;ui.orderId=dst.id;startPay()}};draw()})}
function transferTable(){const o=curOrder();if(!o)return;ui.pick={mode:'transfer',orderId:o.id};go('floor')}

/* ---------- floor plan ---------- */
function renderFloor(){const fl=S.floors.filter(f=>f.active);if(!ui.floor||!fl.some(f=>f.id==ui.floor))ui.floor=(fl[0]||{}).id;const pk=ui.pick;
  const ts=S.tables.filter(t=>t.active&&t.floor==ui.floor);
  $('#page').innerHTML=`<div class="content">${pk?`<div class="banner">${pk.mode==='transfer'?'🔀 اختر الطاولة الجديدة لطلب #'+ord(pk.orderId).no+' (اختيار طاولة مشغولة = دمج)':'🍽 اختر طاولة للطلب #'+ord(pk.orderId).no}<button class="btn sm gho" onclick="ui.pick=null;go('pos')">إلغاء</button></div>`:''}
   <div class="row mb"><div class="tabs">${fl.map(f=>`<button class="${f.id==ui.floor?'on':''}" onclick="ui.floor=${f.id};renderFloor()">${esc(f.name)} <small>${S.tables.filter(t=>t.active&&t.floor==f.id&&openOrders().some(o=>o.table==t.id)).length}/${S.tables.filter(t=>t.active&&t.floor==f.id).length}</small></button>`).join('')}</div><div class="grow"></div>
   <button class="btn gho" onclick="ui.orderId=null;ui.nextType=defaultType();go('pos')">🛍️ طلب بدون طاولة</button></div>
   <div class="floor">${ts.map(t=>{const os=openOrders().filter(o=>o.table==t.id),tot=sum(os,o=>totals(o).total),ready=os.some(o=>o.stage==='ready'),m=os.length?Math.floor((Date.now()-Math.min(...os.map(o=>o.at)))/60000):0;
    return`<button class="tbl-c ${os.length?'busy':''} ${ready?'ready':''} ${pk&&pk.mode==='transfer'&&os.some(o=>o.id===pk.orderId)?'self':''}" onclick="tapTable(${t.id})"><b>${esc(t.name)}</b><small>👥 ${os.length?sum(os,o=>o.guests)+'/':''}${t.seats}</small>
    ${os.length?`<span class="tt">${money(tot)}</span><small>⏱ ${m} د${os.length>1?' • '+os.length+' فواتير':''}${ready?' • ✅ جاهز':''}</small>`:'<small class="free">متاحة</small>'}</button>`}).join('')||'<div class="empty"><i>🍽</i>لا توجد طاولات — أضفها من الإعدادات</div>'}</div></div>`}
function tapTable(tid){const os=openOrders().filter(o=>o.table==tid),pk=ui.pick,t=table(tid);
  if(pk){const o=ord(pk.orderId);ui.pick=null;
    if(pk.mode==='assign'){if(os.length&&!confirm('الطاولة مشغولة — إضافة فاتورة منفصلة عليها؟'))return renderFloor();o.table=tid;o.type=S.orderTypes.find(x=>x.kind==='dinein').id;olog(o,'تعيين طاولة '+t.name);saveOrder(o);ui.orderId=o.id;return go('pos')}
    if(os.some(x=>x.id===o.id))return go('pos');
    if(os.length)return confirmBox(`دمج طلب #${o.no} مع طلب #${os[0].no} على طاولة ${t.name}؟`,()=>{mergeOrders(o,os[0]);ui.orderId=os[0].id;toast('تم الدمج','ok');go('pos')},'دمج','pri');
    const from=table(o.table);o.table=tid;olog(o,`نقل من طاولة ${from?from.name:'-'} إلى ${t.name}`);saveOrder(o);ui.orderId=o.id;toast('تم نقل الطلب إلى طاولة '+t.name,'ok');return go('pos')}
  if(os.length===1){ui.orderId=os[0].id;ui.sel=null;return go('pos')}
  if(os.length>1)return modal('طاولة '+esc(t.name),os.map(o=>`<button class="btn gho w mb" onclick="closeModal();ui.orderId='${o.id}';go('pos')">#${o.no} — ${money(totals(o).total)} — ${o.lines.length} أصناف</button>`).join('')+`<button class="btn pri w" onclick="closeModal();newTableOrder(${tid})">＋ فاتورة جديدة على الطاولة</button>`);
  newTableOrder(tid)}
function newTableOrder(tid){const dt=S.orderTypes.find(x=>x.active&&x.kind==='dinein')||S.orderTypes.find(x=>x.kind==='dinein');const mk=g=>{const o=newOrder(dt.id,tid,g);ui.orderId=o.id;ui.sel=null;go('pos')};
  if(dt.askGuests!==false){ui.orderId=null;askText('👥 طاولة '+esc(table(tid).name),'عدد الأفراد',v=>mk(+v||0),{type:'number',required:false,chips:['1','2','3','4','5','6']})}else mk(0)}

/* ---------- payment screen ---------- */
function startPay(){const o=curOrder();ui.pendingAct=startPay;if(!o||!validateOrder(o))return;if(!curSession()&&S.settings.requireSession)return toast('لا توجد جلسة مفتوحة','err');
  const pm=S.payments.filter(p=>p.active);ui.pay={id:o.id,lines:[],sel:-1,buf:''};const d=pm.find(p=>p.cash)||pm[0];if(d){payAdd(d.name,true);ui.pay.auto=true}go('payment')}
const payRem=()=>{const o=ord(ui.pay.id);return r2(totals(o).total-sum(ui.pay.lines,l=>l.amount))};
function payAdd(method,silent){const P=ui.pay;if(P.auto&&P.lines.length===1&&!P.buf){P.lines=[]}P.auto=false;const rem=payRem();P.lines.push({method,amount:Math.max(0,rem)});P.sel=P.lines.length-1;P.buf='';if(!silent)renderPayment()}
function renderPayment(){const P=ui.pay,o=ord(P.id);if(!o)return go('pos');const t=totals(o),paid=sum(P.lines,l=>l.amount),rem=r2(t.total-paid),cashIn=sum(P.lines.filter(l=>(S.payments.find(m=>m.name===l.method)||{}).cash),l=>l.amount);
  const change=rem<0?r2(-rem):0;const ty=otype(o.type),tb=table(o.table);
  $('#page').innerHTML=`<div class="payscr"><section class="pcol"><div class="row"><button class="btn gho" onclick="ui.pay=null;go('pos')">⬅ رجوع للطلب</button><div class="grow"></div><span class="pill">#${o.no} • ${esc(ty.name)}${tb?' • طاولة '+esc(tb.name):''}</span></div>
   <div class="ptotal"><small>الإجمالي المطلوب</small><b>${money(t.total)}</b></div>
   <div class="lbl">طرق الدفع</div><div class="meth">${S.payments.filter(p=>p.active).map(p=>`<button onclick="payAdd('${esc(p.name)}')">${p.icon||''}<span>${esc(p.name)}</span></button>`).join('')}</div>
   <div class="lbl">الدفعات</div><div class="plines">${P.lines.map((l,i)=>`<div class="pl ${i===P.sel?'sel':''}" onclick="ui.pay.sel=${i};ui.pay.buf='';renderPayment()"><span>${esc(l.method)}</span><b>${money(l.amount)}</b><button onclick="event.stopPropagation();ui.pay.lines.splice(${i},1);ui.pay.sel=ui.pay.lines.length-1;renderPayment()">✕</button></div>`).join('')||'<div class="help">اختر طريقة دفع للبدء</div>'}</div>
   <div class="pstat ${change?'chg':rem>0?'rem':'okp'}"><span>${change?'الباقي للعميل':rem>0?'المتبقي':'✓ مدفوع بالكامل'}</span><b>${change?money(change):rem>0?money(rem):''}</b></div></section>
  <section class="pcol"><div class="disp"><small>${P.sel>=0?esc(P.lines[P.sel].method):'—'}</small><span>${P.sel>=0?(P.buf||fmt(P.lines[P.sel].amount)):'0'}</span></div>
   <div class="quick">${[['بالظبط','exact'],['+10',10],['+20',20],['+50',50],['+100',100],['+200',200]].map(([l,v])=>`<button onclick="payQuick('${v}')">${l}</button>`).join('')}</div>
   <div class="keys">${['1','2','3','4','5','6','7','8','9','.','0','⌫'].map(k=>`<button onclick="payKey('${k}')">${k}</button>`).join('')}</div>
   <button class="payb mt" id="validate" onclick="validatePay()" ${rem>0.009||!P.lines.length||(change&&change>cashIn+0.009)?'disabled':''}><span>✓ تأكيد الدفع</span><span>Enter</span></button></section></div>`}
function payKey(k){const P=ui.pay;P.auto=false;if(P.sel<0)return toast('اختر طريقة الدفع أولًا','warn');if(k==='⌫')P.buf=P.buf.slice(0,-1);else{if(k==='.'&&P.buf.includes('.'))return;P.buf=(P.buf+k).slice(0,9)}P.lines[P.sel].amount=+P.buf||0;renderPayment()}
function payQuick(v){const P=ui.pay;P.auto=false;if(P.sel<0){const c=S.payments.find(p=>p.active&&p.cash);if(!c)return;payAdd(c.name,true)}const l=P.lines[P.sel];
  if(v==='exact'){l.amount=r2(Math.max(0,l.amount+payRem()));P.buf=''}else{l.amount=r2((P.buf?l.amount:0)+ +v);P.buf=String(l.amount)}renderPayment()}
async function validatePay(){const P=ui.pay,o=ord(P.id),t=totals(o);let paid=sum(P.lines,l=>l.amount);if(paid<t.total-0.009)return toast('المبلغ المدفوع أقل من الإجمالي','err');
  let change=r2(paid-t.total);const cashLines=P.lines.filter(l=>(S.payments.find(m=>m.name===l.method)||{}).cash);
  if(change>sum(cashLines,l=>l.amount)+0.009)return toast('لا يمكن رد باقي من دفع غير نقدي','err');
  let left=change;o.payments=P.lines.filter(l=>l.amount>0).map(l=>({method:l.method,tendered:l.amount,amount:l.amount,at:Date.now(),by:ui.user.name}));
  for(const p of [...o.payments].reverse()){if(left<=0)break;if((S.payments.find(m=>m.name===p.method)||{}).cash){const d=Math.min(left,p.amount);p.amount=r2(p.amount-d);left=r2(left-d)}}
  o.change=change;await finalizeOrder(o);const usedCash=cashLines.length>0;
  if(S.settings.autoPrintReceipt)printReceipt(o,{drawer:usedCash});else if(usedCash&&S.settings.openDrawerOnCash){const p=printersFor('cashier').find(p=>p.conn==='lan');if(p&&IS_NATIVE)azposNative.drawer(p)}
  ui.pay=null;ui.lastPaid=o.id;ui.orderId=null;ui.sel=null;go('receipt')}
function renderReceipt(){const o=ord(ui.lastPaid);if(!o)return go('pos');const back=ui.returnTo&&ord(ui.returnTo)&&ord(ui.returnTo).state==='open';
  $('#page').innerHTML=`<div class="content center"><div class="card rcpt-card"><div class="c"><div class="okc">✓</div><h2>تم الدفع — طلب #${o.no}</h2>${o.change?`<div class="pstat chg"><span>الباقي للعميل</span><b>${money(o.change)}</b></div>`:''}</div>
  <div class="rcpt">${receiptBody(o)}</div><div class="row mt"><button class="btn pri grow xl-btn" id="newo" onclick="afterReceipt()">${back?'⬅ رجوع للطلب الأصلي':o.table?'🍽 الطاولات':'🛒 طلب جديد'} (Enter)</button><button class="btn gho" onclick="printReceipt(ord('${o.id}'))">🖨 طباعة</button></div></div></div>`}
function afterReceipt(){const o=ord(ui.lastPaid);if(ui.returnTo&&ord(ui.returnTo)&&ord(ui.returnTo).state==='open'){ui.orderId=ui.returnTo;ui.returnTo=null;return go('pos')}ui.returnTo=null;
  if(o&&o.table&&tablesOn())return go('floor');ui.nextType=o?o.type:null;go('pos')}
function toggleLayout(){S.settings.layout=S.settings.layout==='touch'?'standard':'touch';saveSettings();render()}
