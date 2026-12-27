/* Financial Hub 2.9.4 – Rendimento netto medio annuo di BTP/obbligazioni, conti deposito, buoni postali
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
