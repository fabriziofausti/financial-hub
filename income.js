/* Financial Hub 2.5 – Rendimento netto medio annuo di BTP/obbligazioni, conti deposito e buoni postali
   (ETF e azioni esclusi). Netto di tasse, bollo e spese inserite; interessi "spalmati" sugli anni. */
(function(){
'use strict';
const ins=(arr,beforeKey,fields)=>{if(!arr||arr.some(f=>f.k===fields[0].k))return;const ix=arr.findIndex(f=>f.k===beforeKey);arr.splice(ix<0?arr.length:ix,0,...fields)};
ins(F.investment,'notes',[{k:'costRate',l:'Spese annue (% del valore, es. bollo 0,20)',t:'num',def:0.2,help:'Usato nel rendimento netto medio annuo di BTP e obbligazioni'},{k:'costFixed',l:'Altre spese fisse annue (€)',t:'num'}]);
ins(F.postal,'netValue',[{k:'stampMode',l:'Imposta di bollo',t:'select',o:[['auto','Automatica (0,20% annuo se i buoni superano 5.000 €)'],['si','Sempre 0,20% annuo'],['no','Esente']]}]);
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
function income(){const openP=state.postal.filter(p=>!p.closed);const auto=sum(openP,p=>p.capital)>5000;
  const rows=[...state.investments.map(bondRow),...state.deposits.map(depRow),...openP.map(p=>bfpRow(p,auto))].filter(Boolean);
  const cap=sum(rows,r=>r.capital),ann=sum(rows,r=>r.annual);
  const skipped=openP.filter(p=>!(window.fhBfp&&window.fhBfp(p))).length;
  return{rows,capital:cap,annual:ann,pct:cap>0?ann/cap*100:0,skipped}}
window.fhIncome=income;
const e0=n=>{const v=Math.round(num(n)),a=String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');return (v<0?'−':'')+a+' €'};
const _home=viewHome;
viewHome=function(){const h=_home(),r=income();if(!r.rows.length)return h;
  const card=`<div class="hx-card" style="background:linear-gradient(135deg,#e6f6ef,var(--card));border:1px solid #bfe6d3"><div class="hx-ttl" style="color:#13805c">Rendimento netto medio annuo</div>
  <div style="display:flex;align-items:baseline;gap:10px;margin-top:4px;flex-wrap:wrap"><div class="hx-v" style="color:#13805c">${e0(r.annual)}<span style="font-size:15px;font-weight:600"> / anno</span></div><div style="margin-left:auto;font-weight:800;font-size:20px;color:#13805c">${fnum(r.pct,2)} %</div></div>
  <div class="hx-note">su ${e0(r.capital)} investiti in BTP, conti deposito e buoni · netto di tasse, bollo e spese · ETF e azioni esclusi${r.skipped?' · '+r.skipped+' buoni senza rendimento esclusi':''}</div>
  <details style="margin-top:6px"><summary class="hx-note" style="cursor:pointer">Dettaglio</summary>${r.rows.map(x=>`<div class="hx-row" style="font-size:13px"><span>${esc(x.name)}<div class="hx-note">${e0(x.capital)} · ${fnum(x.years,1)} anni</div></span><b>${e0(x.annual)}/anno</b></div>`).join('')}</details></div>`;
  const mk='<div class="hx-card"><div class="hx-big" data-act="hxGo" data-id="previdenza:cometa"';return h.includes(mk)?h.replace(mk,card+mk):h+card};
})();
