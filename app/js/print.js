/* ================= Printing: templates + printer profiles + job log with retry ================= */
function paperCSS(w){w=+w||80;return`<style>@page{size:${w}mm auto;margin:0}*{box-sizing:border-box}html,body{margin:0;background:#fff}body{width:${w===58?'54mm':'74mm'};margin:0 auto;padding:2mm 1mm;font-family:Tahoma,"Segoe UI",Arial,sans-serif;direction:rtl;font-size:${w===58?12:13}px;color:#000;line-height:1.35}
h1,h2{text-align:center;margin:2px 0}.c{text-align:center}table{width:100%;border-collapse:collapse}td{padding:2px 0;vertical-align:top}.l{text-align:left;white-space:nowrap}hr{border:0;border-top:1px dashed #000;margin:5px 0}.b{font-weight:bold}.xl{font-size:26px;font-weight:bold}.lg{font-size:16px;font-weight:bold}.tag{border:2px solid #000;padding:1px 8px;display:inline-block;font-weight:bold}small{font-size:.85em}img.logo{max-width:45%;max-height:70px;display:block;margin:0 auto 4px}h3,h4{text-align:center;margin:4px 0}.kv td:last-child{text-align:left}.rt th,.rt td{border-bottom:1px solid #000;padding:2px 1px;font-size:.9em;text-align:right}.rt .ft td{font-weight:bold;border-top:2px solid #000}.box{border:2px solid #000;padding:4px;margin:4px 0}</style>`}
const doc=(w,body)=>`<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8">${paperCSS(w)}</head><body>${body}</body></html>`;
const modsTxt=l=>l.mods&&l.mods.length?l.mods.map(m=>esc(m.name)).join('، '):'';
function receiptBody(o,{copy=false}={}){const t=o.totals||totals(o),s=S.settings,ty=otype(o.type),tb=table(o.table),z=zone(o.cust.zone);
  return`${s.showLogo&&imgURL(s.logo)?`<img class="logo" src="${imgURL(s.logo)}">`:''}<h2>${esc(s.name)}</h2><div class="c">${esc(s.address)}<br>${esc(s.phone)}${s.taxNo?'<br>رقم ضريبي: '+esc(s.taxNo):''}</div>
  ${s.header?`<div class="c">${esc(s.header)}</div>`:''}${copy?'<div class="c"><span class="tag">نسخة</span></div>':''}<hr>
  <table><tr><td>طلب <b class="lg">#${o.no}</b></td><td class="l">${esc(ty.name||'')}${tb?' — طاولة '+esc(tb.name):''}</td></tr><tr><td colspan="2">${new Date(o.paidAt||o.at).toLocaleString('ar-EG')} — ${esc(o.paidBy||o.user)}</td></tr></table>
  ${ty.kind==='delivery'?`<div>العميل: ${esc(o.cust.name)} — ${esc(o.cust.phone)}<br>${esc(z?z.name+' — ':'')}${esc(o.cust.address)}</div>`:''}<hr>
  <table>${o.lines.map(l=>`<tr><td>${fmt(l.qty)}× ${esc(l.name)}${modsTxt(l)?`<br><small>+ ${modsTxt(l)}</small>`:''}${l.disc?`<br><small>خصم ${l.disc}%</small>`:''}</td><td class="l">${fmt(lineTotal(l))}</td></tr>`).join('')}</table><hr>
  <table><tr><td>المجموع</td><td class="l">${fmt(t.sub)}</td></tr>${t.disc?`<tr><td>الخصم</td><td class="l">-${fmt(t.disc)}</td></tr>`:''}${t.service?`<tr><td>خدمة ${s.serviceRate}%</td><td class="l">${fmt(t.service)}</td></tr>`:''}${t.fee?`<tr><td>التوصيل</td><td class="l">${fmt(t.fee)}</td></tr>`:''}${t.tax?`<tr><td>ضريبة ${s.taxRate}%${s.taxMode==='inclusive'?' (شاملة)':''}</td><td class="l">${fmt(t.tax)}</td></tr>`:''}
  <tr class="lg"><td>الإجمالي</td><td class="l">${money(t.total)}</td></tr>${o.payments.map(p=>`<tr><td>${esc(p.method)}</td><td class="l">${fmt(p.tendered||p.amount)}</td></tr>`).join('')}${o.change?`<tr><td>الباقي</td><td class="l">${fmt(o.change)}</td></tr>`:''}${o.state!=='paid'?`<tr class="b"><td>المطلوب</td><td class="l">${fmt(t.total-paidSum(o))}</td></tr>`:''}</table>
  ${o.note?`<hr><div>ملاحظة: ${esc(o.note)}</div>`:''}<hr><div class="c">${esc(s.footer)}</div><div class="c"><small>AZPOS</small></div>`}
function kitchenBody(o,t,items,{copy=false}={}){const ty=otype(o.type),tb=table(o.table);const lbl={new:'طلب جديد',modify:'⚠ تعديل رقم '+t.v,cancel:'✖ إلغاء الطلب'}[t.kind]||'';
  return`<div class="c xl">#${o.no}</div><div class="c lg">${esc(ty.name||'')}${tb?' — طاولة '+esc(tb.name):''}</div><div class="c"><span class="tag">${lbl}</span>${copy?' <span class="tag">نسخة</span>':''}</div><div class="c">${time(t.at)} — ${esc(o.user)}${o.guests?' — '+o.guests+' أفراد':''}</div><hr>
  <table>${items.map(i=>`<tr><td class="xl" style="width:44px">${t.kind==='new'?fmt(i.delta):(i.delta>0?'+':'')+fmt(i.delta)}</td><td class="lg">${esc(i.name)}${t.kind!=='new'?` <small>(${i.op})</small>`:''}${i.mods&&i.mods.length?`<br><small>+ ${modsTxt(i)}</small>`:''}${i.note?`<br>📝 ${esc(i.note)}`:''}</td></tr>`).join('')}</table>${t.note?`<hr><b>ملاحظة الطلب: ${esc(t.note)}</b>`:''}<hr>`}

/* ---------- printers ---------- */
const printersFor=(role,o)=>S.printers.filter(p=>p.active&&p.role===role&&(!o||!p.types||!p.types.length||p.types.includes(+o.type)));
function browserPrint(html){let f=$('#pf');if(!f){f=document.createElement('iframe');f.id='pf';f.style.cssText='position:fixed;width:0;height:0;border:0;left:-9999px';document.body.appendChild(f)}
  const d=f.contentDocument;d.open();d.write(html);d.close();setTimeout(()=>{try{f.contentWindow.focus();f.contentWindow.print()}catch(e){}window.focus()},250)}
async function runJob(job,printer){const p=printer||S.printers.find(x=>x.id===job.printerId)||{conn:'browser',paper:80,name:'نافذة الطباعة'};
  job.status='printing';let r={ok:true};
  if(p.conn==='browser'||!IS_NATIVE)browserPrint(job.html);else r=await azposNative.print({html:job.html,printer:p,drawer:!!job.drawer});
  job.status=r.ok?'ok':'failed';job.error=r.ok?'':r.error;job.tries=(job.tries||0)+1;persist('printJobs',job);
  if(!r.ok)toast('🖨 فشل الطباعة على "'+p.name+'": '+r.error,'err',{label:'إعادة المحاولة',fn:()=>runJob(job)});return r.ok}
function queueJob(kind,ref,html,printer,drawer){const job={id:uid(),at:Date.now(),kind,ref,printerId:printer?printer.id:null,printer:printer?printer.name:'نافذة الطباعة',html,status:'pending',drawer:!!drawer};
  S.printJobs.unshift(job);if(S.printJobs.length>300){S.printJobs.slice(300).forEach(j=>unpersist('printJobs',j.id));S.printJobs.length=300}persist('printJobs',job);return runJob(job,printer)}
function printReceipt(o,opts={}){const ps=printersFor('cashier',o);const drawer=opts.drawer&&S.settings.openDrawerOnCash;
  if(!ps.length)return queueJob('receipt','#'+o.no,doc(80,receiptBody(o,opts)),null);
  ps.forEach((p,i)=>queueJob('receipt','#'+o.no,doc(p.paper,receiptBody(o,opts)),p,drawer&&i===0))}
function printKitchenTicket(o,t,opts={}){const ps=printersFor('kitchen',o);
  if(!ps.length){if(S.settings.kds)return;return queueJob('kitchen','#'+o.no+' v'+t.v,doc(80,kitchenBody(o,t,t.items,opts)),null)}
  ps.forEach(p=>{const items=p.cats&&p.cats.length?t.items.filter(i=>p.cats.includes(+i.cat)):t.items;if(items.length)queueJob('kitchen','#'+o.no+' v'+t.v,doc(p.paper,kitchenBody(o,t,items,opts)),p)})}
function printHTMLDoc(kind,ref,body){const p=printersFor('cashier')[0];queueJob(kind,ref,doc(p?p.paper:80,body),p||null)}
async function openDrawer(){const p=printersFor('cashier').find(p=>p.conn==='lan');requirePerm('drawer',async u=>{audit('فتح الدرج','',u);
  if(!p||!IS_NATIVE)return toast('فتح الدرج يحتاج طابعة كاشير متصلة بالشبكة (LAN) في نسخة الديسكتوب','warn');const r=await azposNative.drawer(p);toast(r.ok?'تم فتح الدرج':r.error,r.ok?'ok':'err')})}
