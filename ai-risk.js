/* Financial Hub 2.8 – Rischio AI e ribilanciamento.
   1) Cruscotto di mercato (Nasdaq-100, semiconduttori SOX, volatilita' VXN) da quotes.json: SOLO informativo.
   2) Semaforo di ribilanciamento sugli obiettivi di ripartizione gia' impostati nell'app: e' il semaforo operativo.
   3) Simulazione di un ribasso su ETF e azioni. Nessun dato personale lascia l'iPhone. */
(function(){
'use strict';
const IDX=[['^NDX','Nasdaq-100'],['^SOX','Semiconduttori (SOX)'],['^VXN','Volatilità Nasdaq (VXN)']];
let mk=null,loading=false,err='';
const dot=c=>c===2?'🔴':c===1?'🟡':c===0?'🟢':'⚪';
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
function series(q){return (q&&Array.isArray(q.history)?q.history:[]).map(h=>Array.isArray(h)?[String(h[0]).slice(0,10),Number(h[1])]:[String(h.date).slice(0,10),Number(h.price)]).filter(h=>/^\d{4}-\d{2}-\d{2}$/.test(h[0])&&h[1]>0).sort((a,b)=>a[0].localeCompare(b[0]))}
/* Stesse regole del test storico 2003-2026 (soglie -3% / -20% / 35, conferma 3 sedute) */
function analyse(data){
  const S={};IDX.forEach(([k])=>S[k]=series(data.quotes&&data.quotes[k]));
  const m=new Map(S['^SOX']),v=new Map(S['^VXN']);
  const rows=S['^NDX'].filter(([d])=>m.has(d)&&v.has(d)).map(([d,n])=>({d,n,s:m.get(d),v:v.get(d)}));
  if(rows.length<255)return{ok:false,n:rows.length,S};
  const day=i=>{const n=rows.slice(i-199,i+1).map(r=>r.n),s=rows.slice(i-251,i+1).map(r=>r.s);const ma=avg(n),pk=Math.max(...s),r=rows[i];
    const below=r.n/ma-1,dd=r.s/pk-1;
    const mc=(below<=-0.03&&dd<=-0.20)?2:(below<0||dd<=-0.15)?1:0;
    const vc=r.v>35?2:r.v>=25?1:0;return{...r,ma,pk,below,dd,mc,vc}};
  const L=rows.length-1,t=day(L),p1=day(L-1),p2=day(L-2);
  const crisis=[t,p1,p2].every(x=>x.mc===2&&x.vc===2);
  const overall=crisis?2:(t.mc>0||t.vc>0)?1:0;
  const ma=[];for(let i=199;i<rows.length;i++)ma.push([rows[i].d,avg(rows.slice(i-199,i+1).map(r=>r.n))]);
  return{ok:true,t,overall,S,ma,generatedAt:data.generatedAt||'',errors:data.errors||{}};
}
async function load(force){
  if(loading||(mk&&!force))return;loading=true;err='';
  try{const r=await fetch('./quotes.json?ai='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);mk=analyse(await r.json())}
  catch(e){err=navigator.onLine?e.message:'sei offline'}
  finally{loading=false;render()}
}
function spark(pts,ma,dec){
  pts=pts.slice(-260);if(pts.length<2)return '';const keep=new Set(pts.map(p=>p[0]));ma=(ma||[]).filter(p=>keep.has(p[0]));
  const vals=pts.map(p=>p[1]).concat(ma.map(p=>p[1]));let lo=Math.min(...vals),hi=Math.max(...vals);const pad=(hi-lo)*0.08||1;lo-=pad;hi+=pad;
  const W=680,H=170,L=8,R=8,T=8,B=22,idx=new Map(pts.map((p,k)=>[p[0],k]));
  const X=k=>L+k*(W-L-R)/(pts.length-1),Y=v=>T+(hi-v)*(H-T-B)/(hi-lo);
  const path=a=>a.map((p,k)=>(k?'L':'M')+X(idx.get(p[0])).toFixed(1)+' '+Y(p[1]).toFixed(1)).join('');
  const fd=d=>d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(2,4);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Andamento ultimi 12 mesi"><path d="${path(pts)}" fill="none" stroke="#0a6c7d" stroke-width="2.4" stroke-linejoin="round"/>${ma.length>1?`<path d="${path(ma)}" fill="none" stroke="#d99531" stroke-width="2" stroke-dasharray="6 5"/>`:''}<text x="${L}" y="${H-6}" font-size="13" fill="currentColor" opacity=".65">${fd(pts[0][0])}</text><text x="${W-R}" y="${H-6}" font-size="13" text-anchor="end" fill="currentColor" opacity=".65">${fd(pts[pts.length-1][0])}</text></svg>`;
}
const LAB=['Mercato normale','Mercato in tensione','Mercato in crisi'];
function marketSection(){
  if(!mk){if(!loading&&!err)setTimeout(()=>load(false),0);
    return section('1 · Cruscotto rischio AI (informativo)',err?`<div class="note">Dati di mercato non disponibili (${esc(err)}). Riprova più tardi.</div>${btn('↻ Riprova','aiReload','','sec')}`:'<div class="empty">Caricamento dati di mercato…</div>')}
  if(!mk.ok){const miss=IDX.filter(([k])=>mk.S[k].length<255).map(([,l])=>l);
    return section('1 · Cruscotto rischio AI (informativo)',`<div class="note">Dati non ancora sufficienti${miss.length?' per: '+esc(miss.join(', ')):''}. Servono almeno 12 mesi di storico in quotes.json: controlla che gli indici ^NDX, ^SOX e ^VXN siano presenti in strumenti.json su GitHub.</div>${btn('↻ Riprova','aiReload','','sec')}`)}
  const t=mk.t,o=mk.overall;
  const head=`<div class="row" style="align-items:center"><div><div class="v">${dot(o)} ${LAB[o]}</div><div class="muted">Dati di chiusura del ${fdate(t.d)}</div></div>${btn('↻','aiReload','','sec sm')}</div>
  <div class="note${o===0?' ok':''}">${o===2?'<b>Il calo è già in corso.</b> Nel test storico 2003–2026, vendere a questo punto ha reso meno che mantenere: dopo 20 sedute il Nasdaq era più alto in 10 casi su 15. Usa il semaforo di ribilanciamento qui sotto per decidere.':o===1?'Qualcosa si sta deteriorando: segui il mercato più spesso. <b>Non è un segnale di vendita</b>: nei test, uscire sui primi segnali ha reso meno che mantenere.':'Nessun segnale di tensione sui mercati legati all’AI.'}</div>`;
  const ind=[
    {c:t.below<=-0.03?2:t.below<0?1:0,l:'Nasdaq-100',v:fnum(t.n,0),d:(t.below>=0?'+':'')+fnum(t.below*100,1)+'% rispetto alla media 200 sedute',k:'^NDX',ma:mk.ma,r:'Giallo sotto la media · rosso oltre −3%'},
    {c:t.dd<=-0.20?2:t.dd<=-0.15?1:0,l:'Semiconduttori (SOX)',v:fnum(t.s,0),d:fnum(t.dd*100,1)+'% dal massimo degli ultimi 12 mesi',k:'^SOX',r:'Giallo oltre −15% · rosso oltre −20%'},
    {c:t.vc,l:'Volatilità (VXN)',v:fnum(t.v,1),d:'livello di paura sul Nasdaq',k:'^VXN',r:'Giallo da 25 · rosso oltre 35'}];
  const cards=ind.map(x=>`<h3>${dot(x.c)} ${esc(x.l)}: ${x.v}</h3><div class="muted">${esc(x.d)} · ${esc(x.r)}</div>${spark(mk.S[x.k],x.ma)}`).join('');
  const errs=Object.keys(mk.errors).filter(k=>k.startsWith('^'));
  return section('1 · Cruscotto rischio AI (informativo)',head+cards+`<div class="muted">Linea tratteggiata sul Nasdaq: media delle ultime 200 sedute. Rosso complessivo solo se Nasdaq oltre −3% dalla media, SOX oltre −20% e VXN oltre 35 per 3 sedute di fila. Dati Yahoo Finance ritardati, aggiornati da GitHub nei giorni feriali${errs.length?'. Ultimo aggiornamento non riuscito per: '+esc(errs.join(', '))+' (mostrati i dati precedenti)':''}.</div>`);
}
function rebalSection(){
  if(!window.fhAllocation||!window.fhTargetFor)return section('2 · Semaforo di ribilanciamento','<div class="empty">Modulo ripartizione non disponibile.</div>');
  const a=window.fhAllocation(),Y=new Date().getFullYear(),TF=window.fhTargetFor(Y),t=TF.t;
  if(!(a.tot>0))return section('2 · Semaforo di ribilanciamento','<div class="empty">Inserisci saldi e prezzi per calcolare la ripartizione.</div>');
  const eq=a.v.etf+a.v.az,goal=t.etf+t.az,cur=eq/a.tot*100,diff=cur-goal,excess=eq-goal/100*a.tot;
  const c=diff>10?2:diff>5?1:0;
  const msg=c===2?`<b>Valuta di vendere circa ${eur0(excess)}</b> di ETF/azioni per tornare all’obiettivo del ${fnum(goal,0)}%.`:c===1?`ETF e azioni sono ${fnum(diff,1)} punti sopra l’obiettivo: monitora. La soglia per valutare la vendita è +10 punti.`:diff<-5?`ETF e azioni sono ${fnum(-diff,1)} punti <b>sotto</b> l’obiettivo: per raggiungerlo mancano circa ${eur0(-excess)}. Puoi valutare acquisti graduali.`:'ETF e azioni sono in linea con l’obiettivo: mantenere.';
  const row=(l,v,g)=>{const p=v/a.tot*100;return `<div class="it"><span>${esc(l)}</span><span class="r">${eur0(v)} · <b>${fnum(p,1)}%</b> <span class="muted">/ obiettivo ${fnum(g,0)}%</span></span></div>`};
  return section('2 · Semaforo di ribilanciamento (operativo)',`<div class="v">${dot(c)} ${['Mantenere','Monitorare','Valutare vendita'][c]}</div>
  <div class="note${c===0?' ok':''}">${msg}</div>
  <div class="list">${row('ETF',a.v.etf,t.etf)}${row('Azioni',a.v.az,t.az)}${row('Totale azionario',eq,goal)}</div>
  <div class="muted">Patrimonio finanziario considerato ${eur0(a.tot)} (esclusi Cometa, TFR e immobili; BTP al valore di rimborso). Obiettivo ${Y}: ${esc(TF.src)}. Verde fino a +5 punti, giallo da +5 a +10, rosso oltre +10. Calcolo al lordo di tasse e commissioni: non è un consiglio di investimento.</div>
  <div class="acts">${btn('Modifica obiettivi','allocYear',String(Y),'sec sm')}</div>`);
}
function simSection(){
  if(!window.fhAllocation)return '';
  const a=window.fhAllocation(),eq=a.v.etf+a.v.az;if(!(eq>0))return '';
  let net=0;try{net=totals().net}catch(e){}
  const rows=[20,30,40].map(p=>{const loss=eq*p/100;return `<tr><td>−${p}%</td><td class="neg">−${eur0(loss)}</td><td>${a.tot>0?fnum(loss/a.tot*100,1)+'%':'—'}</td><td>${net>0?fnum(loss/net*100,1)+'%':'—'}</td></tr>`}).join('');
  return section('3 · Simulazione di un ribasso',`<p class="muted">Effetto di un calo di ETF e azioni (oggi ${eur0(eq)}) sul tuo patrimonio. Solo simulazione: i dati non vengono modificati.</p><div class="tw"><table><tr><th>Calo</th><th>Perdita</th><th>Sul finanziario</th><th>Sul netto</th></tr>${rows}</table></div><div class="muted">BTP, depositi e buoni non sono inclusi nel calo: il BTP tenuto a scadenza rimborsa comunque il nominale.</div>`);
}
VIEWS['investimenti.rischio']=()=>marketSection()+rebalSection()+simSection();
if(typeof SUBS==='object'){const key=SUBS.investimenti?'investimenti':null;
  if(key&&!SUBS[key].some(s=>s[0]==='rischio'))SUBS[key].push(['rischio','Rischio AI']);}
ACT.aiReload=()=>{mk=null;load(true)};
})();
