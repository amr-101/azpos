/* ================= AZPOS core: utils, storage, state, permissions, dialogs ================= */
'use strict';
const APP_VERSION='__VERSION__';
const LOGO='__LOGO_SRC__'; // AZPOS logo (data URL) injected by scripts/build-html.js // injected from package.json by scripts/build-html.js
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const r2=n=>Math.round((+n||0)*100)/100;
const fmt=n=>r2(n).toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:2});
const money=n=>fmt(n)+' '+(S.settings.currency||'ج.م');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const nextId=col=>Math.max(0,...S[col].map(x=>+x.id||0))+1;
const time=t=>new Date(t).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'});
const dtime=t=>new Date(t).toLocaleString('ar-EG',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const dayKey=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const sum=(a,f)=>r2(a.reduce((s,x)=>s+(+f(x)||0),0));
const IS_NATIVE=!!window.azposNative;

/* ---------- storage adapters: Electron → SQLite file ; browser → IndexedDB ---------- */
const IdbStore={
  db:null,
  open(){return new Promise((res,rej)=>{const r=indexedDB.open('azpos',1);r.onupgradeneeded=()=>{r.result.createObjectStore('docs');r.result.createObjectStore('files')};r.onsuccess=()=>{this.db=r.result;res()};r.onerror=()=>rej(r.error)})},
  req(r){return new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})},
  async load(){if(!this.db)await this.open();const tx=this.db.transaction(['docs','files']);
    const [keys,vals,fk,fv]=await Promise.all([this.req(tx.objectStore('docs').getAllKeys()),this.req(tx.objectStore('docs').getAll()),this.req(tx.objectStore('files').getAllKeys()),this.req(tx.objectStore('files').getAll())]);
    const cols={};keys.forEach((k,i)=>{const c=k.split('\u0001')[0];(cols[c]||=[]).push(vals[i])});const files={};fk.forEach((k,i)=>files[k]=fv[i]);return{cols,files}},
  apply(ops){return new Promise((res,rej)=>{const tx=this.db.transaction('docs','readwrite'),st=tx.objectStore('docs');
    for(const o of ops){if(o.op==='replace')st.delete(IDBKeyRange.bound(o.col+'\u0001',o.col+'\u0002'));
      if(o.op==='put'||o.op==='replace')o.docs.forEach(d=>st.put(d,o.col+'\u0001'+d.id));if(o.op==='del')o.ids.forEach(id=>st.delete(o.col+'\u0001'+id))}
    tx.oncomplete=()=>res(true);tx.onerror=()=>rej(tx.error)})},
  putFile(id,url){const tx=this.db.transaction('files','readwrite');tx.objectStore('files').put(url,id);return this.req(tx.objectStore('files').get(id))},
  delFile(id){const tx=this.db.transaction('files','readwrite');tx.objectStore('files').delete(id);return Promise.resolve(true)}
};
const Store=IS_NATIVE?{load:()=>azposNative.load(),apply:o=>azposNative.apply(o),putFile:(i,u)=>azposNative.putFile(i,u),delFile:i=>azposNative.delFile(i)}:IdbStore;

/* ---------- persistence queue (batched into one DB transaction) ---------- */
let S=null,FILES={};const queue=new Map();let flushTimer=null,flushing=Promise.resolve();
const SINGLE=['settings'];
function persist(col,doc){if(doc===undefined){queue.set(col+'*',{op:'replace',col,docs:null})}else queue.set(col+':'+doc.id,{op:'put',col,docs:[doc]});schedule()}
function unpersist(col,id){queue.set(col+':'+id,{op:'del',col,ids:[id]});schedule()}
function saveSettings(){persist('settings',S.settings)}
function schedule(){clearTimeout(flushTimer);flushTimer=setTimeout(flush,120)}
function flush(){clearTimeout(flushTimer);if(!queue.size)return flushing;
  const ops=[...queue.values()].map(o=>o.op==='replace'?{op:'replace',col:o.col,docs:S[o.col].map(d=>JSON.parse(JSON.stringify(d)))}:{...o,docs:o.docs&&o.docs.map(d=>JSON.parse(JSON.stringify(d)))});queue.clear();
  flushing=flushing.then(()=>Store.apply(ops)).catch(e=>{console.error(e);toast('⚠ فشل الحفظ في قاعدة البيانات: '+e.message,'err')});return flushing}
window.addEventListener('beforeunload',()=>flush());

/* ---------- permissions ---------- */
const PERM_GROUPS=[
 ['الشاشات',{p_pos:'شاشة البيع',p_floor:'الطاولات',p_orders:'الطلبات',p_kitchen:'شاشة المطبخ',p_drivers:'طلبات السائقين',p_customers:'العملاء',p_session:'الصندوق والجلسة الحالية',p_sessions:'سجل الجلسات',p_dashboard:'داشبورد المدير',p_purchases:'المشتريات والموردين',p_expenses:'المصروفات',stock:'المخزون والتوالف',reports:'التقارير'}],
 ['عمليات البيع',{discount:'خصم',price:'تعديل السعر',void:'حذف/تقليل صنف أُرسل للمطبخ',cancel:'إلغاء طلب',refund:'مرتجع',reprint:'إعادة طباعة',transfer:'نقل وتقسيم ودمج',delivery:'تعيين سائق وحالة التوصيل',customer_edit:'إضافة وتعديل العملاء',cost:'رؤية التكلفة والربح'}],
 ['الصندوق',{open_session:'فتح جلسة',cash:'إيداع/سحب نقدية',drawer:'فتح الدرج',close:'إنهاء الجلسة'}],
 ['الإعدادات',{'set:app':'إعدادات التطبيق','set:prefs':'التفضيلات','set:printers':'الطابعات','set:payments':'طرق الدفع','set:types':'أنواع الطلبات','set:tables':'الصالات والطاولات','set:products':'المنتجات','set:categories':'أقسام المنتجات','set:stockCats':'أقسام المخزن','set:stockItems':'خامات المخزن','set:uoms':'وحدات القياس','set:mods':'الإضافات والملاحظات','set:coupons':'قسائم الخصم','set:delivery':'التوصيل والسائقين','set:users':'المستخدمين','set:roles':'الصلاحيات','set:tax':'الضرائب','set:logs':'السجلات','set:data':'النسخ الاحتياطي','set:about':'التحديثات','set:features':'الميزات (تفعيل/إلغاء)','set:suppliers':'الموردين','set:expenseCats':'بنود المصروفات','set:loyalty':'نقاط الولاء','set:offers':'العروض'}]];
const PERMS=Object.assign({},...PERM_GROUPS.map(g=>g[1]));
const STAFF_PERMS=['p_pos','p_floor','p_orders','p_kitchen','p_drivers','p_customers','p_session','open_session','transfer','delivery','customer_edit','set:about'];
const FEATURES=[['dashboard','📈 داشبورد المدير','شاشة ملخص سريع لمبيعات اليوم والتنبيهات'],['purchases','🚚 المشتريات والموردين','فواتير شراء الخامات وترحيلها للمخزن وأرصدة الموردين'],['expenses','💸 المصروفات والأرباح','تسجيل المصروفات وتقرير الأرباح والخسائر'],
 ['loyalty','🎁 نقاط الولاء','العميل يجمع نقاط مع كل طلب ويستبدلها بخصم'],['offers','🏷 العروض','خصومات تلقائية بمواعيد (Happy Hour) على أصناف أو أقسام'],['modRecipes','🧂 وصفة للإضافات','الإضافات (زي جبنة زيادة) تسحب من الخامات وتدخل في التكلفة']];
const feat=k=>!!((S&&S.settings.features)||{})[k];
const DEFAULT_EXP_CATS=()=>['إيجار','كهرباء','مياه وغاز','مرتبات','صيانة','تسويق','نثريات'].map((n,i)=>({id:i+1,name:n,active:true}));
const validPhone=v=>/^01[0125]\d{8}$/.test(String(v||'').trim());
const custByPhone=ph=>S.customers.find(c=>c.phone===String(ph||'').trim());
function upsertCustomer(d){let c=custByPhone(d.phone);if(!validPhone(d.phone))return null;
  if(!c){c={id:d.phone,phone:d.phone,name:d.name||'',addresses:[],notes:'',createdAt:Date.now(),createdBy:(ui.user||{}).name||''};S.customers.push(c);audit('عميل جديد '+c.name,c.phone)}
  if(d.name)c.name=d.name;if(d.address&&!c.addresses.some(a=>a.address===d.address&&a.zone==d.zone))c.addresses.push({id:uid(),label:d.label||'عنوان '+(c.addresses.length+1),address:d.address,zone:d.zone||''});
  persist('customers',c);return c}
const ui={page:'login',user:null,orderId:null,cat:null,q:'',sel:null,npMode:'qty',npBuf:'',sub:null,floor:null,
  rf:{from:dayKey(Date.now()),to:dayKey(Date.now()),user:'',type:'',pm:'',cat:'',session:'',tab:'summary'},of:{from:dayKey(Date.now()),to:dayKey(Date.now()),state:'',q:''},
  pin:'',pinCb:null,pinUser:null,fails:0,lockUntil:0,pay:null,pick:null,modalStack:0};
const posName=()=>S.settings.posName||'POS';
const role=u=>S.roles.find(r=>r.id===u.role)||{perms:[]};
const can=(p,u=ui.user)=>!!u&&role(u).perms.includes(p);
function audit(action,ref='',by){S.audit.unshift({id:uid(),at:Date.now(),user:(by||ui.user||{}).name||'-',action,ref});if(S.audit.length>3000)S.audit.length=3000;persist('audit',S.audit[0])}

async function hashPin(pin){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('azpos:'+pin));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}

/* ---------- toast & modal ---------- */
function toast(msg,type='',act){const t=document.createElement('div');t.className='toast '+type;t.innerHTML=`<span>${esc(msg)}</span>`;
  if(act){const b=document.createElement('button');b.textContent=act.label;b.onclick=()=>{act.fn();t.remove()};t.appendChild(b)}
  $('#toasts').appendChild(t);setTimeout(()=>t.remove(),act?6000:type==='err'?4500:2600)}
function modal(title,body,foot='',cls=''){const ae=document.activeElement;if(ae&&ae!==document.body&&$('#modal').contains(ae))ae.blur(); // flush pending 'change' before replacing the DOM
  $('#modal').innerHTML=`<div class="ov" onmousedown="if(event.target===this&&!this.dataset.lock)closeModal()"><div class="md ${cls}" role="dialog"><div class="mh"><h3>${title}</h3><button class="x" onclick="closeModal()" aria-label="إغلاق">✕</button></div><div class="mbd">${body}</div>${foot?`<div class="mf">${foot}</div>`:''}</div></div>`;
  const f=$('#modal [autofocus]');if(f)setTimeout(()=>f.focus(),30)}
function closeModal(){$('#modal').innerHTML='';ui.pinCb=null}
const isModal=()=>!!$('#modal').innerHTML;
function confirmBox(msg,fn,label='تأكيد',cls='dan'){modal('تأكيد',`<p class="big-p">${esc(msg)}</p>`,`<button class="btn ${cls}" id="cfm">${label}</button><button class="btn gho" onclick="closeModal()">رجوع</button>`);$('#cfm').onclick=()=>{closeModal();fn()}}
function askText(title,label,fn,{ph='',val='',required=true,type='text',chips=[]}={}){
  modal(title,`<div class="fld"><label>${label}</label><input id="askt" type="${type}" placeholder="${esc(ph)}" value="${esc(val)}" autofocus></div>${chips.length?`<div class="chips mt">${chips.map(c=>`<button class="chip" onclick="$('#askt').value=this.textContent">${esc(c)}</button>`).join('')}</div>`:''}`,
  `<button class="btn pri" id="askok">حفظ</button><button class="btn gho" onclick="closeModal()">رجوع</button>`);
  const i=$('#askt'),go=()=>{const v=i.value.trim();if(required&&!v){i.classList.add('shake');return}closeModal();fn(v)};$('#askok').onclick=go;i.onkeydown=e=>{if(e.key==='Enter')go()}}

/* ---------- PIN pad (login + manager override) ---------- */
const dotsHTML=()=>[0,1,2,3].map(i=>`<i class="${ui.pin.length>i?'f':''}"></i>`).join('');
function pinPad(){return`<div class="dots" id="dots">${dotsHTML()}</div><div class="keys">${[1,2,3,4,5,6,7,8,9].map(k=>`<button onclick="pinKey('${k}')">${k}</button>`).join('')}<button onclick="pinKey('c')" class="kf">مسح</button><button onclick="pinKey('0')">0</button><button onclick="pinKey('b')">⌫</button></div>`}
async function pinKey(k){if(Date.now()<ui.lockUntil)return toast('تم القفل مؤقتًا بسبب محاولات خاطئة — انتظر '+Math.ceil((ui.lockUntil-Date.now())/1000)+' ث','err');
  if(k==='c')ui.pin='';else if(k==='b')ui.pin=ui.pin.slice(0,-1);else if(ui.pin.length<4)ui.pin+=k;
  const d=$('#dots');if(d)d.innerHTML=dotsHTML();
  if(ui.pin.length===4&&ui.pinCb){const p=ui.pin;ui.pin='';const ok=await ui.pinCb(await hashPin(p));
    if(!ok){ui.fails++;if(ui.fails>=5){ui.lockUntil=Date.now()+30000;ui.fails=0}const d=$('#dots');if(d){d.classList.add('shake');d.innerHTML=dotsHTML();setTimeout(()=>d.classList.remove('shake'),400)}toast('رمز غير صحيح','err')}else ui.fails=0}}
function requirePerm(p,fn){if(can(p))return fn(ui.user);ui.pin='';
  modal('🔒 '+esc(PERMS[p]),`<p class="help c">هذا الإجراء يحتاج موافقة مستخدم لديه صلاحية "${esc(PERMS[p])}"</p>${pinPad()}`);
  ui.pinCb=h=>{const u=S.users.find(u=>u.active&&u.pin===h&&can(p,u));if(!u)return false;closeModal();audit('موافقة: '+PERMS[p],'',u);toast('موافقة: '+u.name,'ok');fn(u);return true}}

/* ---------- images (resized, stored inside the database) ---------- */
function pickImage(cb){const i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=()=>{const f=i.files[0];if(!f)return;
  const r=new FileReader();r.onload=()=>{const img=new Image();img.onload=async()=>{const M=360,s=Math.min(1,M/Math.max(img.width,img.height)),c=document.createElement('canvas');
    c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
    const url=c.toDataURL('image/jpeg',.85),id='img_'+uid();try{await Store.putFile(id,url);FILES[id]=url;cb(id)}catch(e){toast('فشل حفظ الصورة: '+e.message,'err')}};img.onerror=()=>toast('ملف صورة غير صالح','err');img.src=r.result};r.readAsDataURL(f)};i.click()}
function dropImage(id){if(id){delete FILES[id];Store.delFile(id)}}
const imgURL=id=>id&&FILES[id]||'';

/* ---------- seed data (first run) ---------- */
async function seedData(){const pin=await hashPin('1234'),pin2=await hashPin('1111'),pin3=await hashPin('2222');
 const allP=Object.keys(PERMS);
 return{
  settings:{id:'main',name:'مطعم AZ',phone:'01000000000',address:'المنيا — شارع الجمهورية',taxNo:'',logo:'',currency:'ج.م',header:'',footer:'شكرًا لزيارتكم ❤',showLogo:true,
   taxMode:'inclusive',taxRate:14,serviceRate:0,layout:'touch',numpad:true,autoKitchen:true,autoPrintReceipt:true,requireSession:true,startPage:'pos',allowNegative:false,tables:true,askGuests:true,kds:true,openDrawerOnCash:true,posName:'POS 1',accent:'#4636a8',backToFloor:true,seq:1000,retSeq:0,sesSeq:0,setupDone:false},
  roles:[{id:'manager',name:'مدير',perms:allP},{id:'supervisor',name:'مشرف',perms:allP.filter(p=>!p.startsWith('set:')||['set:products','set:categories','set:stockItems','set:about'].includes(p)).filter(p=>p!=='cost')},{id:'cashier',name:'كاشير',perms:STAFF_PERMS},{id:'waiter',name:'ويتر',perms:['p_pos','p_floor','p_kitchen','transfer','set:about']}],
  users:[{id:1,name:'المدير',role:'manager',pin,active:true},{id:2,name:'كاشير 1',role:'cashier',pin:pin2,active:true},{id:3,name:'مشرف الصالة',role:'supervisor',pin:pin3,active:true}],
  categories:[{id:1,name:'ساندوتشات',color:'#155eef',image:'',active:true,sort:1},{id:2,name:'وجبات',color:'#12976b',image:'',active:true,sort:2},{id:3,name:'مشروبات',color:'#0ea5c6',image:'',active:true,sort:3},{id:4,name:'إضافات',color:'#d99016',image:'',active:true,sort:4}],
  modGroups:[{id:1,name:'الحجم',type:'single',required:true,active:true,options:[{id:1,name:'عادي',price:0},{id:2,name:'كبير',price:20}]},
   {id:2,name:'إضافات',type:'multi',required:false,active:true,options:[{id:3,name:'جبنة',price:10},{id:4,name:'صوص زيادة',price:5},{id:5,name:'هالبينو',price:7}]},
   {id:3,name:'المشروب',type:'single',required:true,active:true,options:[{id:6,name:'كولا',price:0},{id:7,name:'سبرايت',price:0},{id:8,name:'عصير',price:10}]}],
  notes:[{id:1,text:'بدون بصل',cats:[],active:true},{id:2,text:'حار',cats:[],active:true},{id:3,text:'بدون صوص',cats:[],active:true},{id:4,text:'بدون مخلل',cats:[1],active:true},{id:5,text:'مقرمش',cats:[],active:true},{id:6,text:'بدون ثلج',cats:[3],active:true}],
  products:[
   {id:1,name:'تيكا دجاج',cat:1,price:85,cost:43,emoji:'🌯',image:'',barcode:'1001',stock:30,track:true,fav:true,active:true,mods:[1,2]},
   {id:2,name:'تيكا لحمة',cat:1,price:110,cost:58,emoji:'🥙',image:'',barcode:'1002',stock:0,track:false,fav:true,active:true,mods:[1,2],recipe:[{item:2,qty:150,uom:'g'},{item:3,qty:1,uom:'pc'},{item:5,qty:30,uom:'ml'}]},
   {id:3,name:'ساندوتش فراخ',cat:1,price:75,cost:36,emoji:'🌮',image:'',barcode:'1003',stock:0,track:false,fav:false,active:true,mods:[2],recipe:[{item:1,qty:120,uom:'g'},{item:3,qty:1,uom:'pc'},{item:5,qty:20,uom:'ml'}]},
   {id:4,name:'وجبة تيكا',cat:2,price:145,cost:78,emoji:'🍱',image:'',barcode:'2001',stock:0,track:false,fav:true,active:true,mods:[3],recipe:[{item:1,qty:200,uom:'g'},{item:3,qty:1,uom:'pc'},{item:6,qty:250,uom:'g'},{item:7,qty:30,uom:'ml'},{item:8,qty:1,uom:'pc'}]},
   {id:5,name:'وجبة عائلية',cat:2,price:320,cost:178,emoji:'🍗',image:'',barcode:'2002',stock:9,track:true,fav:false,active:true,mods:[3]},
   {id:6,name:'بطاطس',cat:4,price:30,cost:12,emoji:'🍟',image:'',barcode:'4001',stock:50,track:true,fav:true,active:true,mods:[1]},
   {id:7,name:'كولا',cat:3,price:20,cost:10,emoji:'🥤',image:'',barcode:'3001',stock:60,track:true,fav:true,active:true,mods:[]},
   {id:8,name:'مياه',cat:3,price:10,cost:4,emoji:'💧',image:'',barcode:'3002',stock:70,track:true,fav:false,active:true,mods:[]},
   {id:9,name:'عصير برتقال',cat:3,price:35,cost:15,emoji:'🍊',image:'',barcode:'3003',stock:4,track:true,fav:false,active:true,mods:[]},
   {id:10,name:'صوص ثومية',cat:4,price:8,cost:2,emoji:'🧄',image:'',barcode:'4002',stock:0,track:false,fav:false,active:true,mods:[]}],
  orderTypes:[{id:1,name:'صالة',icon:'🍽️',kind:'dinein',active:true,tableRequired:false,askGuests:true,serviceRate:''},{id:2,name:'تيك أواي',icon:'🛍️',kind:'takeaway',active:true},{id:3,name:'دليفري',icon:'🛵',kind:'delivery',active:true,custStep:'before'}],
  floors:[{id:1,name:'الصالة الرئيسية',active:true},{id:2,name:'التراس',active:true}],
  tables:[...Array(8)].map((_,i)=>({id:i+1,floor:1,name:String(i+1),seats:4,active:true})).concat([{id:9,floor:2,name:'T1',seats:2,active:true},{id:10,floor:2,name:'T2',seats:6,active:true}]),
  payments:[{id:1,name:'نقدي',icon:'💵',cash:true,active:true},{id:2,name:'فيزا',icon:'💳',cash:false,active:true},{id:3,name:'محفظة',icon:'📱',cash:false,active:true},{id:4,name:'إنستاباي',icon:'🏦',cash:false,active:true}],
  zones:[{id:1,name:'وسط البلد',fee:15,active:true},{id:2,name:'شرق النيل',fee:25,active:true},{id:3,name:'غرب المنيا',fee:20,active:true}],
  drivers:[{id:1,name:'محمد حسن',phone:'01011111111',active:true},{id:2,name:'أحمد علي',phone:'01022222222',active:true}],
  customers:[{id:'01055555555',phone:'01055555555',name:'عميل تجريبي',addresses:[{id:'a1',label:'المنزل',address:'شارع طه حسين، عمارة 5',zone:1},{id:'a2',label:'العمل',address:'برج النيل، الدور 3',zone:2}],notes:'',createdAt:Date.now(),createdBy:'النظام'}],
  suppliers:[{id:1,name:'مورد الدواجن',phone:'01033333333',notes:'',active:true},{id:2,name:'مخبز النور',phone:'01044444444',notes:'',active:true}],purchases:[],supplierPays:[],expenses:[],
  expenseCats:DEFAULT_EXP_CATS(),offers:[{id:1,name:'ساعة السعادة — مشروبات 20%',type:'pct',value:20,products:[],cats:[3],days:[0,1,2,3,4,5,6],from:'15:00',to:'18:00',active:false}],
  coupons:[{id:1,code:'WELCOME10',type:'pct',value:10,active:true},{id:2,code:'VIP50',type:'amt',value:50,active:true}],voids:[],
  uoms:[{id:'kg',name:'كيلو',cat:'وزن',ratio:1,active:true},{id:'g',name:'جرام',cat:'وزن',ratio:0.001,active:true},{id:'l',name:'لتر',cat:'حجم',ratio:1,active:true},{id:'ml',name:'مللي',cat:'حجم',ratio:0.001,active:true},{id:'pc',name:'قطعة',cat:'عدد',ratio:1,active:true},{id:'dz',name:'دستة',cat:'عدد',ratio:12,active:true}],
  stockCats:[{id:1,name:'لحوم ودواجن',active:true},{id:2,name:'خبز وتغليف',active:true},{id:3,name:'صوصات وألبان',active:true},{id:4,name:'خضار وزيوت',active:true}],
  stockItems:[{id:1,name:'صدور فراخ',cat:1,uom:'kg',cost:180,stock:20,min:3,active:true},{id:2,name:'لحم بقري',cat:1,uom:'kg',cost:380,stock:10,min:2,active:true},{id:3,name:'خبز صاج',cat:2,uom:'pc',cost:2,stock:300,min:50,active:true},
   {id:4,name:'جبنة شيدر',cat:3,uom:'kg',cost:300,stock:5,min:1,active:true},{id:5,name:'صوص ثومية',cat:3,uom:'l',cost:60,stock:8,min:2,active:true},{id:6,name:'بطاطس',cat:4,uom:'kg',cost:25,stock:40,min:10,active:true},{id:7,name:'زيت قلي',cat:4,uom:'l',cost:70,stock:20,min:5,active:true},{id:8,name:'علبة تغليف',cat:2,uom:'pc',cost:3,stock:400,min:50,active:true}],
  printers:[],sessions:[],orders:[],returns:[],stockLog:[],audit:[],printJobs:[]
 }}
const COLS=['suppliers','purchases','supplierPays','expenseCats','expenses','offers','uoms','stockCats','stockItems','coupons','voids','roles','users','categories','modGroups','notes','products','orderTypes','floors','tables','payments','zones','drivers','customers','printers','sessions','orders','returns','stockLog','audit','printJobs'];
async function loadState(){const {cols,files}=await Store.load();FILES=files||{};
  if(!cols.settings||!cols.settings.length){S=await seedData();S.settings.permsV=3;S.settings.features=Object.fromEntries(FEATURES.map(f=>[f[0],true]));S.settings.featV=1;S.settings.typesV=1;migrate();persist('settings',S.settings);COLS.forEach(c=>persist(c));await flush();return}
  const seed=await seedData();S={settings:{...seed.settings,...cols.settings[0]}};
  COLS.forEach(c=>S[c]=cols[c]||[]);
  migrate();S.orders.sort((a,b)=>b.at-a.at);S.audit.sort((a,b)=>b.at-a.at);S.stockLog.sort((a,b)=>b.at-a.at);S.printJobs.sort((a,b)=>b.at-a.at);S.returns.sort((a,b)=>b.at-a.at);S.voids.sort((a,b)=>b.at-a.at)}
const prod=id=>S.products.find(p=>p.id==id);
const item=id=>S.stockItems.find(x=>x.id==id);
const uom=id=>S.uoms.find(u=>u.id===id)||{id,name:id,ratio:1,cat:''};
const cat=id=>S.categories.find(c=>c.id==id);
const ord=id=>S.orders.find(o=>o.id===id);
const zone=id=>S.zones.find(z=>z.id==id);
const table=id=>S.tables.find(t=>t.id==id);
const otype=id=>S.orderTypes.find(t=>t.id==id)||{};
const curSession=()=>S.sessions.find(s=>s.status==='open');
const sw=(on,fn,title='')=>`<button class="sw ${on?'on':''}" onclick="${fn}" title="${title}" role="switch" aria-checked="${!!on}"></button>`;
function download(name,data,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click()}
function csv(rows){return'\ufeff'+rows.map(r=>r.map(c=>'"'+String(c??'').replace(/"/g,'""')+'"').join(',')).join('\n')}

/* ---------- data migrations for databases created by older versions ---------- */
function migrate(){const st=S.settings;
  if(!st.featV){st.features=Object.assign(Object.fromEntries(FEATURES.map(f=>[f[0],false])),st.features||{});if(!S.expenseCats.length){S.expenseCats=DEFAULT_EXP_CATS();persist('expenseCats')}st.featV=1;saveSettings()}
  st.loyalty=Object.assign({earnPer:10,pointValue:0.5,minRedeem:20},st.loyalty||{});
  const all=Object.keys(PERMS),sets=all.filter(p=>p.startsWith('set:'));
  if((st.permsV||1)<3){ // v1.0.0–1.0.3 databases: give existing roles the new per-screen permissions
    S.roles.forEach(r=>{let ps=new Set(r.perms);if(r.id==='manager')ps=new Set(all);else if(!r.perms.some(p=>p.startsWith('p_'))){STAFF_PERMS.forEach(p=>ps.add(p));if(ps.has('reports'))ps.add('p_sessions');if(ps.has('settings'))sets.forEach(p=>ps.add(p))}ps.delete('settings');r.perms=[...ps];persist('roles',r)});
    st.permsV=3;st.startPage=st.startPage||'pos';saveSettings()}
  if(!st.typesV){S.orderTypes.forEach(t=>{if(t.kind==='dinein'){if(t.tableRequired===undefined)t.tableRequired=!!st.tableRequired;if(t.askGuests===undefined)t.askGuests=st.askGuests!==false}if(t.kind==='delivery'&&!t.custStep)t.custStep=st.deliveryCustStep||'before';persist('orderTypes',t)});st.typesV=1;saveSettings()}
  const mgr=S.roles.find(r=>r.id==='manager');if(mgr&&all.some(p=>!mgr.perms.includes(p))){mgr.perms=all;persist('roles',mgr)} // manager always has every permission (incl. new ones)
  S.customers.forEach(c=>{if(!c.addresses){c.addresses=c.address?[{id:uid(),label:'العنوان',address:c.address,zone:c.zone||''}]:[];delete c.address;delete c.zone;c.createdAt=c.createdAt||Date.now();persist('customers',c)}})}