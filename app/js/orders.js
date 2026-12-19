/* ================= Order domain logic (no UI) ================= */
const STAGE={'':'—',preparing:'قيد التحضير',ready:'جاهز',served:'تم التقديم',out:'خرج للتوصيل',done:'مكتمل'};
const STATE={open:'مفتوح',paid:'مدفوع',cancelled:'ملغي'};

function newOrder(typeId,tableId=null,guests=0){const s=curSession();
  const o={id:uid(),no:++S.settings.seq,sessionId:s?s.id:null,at:Date.now(),user:ui.user.name,userId:ui.user.id,type:typeId,table:tableId,guests,
    cust:{phone:'',name:'',address:'',zone:'',driver:''},lines:[],note:'',disc:{type:'pct',v:0},state:'open',stage:'',payments:[],change:0,
    kitchen:{version:0,sent:{}},tickets:[],log:[{at:Date.now(),by:ui.user.name,a:'إنشاء الطلب'}],refunded:{}};
  S.orders.unshift(o);saveSettings();saveOrder(o);return o}
const saveOrder=o=>persist('orders',o);
const olog=(o,a)=>o.log.push({at:Date.now(),by:(ui.user||{}).name||'-',a});
const lineUnit=l=>r2(l.price+l.mods.reduce((s,m)=>s+m.price,0));
const lineTotal=l=>r2(lineUnit(l)*l.qty*(1-(l.disc||0)/100));
const svcRate=t=>(t&&t.serviceRate!==''&&t.serviceRate!=null)?+t.serviceRate:(+S.settings.serviceRate||0);
function totals(o){const t=otype(o.type);const gross=sum(o.lines,l=>lineUnit(l)*l.qty),sub=sum(o.lines,lineTotal);
  let disc=o.disc.type==='pct'?sub*Math.min(+o.disc.v||0,100)/100:Math.min(+o.disc.v||0,sub);disc=r2(Math.min(sub,disc+(+o.pointsDisc||0)));
  const base=r2(sub-disc),service=t.kind==='dinein'?r2(base*svcRate(t)/100):0;
  const rate=S.settings.taxMode==='off'?0:(+S.settings.taxRate||0)/100;
  const taxable=base+service,tax=r2(S.settings.taxMode==='exclusive'?taxable*rate:taxable-taxable/(1+rate));
  const fee=t.kind==='delivery'&&zone(o.cust.zone)?+zone(o.cust.zone).fee:0;
  const total=r2(taxable+(S.settings.taxMode==='exclusive'?tax:0)+fee);
  return{gross,lineDisc:r2(gross-sub),sub,disc,service,tax,fee,total,cost:sum(o.lines,l=>(l.cost||0)*l.qty),qty:sum(o.lines,l=>l.qty)}}
const paidSum=o=>sum(o.payments,p=>p.amount);
const sameLine=(l,p,mods,note,d=0)=>l.pid===p.id&&l.note===note&&(+l.disc||0)===d&&l.mods.map(m=>m.id).sort().join()===mods.map(m=>m.id).sort().join();
/* ---------- recipes (BoM) & units of measure ---------- */
const hasRecipe=p=>!!(p&&p.recipe&&p.recipe.length);
function convQty(qty,from,to){const a=uom(from),b=uom(to);if(a.cat&&b.cat&&a.cat!==b.cat)return NaN;return qty*a.ratio/b.ratio}
function recipeCost(rec){return r2(sum(rec||[],r=>{const it=item(r.item);return it?convQty(+r.qty||0,r.uom,it.uom)*it.cost:0}))}
const productCost=p=>hasRecipe(p)?recipeCost(p.recipe):(+p.cost||0);
const modOpt=id=>{for(const g of S.modGroups){const o=g.options.find(x=>x.id==id);if(o)return o}return null};
const modRecs=mods=>feat('modRecipes')?(mods||[]).flatMap(m=>{const o=modOpt(m.id);return o&&o.recipe?o.recipe:[]}):[];
function recipeNeeds(lines){const need={};lines.forEach(l=>{const p=prod(l.pid);const rec=[...(hasRecipe(p)?p.recipe:[]),...modRecs(l.mods)];rec.forEach(r=>{const it=item(r.item);if(it)need[it.id]=(need[it.id]||0)+convQty(+r.qty,r.uom,it.uom)*l.qty})});return need}
/* offers (happy hour): active offer for a product right now */
function activeOffer(p,at=new Date()){if(!feat('offers'))return null;const hm=String(at.getHours()).padStart(2,'0')+':'+String(at.getMinutes()).padStart(2,'0');
  return S.offers.find(f=>f.active&&(!f.days||!f.days.length||f.days.includes(at.getDay()))&&(!f.from||!f.to||(f.from<=f.to?hm>=f.from&&hm<f.to:hm>=f.from||hm<f.to))&&((f.products||[]).includes(p.id)||(f.cats||[]).includes(+p.cat)||(!(f.products||[]).length&&!(f.cats||[]).length)))||null}
function offerDisc(f,unit){if(!f)return 0;return r2(Math.min(100,f.type==='pct'?+f.value:f.type==='amt'?(+f.value/unit*100):Math.max(0,(unit-+f.value)/unit*100)))}
function itemMove(it,qty,type,reason,ref='',unitCost){qty=Math.round(qty*1e4)/1e4;
  if(type==='receive'&&unitCost>=0&&qty>0){const tot=Math.max(0,it.stock)*it.cost+qty*unitCost;it.cost=r2(tot/(Math.max(0,it.stock)+qty))} // average cost (AVCO)
  const m={id:uid(),at:Date.now(),user:(ui.user||{}).name||'-',iid:it.id,name:it.name,uom:it.uom,qty,type,reason,ref,cost:r2(Math.abs(qty)*(type==='receive'&&unitCost>=0?unitCost:it.cost))};
  it.stock=Math.round((it.stock+qty)*1e4)/1e4;S.stockLog.unshift(m);persist('stockLog',m);persist('stockItems',it);return m}
function consumeRecipe(lines,type,ref,reason='',sign=-1){const need=recipeNeeds(lines);for(const iid in need){const it=item(iid);if(it&&need[iid])itemMove(it,sign*need[iid],type,reason,ref)}}
function stockOK(p,addQty,o){if(hasRecipe(p)&&!S.settings.allowNegative){const open=S.orders.filter(x=>x.state==='open').flatMap(x=>x.lines);
    const need=recipeNeeds([...open,{pid:p.id,qty:addQty}]);const short=Object.keys(need).map(item).filter(it=>it&&need[it.id]>it.stock+1e-9);
    if(short.length){toast('خامات غير كافية: '+short.map(it=>it.name+' (متاح '+fmt(it.stock)+' '+uom(it.uom).name+')').join('، '),'warn');return false}return true}
  if(!p.track||S.settings.allowNegative)return true;const inOpen=S.orders.filter(x=>x.state==='open').reduce((s,x)=>s+sum(x.lines.filter(l=>l.pid===p.id),l=>l.qty),0);
  if(inOpen+addQty>p.stock){toast(`الكمية المتاحة من ${p.name}: ${Math.max(0,p.stock-inOpen+ (o?0:0))}`,'warn');return false}return true}
function addProduct(o,p,mods=[],note='',qty=1){if(!stockOK(p,qty,o))return null;const off=activeOffer(p),unit=p.price+mods.reduce((s,m)=>s+m.price,0),odisc=offerDisc(off,unit);
  let l=o.lines.find(l=>sameLine(l,p,mods,note,odisc));
  if(l)l.qty+=qty;else{l={id:uid(),pid:p.id,name:p.name,cat:p.cat,price:p.price,cost:r2(productCost(p)+recipeCost(modRecs(mods))),mods,note,qty,disc:odisc,offer:off?off.name:''};o.lines.push(l)}
  saveOrder(o);return l}
const sentQty=(o,l)=>o.kitchen.sent[l.id]?o.kitchen.sent[l.id].qty:0;
/* set qty; reducing below what the kitchen already received requires 'void' permission */
function setQty(o,l,q,cb){q=Math.max(0,r2(q));const s=sentQty(o,l);
  const doIt=(by)=>{if(q>l.qty){const p=prod(l.pid);if(p&&!stockOK(p,q-l.qty,o))return}if(q<l.qty)recordVoid(o,l,l.qty-q,s>q,by);l.qty=q;if(q===0)o.lines=o.lines.filter(x=>x!==l);saveOrder(o);cb&&cb()};
  if(q<s)return requirePerm('void',u=>{olog(o,`حذف/تقليل ${l.name} بعد الإرسال للمطبخ (${s}→${q}) بموافقة ${u.name}`);doIt(u)});doIt()}
function recordVoid(o,l,qty,after,by){const v={id:uid(),at:Date.now(),user:ui.user.name,approvedBy:by?by.name:'',orderNo:o.no,orderId:o.id,sessionId:o.sessionId,pid:l.pid,name:l.name,qty,amount:r2(lineUnit(l)*qty),after:!!after};S.voids.unshift(v);persist('voids',v)}

/* ---------- kitchen tickets: idempotent per order_id + kitchen_version, modification tickets carry only changes ---------- */
function kitchenDiff(o){const items=[],cur={};o.lines.forEach(l=>cur[l.id]=l);const sent=o.kitchen.sent;
  for(const id in cur){const l=cur[id],s=sent[id],d=l.qty-(s?s.qty:0);
    if(d)items.push({lid:id,name:l.name,cat:l.cat,mods:l.mods,note:l.note,qty:l.qty,delta:d,op:s?(d>0?'زيادة':'تقليل'):'جديد'});
    else if(s&&s.note!==l.note)items.push({lid:id,name:l.name,cat:l.cat,mods:l.mods,note:l.note,qty:l.qty,delta:0,op:'تعديل ملاحظة'})}
  for(const id in sent)if(!cur[id]&&sent[id].qty)items.push({...sent[id],lid:id,qty:0,delta:-sent[id].qty,op:'إلغاء'});return items}
function sendKitchen(o,{quiet=false}={}){const items=kitchenDiff(o);
  if(!items.length){if(!quiet)toast(o.kitchen.version?'✓ الطلب عند المطبخ بالفعل — لا توجد تغييرات جديدة':'الطلب فارغ','warn');return null}
  const v=o.kitchen.version+1,key=o.id+':'+v;if(o.tickets.some(t=>t.key===key))return null;
  o.kitchen.version=v;o.kitchen.sent=Object.fromEntries(o.lines.map(l=>[l.id,{name:l.name,cat:l.cat,mods:l.mods,note:l.note,qty:l.qty}]));
  const t={key,v,kind:v===1?'new':'modify',items,at:Date.now(),done:false,note:o.note};o.tickets.push(t);
  if(!o.stage||o.stage==='ready'||o.stage==='served')o.stage='preparing';olog(o,(v===1?'إرسال للمطبخ':'تذكرة تعديل')+' #'+v);saveOrder(o);
  printKitchenTicket(o,t);if(!quiet)toast(v===1?'👨‍🍳 تم الإرسال للمطبخ':'✎ تذكرة تعديل للمطبخ (التغييرات فقط)','ok');return t}

/* ---------- move / split / merge (kitchen "sent" quantities travel with the items → no duplicate tickets) ---------- */
function moveLines(src,picks,dst){/* picks: {lineId: qty} */
  for(const lid in picks){const q=+picks[lid];if(!q)continue;const l=src.lines.find(x=>x.id===lid);if(!l)continue;const mv=Math.min(q,l.qty);
    const sent=src.kitchen.sent[lid],sMove=sent?Math.min(sent.qty,mv):0;
    const nl={...l,id:uid(),qty:mv,mods:l.mods.map(m=>({...m}))};dst.lines.push(nl);
    if(sMove){dst.kitchen.sent[nl.id]={...sent,qty:sMove};sent.qty-=sMove;if(!sent.qty&&l.qty===mv)delete src.kitchen.sent[lid]}
    l.qty-=mv;if(!l.qty){src.lines=src.lines.filter(x=>x!==l);if(src.kitchen.sent[lid]&&!src.kitchen.sent[lid].qty)delete src.kitchen.sent[lid]}}
  if(Object.keys(dst.kitchen.sent).length&&!dst.kitchen.version){dst.kitchen.version=1;dst.tickets.push({key:dst.id+':1',v:1,kind:'moved',items:[],at:Date.now(),done:true})}
  if(src.stage&&!dst.stage)dst.stage=src.stage;
  olog(src,'نقل أصناف إلى طلب #'+dst.no);olog(dst,'استلام أصناف من طلب #'+src.no);saveOrder(src);saveOrder(dst)}
function mergeOrders(src,dst){const all={};src.lines.forEach(l=>all[l.id]=l.qty);moveLines(src,all,dst);dst.guests=(+dst.guests||0)+(+src.guests||0);
  src.state='cancelled';src.mergedInto=dst.no;olog(src,'دُمج في طلب #'+dst.no);saveOrder(src);saveOrder(dst)}

/* ---------- payment finalize (one DB transaction) ---------- */
async function finalizeOrder(o){const t=totals(o);o.totals=t;o.state='paid';o.paidAt=Date.now();o.paidBy=ui.user.name;o.sessionId=o.sessionId||(curSession()||{}).id;
  consumeRecipe(o.lines,'sale','#'+o.no);
  for(const l of o.lines){const p=prod(l.pid);if(p&&p.track&&!hasRecipe(p)){p.stock=r2(p.stock-l.qty);persist('products',p);
    const m={id:uid(),at:Date.now(),user:ui.user.name,pid:p.id,name:p.name,qty:-l.qty,type:'sale',ref:'#'+o.no,cost:(l.cost||0)*l.qty};S.stockLog.unshift(m);persist('stockLog',m)}}
  if(validPhone(o.cust.phone)){const c=upsertCustomer({phone:o.cust.phone,name:o.cust.name,address:o.cust.address,zone:o.cust.zone});if(c&&!o.cust.addrId){const a=c.addresses.find(x=>x.address===o.cust.address);if(a)o.cust.addrId=a.id}}
  if(feat('loyalty')&&validPhone(o.cust.phone)){const c=custByPhone(o.cust.phone);if(c){const L=S.settings.loyalty;o.pointsEarned=Math.floor(t.total/(+L.earnPer||10));c.points=Math.max(0,(c.points||0)-(o.pointsUsed||0)+o.pointsEarned);persist('customers',c)}}
  if(S.settings.autoKitchen&&kitchenDiff(o).length)sendKitchen(o,{quiet:true});
  if(!o.stage)o.stage=o.tickets.some(x=>!x.done)?'preparing':'done';
  olog(o,'دفع '+money(t.total)+' — '+o.payments.map(p=>p.method).join(' + '));saveOrder(o);await flush()}

/* ---------- refunds ---------- */
async function createRefund(o,picks,{reason,method,restock}){const lines=[];
  for(const lid in picks){const q=+picks[lid];if(!q)continue;const l=o.lines.find(x=>x.id===lid);lines.push({lid,pid:l.pid,name:l.name,cat:l.cat,qty:q,unit:lineTotal(l)/l.qty,cost:l.cost||0})}
  if(!lines.length)return null;const t=o.totals||totals(o);const ratio=t.sub?(t.total-t.fee)/t.sub:1;
  const amount=r2(sum(lines,l=>l.unit*l.qty)*ratio);const s=curSession();
  const R={id:uid(),no:++S.settings.retSeq,orderId:o.id,orderNo:o.no,at:Date.now(),user:ui.user.name,sessionId:s?s.id:null,lines,amount,method,reason,restock,cost:sum(lines,l=>l.cost*l.qty)};
  consumeRecipe(lines,restock?'return':'waste','مرتجع / طلب #'+o.no,restock?'':'مرتجع غير صالح: '+reason,restock?1:-1);
  lines.forEach(l=>{o.refunded[l.lid]=(o.refunded[l.lid]||0)+l.qty;const p=prod(l.pid);
    if(p&&p.track){const m={id:uid(),at:Date.now(),user:ui.user.name,pid:p.id,name:p.name,qty:restock?l.qty:0,type:restock?'return':'waste',ref:'مرتجع #'+R.no+' / طلب #'+o.no,reason:restock?'':'مرتجع غير صالح: '+reason,cost:l.cost*l.qty};
      if(restock){p.stock=r2(p.stock+l.qty);persist('products',p)}else m.qty=-l.qty;S.stockLog.unshift(m);persist('stockLog',m)}});
  if(o.pointsEarned&&validPhone(o.cust.phone)){const c=custByPhone(o.cust.phone);if(c){R.pointsBack=Math.min(c.points||0,Math.round(o.pointsEarned*amount/(t.total||1)));c.points=(c.points||0)-R.pointsBack;persist('customers',c)}}
  S.returns.unshift(R);persist('returns',R);olog(o,'مرتجع #'+R.no+' بقيمة '+money(amount)+' — '+reason);saveOrder(o);saveSettings();audit('مرتجع '+money(amount),'#'+o.no);await flush();return R}

/* ---------- stock moves (receive / count / waste) ---------- */
function stockMove(p,qty,type,reason){const m={id:uid(),at:Date.now(),user:ui.user.name,pid:p.id,name:p.name,qty:r2(qty),type,reason,ref:'',cost:r2(Math.abs(qty)*(p.cost||0))};
  p.stock=r2(p.stock+qty);S.stockLog.unshift(m);persist('stockLog',m);persist('products',p);audit({receive:'إضافة مخزون',count:'جرد',waste:'هالك'}[type]+' '+p.name+' ('+fmt(qty)+')')}

/* ---------- sessions & cash ---------- */
function sessionCash(s){const cashNames=S.payments.filter(p=>p.cash).map(p=>p.name);
  const os=S.orders.filter(o=>o.sessionId===s.id&&o.state==='paid');
  const sales=sum(os.flatMap(o=>o.payments).filter(p=>cashNames.includes(p.method)),p=>p.amount);
  const refunds=sum(S.returns.filter(r=>r.sessionId===s.id&&cashNames.includes(r.method)),r=>r.amount);
  const ins=sum(s.moves.filter(m=>m.type==='in'),m=>m.amount),outs=sum(s.moves.filter(m=>m.type==='out'),m=>m.amount);
  return{opening:+s.opening,sales,refunds,ins,outs,expected:r2(+s.opening+sales-refunds+ins-outs)}}
