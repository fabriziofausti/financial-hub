/* Financial Hub 2.7 - quotazioni pubbliche e grafici; i dati personali restano in IndexedDB */
(function(){
'use strict';
const SOURCE='./quotes.json';
const PERIODS=[['1M',31],['3M',93],['6M',186],['1A',366],['3A',1096],['5A',1827],['MAX',Infinity]];
let period='1A',busy=false,lastFetch=0;
const dateOnly=s=>String(s||'').slice(0,10);
const isDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s);
function validHistory(arr){
  const m=new Map();
  (Array.isArray(arr)?arr:[]).forEach(p=>{const d=Array.isArray(p)?dateOnly(p[0]):dateOnly(p&&p.date),v=Number(Array.isArray(p)?p[1]:p&&p.price);if(isDate(d)&&Number.isFinite(v)&&v>0)m.set(d,v)});
  return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,price])=>({date,price}));
}
/* ISIN del collocamento -> ISIN negoziato in Borsa (stesso titolo). L'ISIN salvato nell'app NON viene modificato. */
const ALIAS={'IT0005696320':'IT0005696338'};
const marketIsin=i=>{const a=String(i.quoteIsin||'').toUpperCase().trim(),b=String(i.isin||'').toUpperCase().trim();return a||ALIAS[b]||b};
function findQuote(data,i){
  const q=data.quotes||{},isin=marketIsin(i);
  if(isin&&q[isin])return q[isin];
  const sym=String(i.quoteSymbol||'').toUpperCase().trim();
  return sym?Object.values(q).find(v=>String(v&&v.symbol||'').toUpperCase()===sym)||null:null;
}
async function refreshQuotes(silent){
  if(busy)return;
  if(!navigator.onLine){if(!silent)toast('Sei offline: restano gli ultimi prezzi salvati.',true);return}
  busy=true;
  try{
    const r=await fetch(SOURCE+'?v='+Date.now(),{cache:'no-store'});
    if(!r.ok)throw Error('HTTP '+r.status);
    const data=await r.json();
    if(!data||typeof data.quotes!=='object')throw Error('formato quotazioni non valido');
    let prices=0,histOnly=0,missing=0,changed=false;
    for(const i of state.investments){
      const q=findQuote(data,i);
      if(!q||q.currency!=='EUR'){missing++;continue}
      const price=Number(q.price),dt=dateOnly(q.time);
      if(!(price>0)||!isDate(dt)){missing++;continue}
      if(i.priceMode==='percent'&&!(price>40&&price<160)){missing++;continue}
      /* 1) storico SEMPRE unito: le chiusure di mercato hanno precedenza, i prezzi manuali restano nei giorni senza dato automatico */
      const before=validHistory(i.priceHistory);
      const m=new Map(before.map(p=>[p.date,p.price]));
      validHistory(q.history).forEach(p=>m.set(p.date,p.price));
      if(!m.has(dt))m.set(dt,price);
      const merged=[...m.entries()].sort((a,b)=>a[0].localeCompare(b[0])).slice(-1600).map(([date,price])=>({date,price}));
      const histChanged=merged.length!==before.length||merged.some((p,k)=>!before[k]||before[k].date!==p.date||before[k].price!==p.price);
      /* 2) il prezzo corrente cambia solo se la quotazione automatica non e' piu' vecchia di quella presente */
      const curDate=dateOnly(i.priceDate);
      const src=(q.source||'Yahoo Finance')+' tramite GitHub (ritardato)'+(q.stale?' – fonte non raggiunta all’ultimo controllo':'');
      if(!curDate||dt>=curDate){
        if(Number(i.price)!==price||curDate!==dt||i.priceSource!==src){prices++;changed=true}
        i.price=price;i.priceDate=dt;i.priceSource=src;i.priceDelayed=true;
        if(q.symbol)i.quoteSymbol=q.symbol;
      }else if(histChanged)histOnly++;
      if(histChanged){i.priceHistory=merged;changed=true}
    }
    state.settings.lastQuoteAttempt=new Date().toISOString();lastFetch=Date.now();
    if(changed)await save();
    if(!silent){
      const parts=[];
      if(prices)parts.push(prices+' prezzi aggiornati');
      if(histOnly)parts.push(histOnly+' storici completati (prezzo manuale più recente mantenuto)');
      if(!prices&&!histOnly)parts.push('Quotazioni già aggiornate');
      if(missing)parts.push(missing+' strumenti senza fonte automatica');
      toast(parts.join(' · '));
    }
    render();
  }catch(e){if(!silent)toast('Quotazioni non aggiornate: '+e.message+'. Restano gli ultimi prezzi salvati.',true)}
  finally{busy=false}
}
ACT.quotes=()=>refreshQuotes(false);
ACT.quoteOne=()=>refreshQuotes(false);
maybeAutoQuotes=function(){if(navigator.onLine&&Date.now()-lastFetch>15*60*1000)refreshQuotes(true)};
function chart(i){
  const all=validHistory(i.priceHistory);
  if(all.length<2)return '<div class="empty">Storico non ancora sufficiente: per i titoli letti da una pagina di Borsa si costruisce un giorno alla volta.</div>';
  const days=PERIODS.find(x=>x[0]===period)[1];
  const end=Date.parse(all[all.length-1].date+'T12:00:00Z');
  let pts=days===Infinity?all:all.filter(p=>Date.parse(p.date+'T12:00:00Z')>=end-days*86400000);
  if(pts.length<2)pts=all.slice(-2);
  const vals=pts.map(p=>p.price),pmin=Math.min(...vals),pmax=Math.max(...vals);
  const avg=Number(i.avgCost)||0;
  const avgIn=avg>0&&avg>=pmin*0.85&&avg<=pmax*1.15;
  let lo=avgIn?Math.min(pmin,avg):pmin,hi=avgIn?Math.max(pmax,avg):pmax;
  if(hi-lo<hi*0.002){lo-=hi*0.001;hi+=hi*0.001}
  const padv=(hi-lo)*0.08;lo-=padv;hi+=padv;
  const W=680,H=230,L=56,R=12,T=12,B=28;
  const X=k=>L+k*(W-L-R)/(pts.length-1),Y=v=>T+(hi-v)*(H-T-B)/(hi-lo);
  const path=pts.map((p,k)=>(k?'L':'M')+X(k).toFixed(1)+' '+Y(p.price).toFixed(1)).join('');
  const first=pts[0].price,last=pts[pts.length-1].price,delta=(last/first-1)*100,up=delta>=0,col=up?'#16866f':'#c44b50';
  const dec=hi<20?3:2,unit=i.priceMode==='percent'?'':' €';
  const grid=[0,1,2,3].map(k=>{const v=hi-(hi-lo)*k/3,y=Y(v).toFixed(1);return `<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" stroke="currentColor" opacity=".12"/><text x="${L-6}" y="${(+y+4).toFixed(1)}" font-size="13" text-anchor="end" fill="currentColor" opacity=".65">${fnum(v,dec)}</text>`}).join('');
  const area=path+`L${X(pts.length-1).toFixed(1)} ${H-B}L${L} ${H-B}Z`;
  const fd=d=>d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(2,4);
  let avgNote='';
  if(avg>0)avgNote=avgIn?' · Linea arancione tratteggiata: tuo prezzo medio '+fnum(avg,dec):' · Tuo prezzo medio '+fnum(avg,dec)+' (fuori scala, non disegnato)';
  return `<div class="row" style="align-items:flex-end;margin:4px 0"><div><div class="v">${fnum(last,dec)}${unit}</div><div class="muted">${fd(pts[pts.length-1].date)}</div></div><div class="r ${up?'pos':'neg'}" style="font-weight:700">${up?'▲ +':'▼ '}${fnum(delta,2)}%<div class="muted" style="font-weight:400">nel periodo ${period}</div></div></div>
<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafico storico dei prezzi" style="touch-action:pan-y">${grid}
<path d="${area}" fill="${col}" opacity=".10"/><path d="${path}" fill="none" stroke="${col}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
${avgIn?`<line x1="${L}" x2="${W-R}" y1="${Y(avg).toFixed(1)}" y2="${Y(avg).toFixed(1)}" stroke="#d99531" stroke-width="2" stroke-dasharray="7 5"/>`:''}
<circle cx="${X(pts.length-1).toFixed(1)}" cy="${Y(last).toFixed(1)}" r="4.5" fill="${col}"/>
<text x="${L}" y="${H-8}" font-size="13" fill="currentColor" opacity=".65">${fd(pts[0].date)}</text><text x="${W-R}" y="${H-8}" font-size="13" text-anchor="end" fill="currentColor" opacity=".65">${fd(pts[pts.length-1].date)}</text></svg>
<div class="muted">Min ${fnum(pmin,dec)} · Max ${fnum(pmax,dec)} · ${pts.length} rilevazioni${avgNote}. Prezzi di mercato, esclusi dividendi e cedole.</div>`;
}
const note=i=>{const mi=marketIsin(i),own=String(i.isin||'').toUpperCase().trim();
  const alias=mi&&own&&mi!==own?' Quotazioni lette con l’ISIN di Borsa '+esc(mi)+' (il tuo ISIN '+esc(own)+' resta invariato).':'';
  const src=String(i.priceSource||'');
  if(/Vorvel/.test(src))return 'Titolo scambiato ad asta settimanale su Vorvel: il prezzo cambia solo dopo un’asta, una linea piatta è normale.'+alias;
  if(/tramite GitHub/.test(src))return 'Prezzo aggiornato automaticamente dai dati pubblicati su GitHub.'+alias+(i.holdToMaturity?' Per la pianificazione resta valido il valore di rimborso.':'');
  return 'Nessuna fonte automatica per '+(mi?'l’ISIN '+esc(mi):'questo titolo')+': aggiungilo al file strumenti.json su GitHub, oppure inserisci il prezzo a mano.'};
const previous=viewInvestment;
viewInvestment=function(id){
  const html=previous(id),i=state.investments.find(x=>x.id===id);if(!i)return html;
  const buttons=PERIODS.map(p=>`<button type="button" data-act="quotePeriod" data-id="${p[0]}" class="btn sm ${p[0]===period?'':'sec'}">${p[0]}</button>`).join('');
  const info=i.priceDate?`Ultima quotazione: ${esc(dateOnly(i.priceDate).split('-').reverse().join('/'))} · ${esc(i.priceSource||'inserimento manuale')}`:'Nessuna quotazione registrata';
  return html+section('Grafico storico delle quotazioni',`<div class="muted">${info}</div><div class="acts">${buttons}</div>${chart(i)}<div class="acts"><button type="button" class="btn" data-act="quotes">Aggiorna quotazioni disponibili</button></div><div class="muted">${note(i)}</div>`);
};
ACT.quotePeriod=p=>{if(PERIODS.some(x=>x[0]===p)){period=p;render()}};
const timer=setInterval(()=>{if(window.__ready===true){clearInterval(timer);setTimeout(()=>maybeAutoQuotes(),500)}else if(window.__ready==='error')clearInterval(timer)},250);
})();
