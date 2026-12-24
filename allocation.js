/* Financial Hub 2.3 – Ripartizione con obiettivi annuali. Esclusi Fondo Cometa, TFR e immobili. */
(function(){
'use strict';
const CLASSES=[{k:'liq',label:'Liquidità',color:'#5b8fa8'},{k:'obb',label:'Obbligazioni, depositi e buoni',color:'#2f9e6d'},{k:'etf',label:'ETF',color:'#0a7d8e'},{k:'az',label:'Azioni',color:'#e0a22f'},{k:'alt',label:'Altro (fondi, altri strumenti)',color:'#8a5cc2'}];
const DEF_TARGET={liq:25,obb:55,etf:15,az:5,alt:0},YEARS_AHEAD=5;
const curYear=()=>new Date().getFullYear();
const planYears=()=>{const y=curYear();return Array.from({length:YEARS_AHEAD+1},(_,i)=>y+i)};
const plan=()=>{if(!state.settings.allocPlan||typeof state.settings.allocPlan!=='object')state.settings.allocPlan={};return state.settings.allocPlan};
const clean=o=>{const t={};CLASSES.forEach(c=>t[c.k]=num(o&&o[c.k]));return t};
function targetFor(y){const p=plan();if(p[y])return{t:clean(p[y]),src:'impostato per il '+y,set:true};
  const prev=Object.keys(p).map(Number).filter(k=>k<y).sort((a,b)=>b-a)[0];if(prev)return{t:clean(p[prev]),src:'ripreso dal '+prev+' (anno '+y+' non impostato)',set:false};
  if(state.settings.allocTarget)return{t:clean({...DEF_TARGET,...state.settings.allocTarget}),src:'obiettivo generale',set:false};
  return{t:{...DEF_TARGET},src:'valori iniziali (25/55/15/5)',set:false}}
const valOf=i=>window.fhPlanValue?window.fhPlanValue(i):invValue(i);
const postOf=p=>window.fhPostalNow?window.fhPostalNow(p):num(p.netValue);
function classOf(i){if(i.category==='ETF')return 'etf';if(i.category==='Azione')return 'az';if(i.category==='BTP'||i.category==='Obbligazione')return 'obb';return 'alt'}
function allocation(){const v={liq:0,obb:0,etf:0,az:0,alt:0},det={liq:[],obb:[],etf:[],az:[],alt:[]};
  state.accounts.forEach(a=>{const b=accBal(a);v.liq+=b;if(b)det.liq.push([a.name,b])});
  state.portfolios.forEach(p=>{const c=num(p.cash);v.liq+=c;if(c)det.liq.push(['Liquidità '+p.name,c])});
  state.deposits.forEach(d=>{const x=depCalc(d).valueNow;v.obb+=x;if(x)det.obb.push(['Deposito '+(d.name||d.bank),x])});
  state.postal.forEach(p=>{const x=postOf(p);v.obb+=x;if(x)det.obb.push(['Buono '+(p.type||''),x])});
  const missing=[];state.investments.forEach(i=>{const k=classOf(i),x=valOf(i);if(num(i.qty)>0&&!(x>0))missing.push(i.ticker||i.name);v[k]+=x;if(x)det[k].push([i.ticker||i.name,x])});
  return{v,det,tot:CLASSES.reduce((s,c)=>s+v[c.k],0),missing}}
window.fhAllocation=allocation;window.fhTargetFor=targetFor;
function stack(t){return `<div style="display:flex;height:14px;border-radius:7px;overflow:hidden;background:var(--soft)" role="img" aria-label="Ripartizione obiettivo">${CLASSES.filter(c=>t[c.k]>0).map(c=>`<span style="width:${t[c.k]}%;background:${c.color}"></span>`).join('')}</div>`}
function planSection(){const Y=curYear(),ys=planYears();const vis=CLASSES.filter(c=>c.k!=='alt'||ys.some(y=>targetFor(y).t.alt>0));
  return section('Piano di ripartizione '+ys[0]+'–'+ys[ys.length-1],`<p class="muted">Ripartizione obiettivo per anno. Gli anni non impostati riprendono l’obiettivo precedente.</p><div class="tw"><table><tr><th>Anno</th>${vis.map(c=>`<th>${esc(c.k==='obb'?'Obbl./dep.':c.label)}</th>`).join('')}<th></th></tr>${ys.map(y=>{const f=targetFor(y);return `<tr${y===Y?' style="font-weight:700"':''}><td>${y}${f.set?'':' <span class="muted">*</span>'}</td>${vis.map(c=>`<td>${fnum(f.t[c.k],0)}%</td>`).join('')}<td><button type="button" class="btn sec sm" data-act="allocYear" data-id="${y}">Modifica</button></td></tr>`}).join('')}</table></div><div class="muted">* anno non impostato: vale l’obiettivo precedente.</div><h3>Evoluzione degli obiettivi</h3>${ys.map(y=>`<div class="hbar"><div class="row" style="font-size:13px"><span>${y}</span></div>${stack(targetFor(y).t)}</div>`).join('')}<div class="legend">${vis.map(c=>`<span><i style="background:${c.color}"></i>${esc(c.label)}</span>`).join('')}</div><div class="acts">${btn('Cancella anni impostati','allocClear','','sec sm')}</div>`)}
function view(){const a=allocation(),Y=curYear(),TF=targetFor(Y),t=TF.t;
  if(!(a.tot>0))return section('Ripartizione del patrimonio finanziario','<div class="empty">Inserisci saldi dei conti e prezzi degli investimenti per vedere la ripartizione.</div>')+planSection();
  const rows=CLASSES.filter(c=>a.v[c.k]>0||t[c.k]>0).map(c=>{const cur=a.v[c.k]/a.tot*100,goal=t[c.k];return{c,cur,goal,diff:cur-goal,move:goal/100*a.tot-a.v[c.k]}});
  const bars=rows.map(r=>`<div class="hbar"><div class="row" style="font-size:13.5px"><span>${esc(r.c.label)}</span><b>${fnum(r.cur,1)}% <span class="muted">/ obiettivo ${fnum(r.goal,0)}%</span></b></div><div class="tr" style="position:relative"><span style="width:${Math.min(100,r.cur)}%;background:${r.c.color}"></span><i style="position:absolute;top:-3px;bottom:-3px;left:${Math.min(100,r.goal)}%;width:2px;background:currentColor;opacity:.75" aria-hidden="true"></i></div></div>`).join('');
  return `<div class="note">Solo patrimonio finanziario disponibile: <b>esclusi Fondo Cometa, TFR e immobili</b>. BTP “fino a scadenza” al valore di rimborso.${a.missing.length?' <b>Senza prezzo (contati a 0):</b> '+a.missing.map(esc).join(', ')+'.':''}</div>
  <div class="grid">${kv('Obiettivo '+Y,'<span style="font-size:15px">'+esc(TF.src)+'</span>')}${kv('Totale considerato',eur0(a.tot))}${kv('Scostamento massimo',fnum(Math.max(...rows.map(r=>Math.abs(r.diff))),1)+' punti')}</div>
  ${section('Ripartizione attuale',donut(rows.map(r=>({label:r.c.label,value:a.v[r.c.k]}))))}
  ${section('Attuale e obiettivo '+Y,bars+'<div class="muted">Barra = quota attuale; linea verticale = obiettivo.</div>')}
  ${section('Dettaglio e ribilanciamento',`<div class="tw"><table><tr><th>Classe</th><th>Valore</th><th>Attuale</th><th>Obiettivo</th><th>Scost.</th></tr>${rows.map(r=>`<tr><td>${esc(r.c.label)}</td><td>${eur0(a.v[r.c.k])}</td><td>${fnum(r.cur,1)}%</td><td>${fnum(r.goal,0)}%</td><td class="${Math.abs(r.diff)>=5?'neg':''}">${r.diff>=0?'+':''}${fnum(r.diff,1)}</td></tr>`).join('')}</table></div><h3>Per tornare all’obiettivo (indicativo)</h3><div class="list">${rows.map(r=>`<div class="it"><span>${esc(r.c.label)}</span><span class="r ${r.move>0?'pos':r.move<0?'neg':''}">${Math.abs(r.move)<1?'in linea':(r.move>0?'aggiungere ':'ridurre ')+eur0(Math.abs(r.move))}</span></div>`).join('')}</div><div class="muted">Calcolo aritmetico, al lordo di tasse e commissioni: non è un consiglio di investimento.</div><div class="acts">${btn('Modifica obiettivo '+Y,'allocYear',String(Y),'sec')}</div>`)}
  ${planSection()}
  ${section('Cosa c’è in ogni classe',CLASSES.filter(c=>a.det[c.k].length).map(c=>`<details><summary>${esc(c.label)} – ${eur0(a.v[c.k])}</summary><div class="list">${a.det[c.k].sort((x,y)=>y[1]-x[1]).map(([n,x])=>`<div class="it"><span>${esc(n)}</span><span class="r">${eur(x)}</span></div>`).join('')}</div></details>`).join(''))}`}
VIEWS['patrimonio.ripartizione']=view;
if(!SUBS.patrimonio.some(s=>s[0]==='ripartizione'))SUBS.patrimonio.splice(1,0,['ripartizione','Ripartizione']);
ACT.allocYear=(id)=>{const y=Number(id)||curYear();const f=targetFor(y);openForm('Obiettivo di ripartizione '+y+' (%)',CLASSES.map(c=>({k:c.k,l:c.label+' (%)',t:'num'})),f.t,async d=>{const s=CLASSES.reduce((x,c)=>x+num(d[c.k]),0);if(Math.abs(s-100)>0.01)return 'Il totale deve essere 100% (ora è '+fnum(s,1)+'%)';plan()[y]=clean(d);await save('Obiettivo '+y+' salvato')},f.set?'Il totale deve essere 100.':'Valori proposti: '+esc(f.src)+'. Il totale deve essere 100.')};
ACT.allocEdit=()=>ACT.allocYear(String(curYear()));
ACT.allocClear=async()=>{if(!Object.keys(plan()).length)return toast('Nessun anno impostato');if(await ask('Cancellare il piano?','Gli obiettivi per anno verranno eliminati. I dati del patrimonio non vengono toccati.','Cancella')){state.settings.allocPlan={};await save('Piano cancellato')}};
})();
