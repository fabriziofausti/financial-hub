/* Financial Hub 2.6 - quotazioni pubbliche; dati personali solo in IndexedDB */
(function(){
'use strict';
const SOURCE='./quotes.json';
const PERIODS=[['1M',31],['3M',93],['6M',186],['1A',366],['3A',1096],['5A',1827],['MAX',Infinity]];
let period='1A',busy=false,lastFetch=0;
function identify(i){
 const isin=String(i.isin||'').toUpperCase();
 if(isin==='IE00BK5BQT80')return 'IE00BK5BQT80';
 if(isin==='IT0003128367')return 'IT0003128367';
 return isin;
}
function findQuote(data,i){const q=data.quotes||{};const id=identify(i);if(q[id])return q[id];const sym=String(i.quoteSymbol||'').toUpperCase();return Object.values(q).find(v=>String(v.symbol||'').toUpperCase()===sym)||null}
function dateOnly(s){return String(s||'').slice(0,10)}
function validHistory(arr){return (Array.isArray(arr)?arr:[]).map(p=>Array.isArray(p)?{date:dateOnly(p[0]),price:Number(p[1])}:{date:dateOnly(p.date),price:Number(p.price)}).filter(p=>/^\d{4}-\d{2}-\d{2}$/.test(p.date)&&Number.isFinite(p.price)&&p.price>0).sort((a,b)=>a.date.localeCompare(b.date))}
async function refreshQuotes(silent=false){
 if(busy||!navigator.onLine)return;busy=true;
 try{
  const response=await fetch(SOURCE+'?v='+Date.now(),{cache:'no-store'});
  if(!response.ok)throw Error('HTTP '+response.status);
  const data=await response.json();if(!data||!data.quotes||typeof data.quotes!=='object')throw Error('Formato quotazioni non valido');
  let updated=0,missing=0;
  for(const i of state.investments){
   const q=findQuote(data,i);if(!q){missing++;continue}
   const price=Number(q.price),dt=dateOnly(q.time),hist=validHistory(q.history);
   if(!(price>0)||q.currency!=='EUR'||!/^\d{4}-\d{2}-\d{2}$/.test(dt)){missing++;continue}
   if(i.priceMode==='percent' && !(price>40&&price<160)){missing++;continue}
   if(i.priceDate&&dateOnly(i.priceDate)>dt)continue;
   i.price=price;i.priceDate=dt;i.priceSource='Yahoo Finance tramite GitHub Actions';i.priceDelayed=true;
   if(q.symbol)i.quoteSymbol=q.symbol;
   const old=validHistory(i.priceHistory);const map=new Map(old.map(p=>[p.date,p]));for(const p of hist)map.set(p.date,p);
   i.priceHistory=[...map.values()].sort((a,b)=>a.date.localeCompare(b.date)).slice(-1600);
   updated++;
  }
  state.settings.lastQuoteAttempt=new Date().toISOString();lastFetch=Date.now();
  if(updated)await save();else if(!silent)toast('Nessuna nuova quotazione disponibile. Prezzi precedenti conservati.',true);
  if(updated&&!silent)toast(updated+' quotazioni verificate. '+(missing?missing+' strumenti senza fonte automatica.':''));
  render();
 }catch(e){if(!silent)toast('Impossibile aggiornare: '+e.message+'. Prezzi precedenti conservati.',true)}
 finally{busy=false}
}
ACT.quotes=()=>refreshQuotes(false);
ACT.quoteOne=()=>refreshQuotes(false);
maybeAutoQuotes=function(){if(navigator.onLine&&Date.now()-lastFetch>15*60*1000)refreshQuotes(true)};
const previous=viewInvestment;
function chart(i){
 const all=validHistory(i.priceHistory);if(all.length<2)return '<div class="muted">Storico non ancora disponibile per questo titolo. Puoi comunque inserire il prezzo manualmente.</div>';
 const cutoff=PERIODS.find(x=>x[0]===period)[1];const end=new Date(all[all.length-1].date+'T12:00:00Z').getTime();
 const points=all.filter(p=>cutoff===Infinity||new Date(p.date+'T12:00:00Z').getTime()>=end-cutoff*86400000);
 if(points.length<2)return '<div class="muted">Non ci sono abbastanza rilevazioni per questo periodo.</div>';
 const vals=points.map(p=>p.price);const avg=Number(i.avgCost)||0;const lo=Math.min(...vals,avg>0?avg:Infinity),hi=Math.max(...vals,avg>0?avg:-Infinity);const range=Math.max(hi-lo,0.001);
 const w=680,h=220,pad=26;const xy=(v,k)=>[(pad+k*(w-2*pad)/(points.length-1)).toFixed(1),(h-pad-(v-lo)/range*(h-2*pad)).toFixed(1)];
 const path=points.map((p,k)=>(k?'L':'M')+xy(p.price,k).join(' ')).join(' ');
 const avgY=avg>0?xy(avg,0)[1]:null;
 const first=points[0].price,last=points[points.length-1].price,delta=(last/first-1)*100;
 return `<div class="muted">Dal ${esc(points[0].date)} al ${esc(points[points.length-1].date)} · ${fnum(first,3)} → ${fnum(last,3)} · <b class="${delta>=0?'pos':'neg'}">${delta>=0?'+':''}${fnum(delta,2)}%</b></div>
 <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;touch-action:pan-y" role="img" aria-label="Grafico storico dei prezzi"><path d="${path}" fill="none" stroke="${delta>=0?'#16866f':'#c44b50'}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${avgY?`<line x1="${pad}" x2="${w-pad}" y1="${avgY}" y2="${avgY}" stroke="#d99531" stroke-width="2" stroke-dasharray="7 5"/>`:''}<circle id="qh-dot" cx="${xy(last,points.length-1)[0]}" cy="${xy(last,points.length-1)[1]}" r="4" fill="#16866f"/></svg>
 <div class="muted">${avg>0?'Linea tratteggiata arancione: prezzo medio di acquisto. ':''}Prezzi di mercato, esclusi dividendi e cedole.</div>`;
}
viewInvestment=function(id){const html=previous(id),i=state.investments.find(x=>x.id===id);if(!i)return html;
 const buttons=PERIODS.map(p=>`<button type="button" data-act="quotePeriod" data-id="${p[0]}" class="${p[0]===period?'primary':''}" style="margin:2px;padding:7px">${p[0]}</button>`).join('');
 const info=i.priceDate?`Ultima quotazione: ${esc(dateOnly(i.priceDate))} · ${esc(i.priceSource||'inserimento manuale')}`:'Nessuna quotazione registrata';
 const block=section('Grafico storico delle quotazioni',`<div class="muted">${info}</div><div style="margin:8px 0">${buttons}</div>${chart(i)}<button type="button" data-act="quotes">Aggiorna quotazioni disponibili</button><div class="muted">VWCE ed Enel: fonte automatica verificata. BTP Valore e Banca Valsabbina: prezzo manuale finché non sarà disponibile una fonte automatica verificata. Per nuovi titoli serve configurare il simbolo anche nel workflow GitHub.</div>`);
 return html+block;
};
ACT.quotePeriod=p=>{if(PERIODS.some(x=>x[0]===p)){period=p;render()}};
const timer=setInterval(()=>{if(window.__ready===true){clearInterval(timer);setTimeout(()=>maybeAutoQuotes(),500)}else if(window.__ready==='error')clearInterval(timer)},250);
})();
