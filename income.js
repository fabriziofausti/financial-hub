/* Financial Hub 2.10 – Rendimento netto medio annuo di BTP/obbligazioni, conti deposito, buoni postali
   e conti correnti remunerati (ETF e azioni esclusi). Netto di tasse, bollo e spese inserite; interessi "spalmati" sugli anni. */
(function(){
'use strict';
const ins=(arr,beforeKey,fields)=>{if(!arr||arr.some(f=>f.k===fields[0].k))return;const ix=arr.findIndex(f=>f.k===beforeKey);arr.splice(ix<0?arr.length:ix,0,...fields)};
ins(F.investment,'notes',[{k:'costRate',l:'Spese annue (% del valore, es. bollo 0,20)',t:'num',def:0.2,help:'Usato nel rendimento netto medio annuo di BTP e obbligazioni'},{k:'costFixed',l:'Altre spese fisse annue (€)',t:'num'}]);
ins(F.postal,'netValue',[{k:'stampMode',l:'Imposta di bollo',t:'select',o:[['auto','Automatica (0,20% annuo se i buoni superano 5.000 €)'],['si','Sempre 0,20% annuo'],['no','Esente']]}]);
/* 2.9 – conti correnti remunerati (es. Trade Republic) */
const ACC_FIELDS=[
 {k:'remunerated',l:'Conto remunerato',t:'check',full:1,help:'Scegli Sì e compila i campi qui sotto (scorri la finestra verso il basso)'},
 {k:'yieldRate',l:'Interesse standard annuo lordo (%)',t:'num',help:'Tasso normale del conto, es. 2 per 2%'},
 {k:'yieldTax',l:'Tassazione sugli interessi (%)',t:'num',def:26,help:'Vuoto = 26%'},
 {k:'yieldCap',l:'Importo massimo remunerato (€) – facoltativo',t:'num',help:'Vuoto = tutto il saldo'},
 {k:'promoRate',l:'Tasso promozionale annuo lordo (%) – facoltativo',t:'num',help:'Es. 4 per 4% nei primi mesi'},
 {k:'promoTo',l:'Promozione valida fino al',t:'date',help:'Necessaria se indichi il tasso promozionale'},
 {k:'promoCap',l:'Importo massimo in promozione (€) – facoltativo',t:'num',help:'Vuoto = stesso massimo del tasso standard'},
 {k:'yieldFrom',l:'Interessi validi dal – facoltativo',t:'date',help:'Vuoto = da oggi'},
 {k:'yieldTo',l:'Fine remunerazione del conto – facoltativo',t:'date',help:'Vuoto = interessi per tutti i 12 mesi'}];
if(Array.isArray(F.account)&&!F.account.some(f=>f.k==='remunerated'))F.account.push(...ACC_FIELDS);
const T=()=>todayISO(),yrs=(a,b)=>Math.max(0,daysBetween(a,b)/365.25);
const rateAt=(i,d)=>window.fhRateAt?window.fhRateAt(i,d):num(i.couponRate);
function bondRow(i){const t=T();if(i.priceMode!=='percent'||!(num(i.qty)>0)||!i.maturity||i.maturity<=t||!(i.category==='BTP'||i.category==='Obbligazione'))return null;
  const Y=yrs(t,i.maturity);if(!(Y>0))return null;const tax=num(i.taxRate)/100,q=num(i.qty),f=num(i.couponFreq);
  const cost=q*(num(i.avgCost)||100)/100,red=q*(num(i.redemption)||100)/100;
  const coupons=f?sum(couponDates(i,addMonths(t,0),i.maturity).filter(d=>d>t),d=>q*rateAt(i,d)/100/f):0;
  const loyalty=q*num(i.loyaltyPct)/100;const gain=red-cost;
  const netIncome=(coupons+loyalty)*(1-tax)+(gain>0?gain*(1-tax):gain);
  const cr=(i.costRate===undefined||i.costRate===null||i.costRate==='')?0.2:num(i.costRate);
  const value=q*(num(i.price)||num(i.avgCost)||100)/100;const costs=(value*cr/100+num(i.costFixed))*Y;
  return{kind:'BTP',name:i.ticker||i.name,capital:cost,years:Y,annual:(netIncome-costs)/Y}}
function depRow(d){if(d.closed||!d.end||d.end<=T()||!(num(d.capital)>0))return null;const c=depCalc(d),Y=c.years;if(!(Y>0))return null;
  return{kind:'Deposito',name:d.name||d.bank,capital:num(d.capital),years:Y,annual:(c.valueEnd-num(d.capital))/Y}}
function bfpRow(p,auto){if(p.closed||!window.fhBfp)return null;const e=window.fhBfp(p);if(!e||!(e.years>0))return null;
  const st=p.stampMode==='si'||(p.stampMode!=='no'&&auto)?0.002:0;const C=num(p.capital);
  return{kind:'Buono',name:'Buono '+(p.type||''),capital:C,years:e.years,annual:(e.netEnd-C)/e.years-C*st}}
/* Conto remunerato: stima sui prossimi 12 mesi con il saldo attuale.
   Periodo promozionale (fino a promoTo) al tasso promo, resto del periodo al tasso standard; tasse applicate a tutto.
   yieldFrom/yieldTo limitano il periodo complessivo; remunerazione terminata = escluso. */
const blank=v=>v===undefined||v===null||v==='';
const isOn=v=>v===true||v===1||['1','true','si','sì','s','yes','on','y'].includes(String(v===undefined||v===null?'':v).trim().toLowerCase());
window.fhIsOn=isOn;
function accYield(a){const t=T(),bal=accBal(a),rate=num(a.yieldRate),pr=num(a.promoRate);
  if(!isOn(a.remunerated)||!(bal>0))return null;
  if(a.yieldTo&&a.yieldTo<=t)return{expired:true,bal,rate};
  const end1=addMonths(t,12),full=daysBetween(t,end1);
  const start=a.yieldFrom&&a.yieldFrom>t?a.yieldFrom:t,stop=a.yieldTo&&a.yieldTo<end1?a.yieldTo:end1;
  const cap=num(a.yieldCap)>0?Math.min(bal,num(a.yieldCap)):bal;
  const pcap=num(a.promoCap)>0?Math.min(bal,num(a.promoCap)):cap;
  const promoOn=pr>0&&!!a.promoTo&&a.promoTo>start;
  const pEnd=promoOn?(a.promoTo<stop?a.promoTo:stop):start;
  const dP=promoOn?Math.max(0,daysBetween(start,pEnd)):0,dS=Math.max(0,daysBetween(pEnd,stop));
  const grossP=pcap*pr/100*dP/full,grossS=cap*rate/100*dS/full;
  if(!(grossP+grossS>0))return null;
  const tax=blank(a.yieldTax)?0.26:num(a.yieldTax)/100,share=(dP+dS)/full;
  const base=promoOn&&dP>0?Math.max(cap,pcap):cap;
  const promoEnded=pr>0&&!!a.promoTo&&a.promoTo<=t,promoMissingDate=pr>0&&!a.promoTo;
  return{base,bal,rate,promoRate:pr,promoOn:promoOn&&dP>0,promoEnd:pEnd,promoDays:dP,stdDays:dS,share,
    grossPromo:grossP,grossStd:grossS,gross:grossP+grossS,netPromo:grossP*(1-tax),netStd:grossS*(1-tax),net:(grossP+grossS)*(1-tax),tax:tax*100,promoEnded,promoMissingDate}}
window.fhAccYield=accYield;
function accRow(a){const y=accYield(a);if(!y||y.expired)return null;
  return{kind:'Conto',name:a.name+(y.promoOn?' (conto remunerato, con promozione)':' (conto remunerato)'),capital:y.base,years:1,annual:y.net}}
function income(){const openP=state.postal.filter(p=>!p.closed);const auto=sum(openP,p=>p.capital)>5000;
  const rows=[...state.investments.map(bondRow),...state.deposits.map(depRow),...openP.map(p=>bfpRow(p,auto)),...state.accounts.map(accRow)].filter(Boolean);
  const cap=sum(rows,r=>r.capital),ann=sum(rows,r=>r.annual);
  const skipped=openP.filter(p=>!(window.fhBfp&&window.fhBfp(p))).length;
  return{rows,capital:cap,annual:ann,pct:cap>0?ann/cap*100:0,skipped}}
window.fhIncome=income;
const e0=n=>{const v=Math.round(num(n)),a=String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');return (v<0?'−':'')+a+' €'};
const _home=viewHome;
viewHome=function(){const h=_home(),r=income();if(!r.rows.length)return h;
  const hasAcc=r.rows.some(x=>x.kind==='Conto');
  const card=`<div class="hx-card" style="background:linear-gradient(135deg,#e6f6ef,var(--card));border:1px solid #bfe6d3"><div class="hx-ttl" style="color:#13805c">Rendimento netto medio annuo</div>
  <div style="display:flex;align-items:baseline;gap:10px;margin-top:4px;flex-wrap:wrap"><div class="hx-v" style="color:#13805c">${e0(r.annual)}<span style="font-size:15px;font-weight:600"> / anno</span></div><div style="margin-left:auto;font-weight:800;font-size:20px;color:#13805c">${fnum(r.pct,2)} %</div></div>
  <div class="hx-note">su ${e0(r.capital)} investiti in BTP, conti deposito e buoni${hasAcc?' e conti remunerati':''} · netto di tasse, bollo e spese · ETF e azioni esclusi${r.skipped?' · '+r.skipped+' buoni senza rendimento esclusi':''}</div>
  <details style="margin-top:6px"><summary class="hx-note" style="cursor:pointer">Dettaglio</summary>${r.rows.map(x=>`<div class="hx-row" style="font-size:13px"><span>${esc(x.name)}<div class="hx-note">${e0(x.capital)} · ${x.kind==='Conto'?'stima su 12 mesi':fnum(x.years,1)+' anni'}</div></span><b>${e0(x.annual)}/anno</b></div>`).join('')}</details></div>`;
  const mk='<div class="hx-card"><div class="hx-big" data-act="hxGo" data-id="previdenza:cometa"';return h.includes(mk)?h.replace(mk,card+mk):h+card};
/* Conti correnti: riepilogo interessi dei conti remunerati */
const _conti=VIEWS['patrimonio.conti'];
if(_conti)VIEWS['patrimonio.conti']=function(){const h=_conti();const list=state.accounts.filter(a=>isOn(a.remunerated));if(!list.length)return h;
  const rows=list.map(a=>{const y=accYield(a);let s;
    if(!y)s=num(a.yieldRate)>0||num(a.promoRate)>0?'saldo non inserito':'interesse non indicato';
    else if(y.expired)s='<span class="neg">remunerazione terminata il '+fdate(a.yieldTo)+': non conteggiato</span>';
    else{const p=[];
      if(y.promoOn)p.push(fnum(y.promoRate,2)+'% promo fino al '+fdate(y.promoEnd)+' ('+eur0(y.netPromo)+' netti)');
      if(y.stdDays>0&&y.rate>0)p.push(fnum(y.rate,2)+'% standard'+(y.promoOn?' dopo':'')+' ('+eur0(y.netStd)+' netti)');
      if(num(a.yieldCap)>0&&num(a.yieldCap)<y.bal)p.push('max '+eur0(num(a.yieldCap)));
      if(a.yieldFrom&&a.yieldFrom>todayISO())p.push('dal '+fdate(a.yieldFrom));
      if(a.yieldTo&&a.yieldTo<addMonths(todayISO(),12))p.push('fino al '+fdate(a.yieldTo));
      if(y.promoEnded)p.push('promozione già terminata');
      if(y.promoMissingDate)p.push('<span class="neg">manca la data di fine promozione: tasso promo non usato</span>');
      s=p.join(' · ')+' · <b>'+eur0(y.net)+'/anno netti</b>'}
    return `<div class="it"><span>${esc(a.name)}</span><span class="r">${s}</span></div>`}).join('');
  return h+section('Conti remunerati',`<div class="list">${rows}</div><div class="muted">Stima sui prossimi 12 mesi con il saldo attuale: periodo promozionale al tasso promo, resto dell’anno al tasso standard, al netto della tassazione indicata. Imposta di bollo e variazioni future dei tassi non incluse. Il saldo resta nella liquidità: gli interessi si sommano solo nel “Rendimento netto medio annuo” della Home.</div>`)};
/* Modulo conto (2.9.2): tutti i campi sempre visibili (nessun campo nascosto); finestra di modifica scorrevole */
function fixForm(){const el=document.getElementById('fld_remunerated');if(!el)return;
  ACC_FIELDS.forEach(f=>{let n=document.getElementById('fld_'+f.k);for(let i=0;n&&i<3;i++,n=n.parentElement){if(n.style&&n.style.display==='none')n.style.display=''}});
  let n=el.parentElement,ov=null;while(n&&n!==document.body){const cs=window.getComputedStyle?window.getComputedStyle(n):null;if(cs&&cs.position==='fixed'){ov=n;break}n=n.parentElement}
  if(!ov)return;let p=el;while(p&&p.parentElement!==ov)p=p.parentElement;if(!p||p===ov)return;
  p.style.maxHeight='85vh';p.style.overflowY='auto';p.style.webkitOverflowScrolling='touch'}
/* 2.9.4 – pulsante "Cancella data" sotto TUTTI i campi data dell'app (iPhone non ha un tasto per svuotarli).
   Esclusi i campi obbligatori (attributo required o etichetta con *). */
function clrBtn(x){if(x.dataset.fhClr)return;x.dataset.fhClr='1';
  const box=x.parentElement,lab=box&&box.querySelector('label');
  if(x.required||(lab&&/\*/.test(lab.textContent)))return;
  const b=document.createElement('button');b.type='button';b.className='fh-clr';b.textContent='✕ Cancella data';
  b.style.cssText='display:inline-block;margin:6px 0 2px;padding:6px 12px;font-size:14px;border-radius:8px;border:1px solid #c9ced6;background:#f3f5f8;color:#333';
  b.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();x.value='';try{x.defaultValue=''}catch(e){}x.removeAttribute('value');
    x.dispatchEvent(new Event('input',{bubbles:true}));x.dispatchEvent(new Event('change',{bubbles:true}))});
  x.insertAdjacentElement('afterend',b)}
function scanDates(){try{document.querySelectorAll('input[type="date"]:not([data-fh-clr])').forEach(clrBtn)}catch(e){}}
window.fhScanDates=scanDates;
try{let q=false;new MutationObserver(()=>{if(q)return;q=true;(window.queueMicrotask||setTimeout)(()=>{q=false;scanDates()})}).observe(document.documentElement,{childList:true,subtree:true});scanDates()}catch(e){}
['accAdd','accEdit'].forEach(k=>{const o=ACT[k];if(typeof o==='function')ACT[k]=function(...a){const r=o.apply(this,a);try{fixForm()}catch(e){}return r}});
})();
/* Financial Hub 2.10 – Storico del patrimonio finanziario (Fondo Cometa + resto). Immobili e mutuo esclusi.
   Il "totale" usa la stessa formula della Home (home.js): liquidità + investimenti + depositi + buoni + Cometa/TFR.
   Dati in state.fhFinHist: entrano nel database locale e nel backup JSON. Una rilevazione per mese:
   quella del mese corrente si aggiorna da sola a ogni salvataggio; quelle inserite a mano non vengono mai sovrascritte. */
(function(){
'use strict';
const SEED=[{month:'2024-12',date:'2024-12-31',cometa:99330,rest:70962},{month:'2025-12',date:'2025-12-31',cometa:110721,rest:84848}];
const COL={tot:'#6b5bd2',com:'#e2a63b',rest:'#1f9bc4'};
const e0=n=>{const v=Math.round(num(n)),a=String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');return (v<0?'−':'')+a+' €'};
const MES=['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'];
function finNow(){const t=totals(),pv=i=>window.fhPlanValue?window.fhPlanValue(i):invValue(i);
  const inv=sum(state.investments,pv)+t.deposits+t.postal,com=t.cometa+t.tfr,fin=t.liquid+inv+com;
  return{cometa:com,rest:fin-com,total:fin}}
window.fhFinNow=finNow;
function hist(){if(!state)return[];if(!Array.isArray(state.fhFinHist))state.fhFinHist=[];const h=state.fhFinHist;
  if(!state.fhFinHistSeeded){SEED.forEach(s=>{if(!h.some(x=>x.month===s.month))h.push({id:uid(),...s,src:'manual'})});state.fhFinHistSeeded=true}
  h.sort((a,b)=>String(a.month).localeCompare(String(b.month)));return h}
function recordAuto(){const h=hist(),mk=monthKey(),ex=h.find(x=>x.month===mk);if(ex&&ex.src==='manual')return;
  const v=finNow(),r={month:mk,date:todayISO(),cometa:Math.round(v.cometa*100)/100,rest:Math.round(v.rest*100)/100,src:'auto'};
  if(ex)Object.assign(ex,r);else{h.push({id:uid(),...r});h.sort((a,b)=>a.month.localeCompare(b.month))}}
/* Rilevazione automatica: si aggancia alla fotografia mensile che l'app fa a ogni salvataggio */
const _snap=snapshotNow;
snapshotNow=function(){_snap();try{recordAuto()}catch(e){console.error(e)}};
/* Punti del grafico: il mese corrente usa sempre i valori attuali */
function points(){const h=hist(),mk=monthKey();return h.map(x=>{if(x.month===mk&&x.src!=='manual'){const v=finNow();return{id:x.id,date:todayISO(),cometa:v.cometa,rest:v.rest,total:v.total,src:'auto'}}
  return{id:x.id,date:x.date||x.month+'-28',cometa:num(x.cometa),rest:num(x.rest),total:num(x.cometa)+num(x.rest),src:x.src}})}
const ts=d=>new Date(d+'T12:00:00').getTime();
function nice(mx){if(!(mx>0))return{step:1000,n:4};const p=Math.pow(10,Math.floor(Math.log10(mx/5)));for(const k of [1,2,2.5,5,10,20]){const st=k*p,n=Math.ceil(mx*1.04/st);if(n<=5)return{step:st,n:Math.max(2,n)}}return{step:mx/4,n:4}}
function chart(pts,range){const today=todayISO();let from=null;
  if(range==='12')from=addMonths(today,-12);else if(range==='36')from=addMonths(today,-36);
  const P=pts.filter(p=>!from||p.date>=from);
  if(P.length<2)return '<div class="empty">Servono almeno due rilevazioni nel periodo scelto.</div>';
  const W=340,H=190,L=40,R=12,Tp=12,B=24,x0=ts(P[0].date),x1=ts(P[P.length-1].date)===x0?x0+864e5:ts(P[P.length-1].date);
  const ns=nice(Math.max(...P.map(p=>p.total))),step=ns.step,top=step*ns.n;
  const X=d=>L+(ts(d)-x0)/(x1-x0)*(W-L-R),Y=v=>Tp+(top-v)/top*(H-Tp-B);
  let g='';for(let k=0;k<=ns.n;k++){const v=step*k;g+=`<line x1="${L}" x2="${W-R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="currentColor" opacity=".12"/><text x="${L-4}" y="${(Y(v)+3).toFixed(1)}" font-size="9" text-anchor="end" fill="currentColor" opacity=".7">${v>=1000?fnum(v/1000,0)+'k':fnum(v,0)}</text>`}
  const span=(x1-x0)/864e5,ticks=[],ml=d=>MES[Number(d.slice(5,7))-1]+' '+d.slice(2,4);
  if(P.length<=6)P.forEach(p=>ticks.push([p.date,ml(p.date)]));
  else if(span>420){for(let y=Number(P[0].date.slice(0,4))+1;y<=Number(P[P.length-1].date.slice(0,4));y++)ticks.push([y+'-01-01',String(y)])}
  else{const s=new Date(x0);let y=s.getFullYear(),m=s.getMonth()+1;for(let k=0;k<14;k++){if(m>12){m=1;y++}const d=y+'-'+String(m).padStart(2,'0')+'-01';if(ts(d)>x1)break;if(ts(d)>=x0&&k%2===0)ticks.push([d,MES[m-1]+' '+String(y).slice(2)]);m++}}
  ticks.forEach(([d,l])=>{const x=X(d);if(x<L-1||x>W-R+1)return;const ta=x<L+14?'start':x>W-R-14?'end':'middle';g+=`<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${Tp}" y2="${H-B}" stroke="currentColor" opacity=".07"/><text x="${x.toFixed(1)}" y="${H-8}" font-size="9" text-anchor="${ta}" fill="currentColor" opacity=".7">${l}</text>`});
  [['total',COL.tot],['cometa',COL.com],['rest',COL.rest]].forEach(([k,c])=>{g+=`<path d="${P.map((p,i)=>(i?'L':'M')+X(p.date).toFixed(1)+' '+Y(p[k]).toFixed(1)).join('')}" fill="none" stroke="${c}" stroke-width="${k==='total'?2.6:2}" stroke-linejoin="round"/>`;
    P.forEach(p=>{g+=`<circle cx="${X(p.date).toFixed(1)}" cy="${Y(p[k]).toFixed(1)}" r="${P.length>40?1.8:3.2}" fill="${c}"/>`})});
  P.forEach(p=>{g+=`<rect data-act="fhHistPt" data-id="${esc(p.id)}" x="${(X(p.date)-9).toFixed(1)}" y="${Tp}" width="18" height="${H-Tp-B}" fill="transparent" style="cursor:pointer"/>`});
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Andamento del patrimonio finanziario" style="width:100%;height:auto;display:block">${g}</svg>`}
const legend=()=>`<div class="hx-lg" style="justify-content:flex-start;gap:14px;margin-top:4px"><span><i style="background:${COL.tot}"></i>Totale</span><span><i style="background:${COL.com}"></i>Fondo Cometa</span><span><i style="background:${COL.rest}"></i>Resto</span></div>`;
function card(){const pts=points(),r=ui.fhRange||'all';const last=pts[pts.length-1],first=pts[0];
  const tabs=[['12','12 mesi'],['36','3 anni'],['all','Tutto']].map(([k,l])=>`<button type="button" class="btn sm ${r===k?'':'sec'}" data-act="fhHistRange" data-id="${k}" style="padding:4px 10px">${l}</button>`).join('');
  const d=last&&first&&pts.length>1?last.total-first.total:null;
  return `<div class="hx-card" id="fhHistCard"><div class="hx-row" style="padding:0"><div class="hx-ttl">Andamento patrimonio finanziario</div></div>
   <div style="display:flex;gap:6px;margin:8px 0 4px;flex-wrap:wrap">${tabs}</div>${chart(pts,r)}${legend()}
   ${last?`<div class="hx-sub"><div class="hx-row"><span>Oggi · totale</span><b>${e0(last.total)}</b></div><div class="hx-row"><span>Fondo Cometa</span><b>${e0(last.cometa)}</b></div><div class="hx-row"><span>Resto (liquidità e investimenti)</span><b>${e0(last.rest)}</b></div>${d!==null?`<div class="hx-note">Dal ${fdate(first.date)}: <b class="${d>=0?'pos':'neg'}">${d>=0?'+':''}${e0(d)}</b> · comprende versamenti e risparmi, non è il rendimento</div>`:''}</div>`:''}
   <div class="hx-note" style="margin-top:6px">Tocca un punto per i valori esatti · immobili e mutuo esclusi · <a href="#" data-act="hxGo" data-id="patrimonio:riepilogo">gestisci rilevazioni</a></div></div>`}
const _home=viewHome;
viewHome=function(){const h=_home();let c='';try{recordAuto();c=card()}catch(e){console.error(e);return h}
  const mk='<div class="hx-card"><div class="hx-big" data-act="hxGo" data-id="patrimonio:conti"';return h.includes(mk)?h.replace(mk,c+mk):h+c};
/* Patrimonio → Riepilogo: elenco rilevazioni con aggiunta, modifica ed eliminazione */
const _rie=VIEWS['patrimonio.riepilogo'];
if(_rie)VIEWS['patrimonio.riepilogo']=function(){const h=_rie();let s='';try{recordAuto();const pts=points();
  s=section('Storico patrimonio finanziario',`${chart(pts,'all')}${legend()}<div class="list" style="margin-top:8px">${[...pts].reverse().map(p=>`<div class="it"><div><div class="t">${fdate(p.date)}${p.src==='auto'?' <span class="pill">automatica</span>':''}</div><div class="s">Cometa ${e0(p.cometa)} · resto ${e0(p.rest)}</div></div><div class="r"><div class="t">${e0(p.total)}</div><div>${p.src==='auto'?'':btn('Modifica','fhHistEdit',p.id,'sec sm')}${btn('✕','fhHistDel',p.id,'dan sm','aria-label="Elimina rilevazione"')}</div></div></div>`).join('')}</div>
   <div class="acts">${btn('+ Aggiungi rilevazione','fhHistAdd')}</div><div class="muted">La rilevazione del mese in corso è automatica e usa i dati attuali dell’app (stesso totale della Home). Puoi aggiungere a mano i mesi passati: una sola rilevazione per mese; quelle inserite a mano non vengono modificate dall’app. Immobili e mutuo esclusi.</div>`)}catch(e){console.error(e)}
  return h+s};
const FLD=[{k:'date',l:'Data della rilevazione',t:'date',req:1},{k:'cometa',l:'Fondo Cometa (€)',t:'num',req:1},{k:'rest',l:'Resto del patrimonio finanziario (€)',t:'num',req:1,help:'Liquidità + investimenti + depositi + buoni postali (immobili esclusi)'}];
/* Importi scritti con il punto delle migliaia (es. 115.200) letti come 115200 e non 115,2 */
const thou=(k,v)=>{const raw=String((document.getElementById('fld_'+k)||{}).value||'');return /^\s*\d{1,3}(\.\d{3})+\s*€?\s*$/.test(raw)?Number(raw.replace(/[^\d]/g,'')):v};
const fixD=d=>{d.cometa=thou('cometa',d.cometa);d.rest=thou('rest',d.rest);return d};
ACT.fhHistRange=k=>{ui.fhRange=['12','36','all'].includes(k)?k:'all';render()};
ACT.fhHistPt=id=>{const p=points().find(x=>x.id===id);if(p)toast(fdate(p.date)+' · Totale '+e0(p.total)+' · Cometa '+e0(p.cometa)+' · Resto '+e0(p.rest))};
ACT.fhHistAdd=()=>openForm('Nuova rilevazione',FLD,{},async d=>{fixD(d);const h=hist(),mk=d.date.slice(0,7);if(mk>monthKey())return 'La data non può essere futura';
  const ex=h.find(x=>x.month===mk);const r={month:mk,date:d.date,cometa:d.cometa,rest:d.rest,src:'manual'};
  if(ex)Object.assign(ex,r);else h.push({id:uid(),...r});h.sort((a,b)=>a.month.localeCompare(b.month));await save(ex?'Rilevazione del mese sostituita':'Rilevazione aggiunta')});
ACT.fhHistEdit=id=>{const h=hist(),x=h.find(v=>v.id===id);if(!x)return;openForm('Modifica rilevazione',FLD,{date:x.date,cometa:x.cometa,rest:x.rest},async d=>{fixD(d);const mk=d.date.slice(0,7);if(mk>monthKey())return 'La data non può essere futura';
  if(h.some(v=>v.id!==id&&v.month===mk))return 'Esiste già una rilevazione per questo mese: eliminala prima';Object.assign(x,{month:mk,date:d.date,cometa:d.cometa,rest:d.rest,src:'manual'});h.sort((a,b)=>a.month.localeCompare(b.month));await save('Rilevazione aggiornata')})};
ACT.fhHistDel=async id=>{const h=hist(),x=h.find(v=>v.id===id);if(!x)return;
  if(await ask('Eliminare la rilevazione?','Rilevazione del <b>'+fdate(x.date)+'</b>.'+(x.src==='auto'?' È quella automatica del mese in corso: verrà ricreata al prossimo salvataggio.':''),'Elimina')){state.fhFinHist=h.filter(v=>v.id!==id);await save('Rilevazione eliminata')}};
})();
