/* Financial Hub 2.3.1 – estensioni: depositi e buoni in Home, BTP "mantieni fino a scadenza",
   cedole crescenti (step-up), premio fedeltà, stima automatica buoni postali,
   Cometa con erogazione frazionata a durata definita. Nessun dato esistente viene modificato. */
(function(){
'use strict';
const ins=(arr,beforeKey,fields)=>{if(!arr||arr.some(f=>f.k===fields[0].k))return;const ix=arr.findIndex(f=>f.k===beforeKey);arr.splice(ix<0?arr.length:ix,0,...fields)};
ins(F.investment,'notes',[
 {k:'holdToMaturity',l:'Mantieni fino a scadenza',t:'check',help:'Solo BTP/obbligazioni con prezzo in % del nominale: nella pianificazione vale il rimborso, il prezzo non va aggiornato'},
 {k:'redemption',l:'Prezzo di rimborso (% del nominale)',t:'num',def:100},
 {k:'stepUp',l:'Cedole crescenti (data:tasso; …)',full:1,help:'Es. 2028-03-10:3,2; 2030-03-10:3,8 – dalle cedole successive a quella data vale il nuovo tasso annuo lordo'},
 {k:'loyaltyPct',l:'Premio fedeltà a scadenza (% del nominale)',t:'num',help:'Es. 0,8 se acquistato al collocamento e tenuto fino a scadenza'}]);
ins(F.postal,'netValue',[
 {k:'grossRate',l:'Rendimento annuo lordo (%)',t:'num',help:'Dal foglio informativo Poste. Vuoto = solo valore inserito a mano'},
 {k:'interestMode',l:'Interessi',t:'select',o:[['scadenza','Riconosciuti solo a scadenza (es. Premium)'],['maturazione','Maturano progressivamente']]}]);
ins(F.cometaParams,'conversion',[
 {k:'payoutMode',l:'Modalità di erogazione',t:'select',o:[['frazionata','Erogazione frazionata (durata definita)'],['rendita','Rendita con coefficiente']]},
 {k:'fracYears',l:'Durata erogazione frazionata (anni)',t:'num',def:15,help:'Minimo 5 anni. Il residuo resta investito; in caso di decesso va ai beneficiari'}]);
const pm=F.postal.find(f=>f.k==='netValue');if(pm){pm.req=0;pm.help='Facoltativo se hai indicato il rendimento: l’app calcola da sola il valore'}

/* ---------- BTP ---------- */
const isHTM=i=>!!i.holdToMaturity&&i.priceMode==='percent'&&(!i.maturity||i.maturity>=todayISO());
const nominalValue=i=>num(i.qty)*(num(i.redemption)||100)/100*fxOf(i);
const planValue=i=>isHTM(i)?nominalValue(i):invValue(i);
function steps(i){return String(i.stepUp||'').split(/[;\n]+/).map(s=>{const m=s.trim().match(/^(\d{4}-\d{2}-\d{2})\s*[:=]\s*([\d.,]+)\s*%?$/);return m?{date:m[1],rate:parseNum(m[2])}:null}).filter(x=>x&&Number.isFinite(x.rate)).sort((a,b)=>a.date.localeCompare(b.date))}
function rateAt(i,d){let r=num(i.couponRate);for(const s of steps(i))if(s.date<d)r=s.rate;return r}
const couponAmt=(i,d)=>num(i.qty)*rateAt(i,d)/100/num(i.couponFreq);
const loyaltyGross=i=>i.priceMode==='percent'?num(i.qty)*num(i.loyaltyPct)/100:0;
const netOf=(i,x)=>x*(1-num(i.taxRate)/100);
window.fhPlanValue=planValue;window.fhRateAt=rateAt;

/* ---------- Buoni postali ---------- */
function bfpCalc(p){const C=num(p.capital),r=num(p.grossRate)/100;if(!(r>0)||!p.issueDate||!(C>0))return null;
  const end=p.maturity||p.issueDate,T=Math.max(0,daysBetween(p.issueDate,end)/365.25),t=Math.min(T,Math.max(0,daysBetween(p.issueDate,todayISO())/365.25));
  const g=x=>C*(Math.pow(1+r,x)-1),tax=0.125;const grossEnd=g(T),netEnd=C+grossEnd*(1-tax);
  const netNow=p.interestMode==='maturazione'?C+g(t)*(1-tax):(t>=T&&T>0?netEnd:C);return{netNow,netEnd,grossEnd,years:T}}
const postalNow=p=>{const e=bfpCalc(p);return e?e.netNow:num(p.netValue)};
window.fhPostalNow=postalNow;window.fhBfp=bfpCalc;

/* ---------- Totali ---------- */
const _totals=totals;
totals=function(){const t=_totals();let dI=0,dP=0;
  state.investments.forEach(i=>{if(isHTM(i))dI+=nominalValue(i)-invValue(i)});
  state.postal.forEach(p=>{dP+=postalNow(p)-num(p.netValue)});
  t.investmentsMarket=t.investments;t.htmDelta=dI;t.investments+=dI;t.postal+=dP;
  ['liquidFin','financial','assets','net'].forEach(k=>t[k]+=dI+dP);
  t.missingPrices=state.investments.filter(i=>num(i.qty)>0&&!(num(i.price)>0)&&!isHTM(i)).length;return t};

/* ---------- Home ---------- */
const _home=viewHome;
viewHome=function(){const h=_home(),t=totals();const htm=state.investments.filter(isHTM);
  const g=`<div class="grid g3">${kv('Conti deposito',eur0(t.deposits))}${kv('Buoni postali',eur0(t.postal))}${htm.length?kv('BTP fino a scadenza',eur0(sum(htm,nominalValue))):''}</div>${htm.length?`<div class="muted" style="margin:-4px 0 10px">BTP “fino a scadenza” conteggiati al valore di rimborso (${eur0(sum(htm,nominalValue))}); a prezzi di mercato varrebbero ${eur0(sum(htm,invValue))}.</div>`:''}`;
  const mk='<div class="grid"><div class="card"><div class="k">Pensione prevista';return h.includes(mk)?h.replace(mk,g+mk):h+g};

/* ---------- Avvisi e scadenze ---------- */
const _alerts=alerts;
alerts=function(){const names=state.investments.filter(isHTM).map(i=>i.ticker||i.name);return _alerts().filter(m=>!(/^(Prezzo mancante|Prezzo non aggiornato): /.test(m)&&names.some(n=>m.startsWith('Prezzo mancante: '+n)||m.startsWith('Prezzo non aggiornato: '+n+' ('))))};
deadlines=function(){const t=todayISO(),lim=addMonths(t,12),out=[];
  state.deposits.forEach(d=>{if(d.end&&d.end>=t&&d.end<=lim)out.push({date:d.end,text:'Scadenza deposito '+(d.name||d.bank)})});
  state.postal.forEach(p=>{if(p.maturity&&p.maturity>=t&&p.maturity<=lim)out.push({date:p.maturity,text:'Scadenza buono '+(p.type||'')})});
  state.investments.forEach(i=>{const n=i.ticker||i.name;if(i.maturity&&i.maturity>=t&&i.maturity<=lim)out.push({date:i.maturity,text:'Rimborso '+n+(loyaltyGross(i)?' + premio fedeltà':'')});couponDates(i,t,lim).forEach(d=>{if(d!==i.maturity)out.push({date:d,text:'Cedola '+n+' ~'+eur(couponAmt(i,d))+' lordi'})})});
  if(state.settings.retirementDate>=t&&state.settings.retirementDate<=lim)out.push({date:state.settings.retirementDate,text:'Pensionamento previsto'});
  return out.sort((a,b)=>a.date.localeCompare(b.date))};
VIEWS['investimenti.cedole']=()=>{const t=todayISO(),lim=addMonths(t,24),rows=[];
  state.investments.forEach(i=>{couponDates(i,t,lim).forEach(d=>rows.push({d,i,amt:couponAmt(i,d),k:d===i.maturity?'Cedola + rimborso':'Cedola'}));
    if(i.maturity&&i.maturity>=t&&i.maturity<=lim&&loyaltyGross(i))rows.push({d:i.maturity,i,amt:loyaltyGross(i),k:'Premio fedeltà'})});
  rows.sort((a,b)=>a.d.localeCompare(b.d));
  const fut=state.investments.filter(i=>i.maturity&&i.maturity>=t&&num(i.couponFreq)>0&&i.priceMode==='percent');
  const tot=fut.map(i=>{const all=couponDates(i,t,i.maturity);return{i,n:all.length,g:sum(all,d=>couponAmt(i,d)),lg:loyaltyGross(i)}});
  return `<div class="note">Calendario stimato per obbligazioni e BTP (prezzo in % del nominale). Le cedole crescenti e il premio fedeltà sono considerati se indicati nello strumento. Netto = lordo × (1 − aliquota).</div>`
  +section('Prossimi 24 mesi',rows.length?`<div class="tw"><table><tr><th>Data</th><th>Strumento</th><th>Tipo</th><th>Lordo</th><th>Netto</th></tr>${rows.map(r=>`<tr><td>${fdate(r.d)}</td><td>${esc(r.i.ticker||r.i.name)}</td><td>${r.k}</td><td>${eur(r.amt)}</td><td>${eur(netOf(r.i,r.amt))}</td></tr>`).join('')}</table></div>`:'<div class="empty">Nessuna cedola o scadenza nei prossimi 24 mesi.</div>')
  +(tot.length?section('Fino alla scadenza',`<div class="tw"><table><tr><th>Strumento</th><th>Cedole</th><th>Cedole nette</th><th>Premio netto</th><th>Rimborso</th></tr>${tot.map(x=>`<tr><td>${esc(x.i.ticker||x.i.name)}<br><span class="muted">${fdate(x.i.maturity)}</span></td><td>${x.n}</td><td>${eur0(netOf(x.i,x.g))}</td><td>${x.lg?eur0(netOf(x.i,x.lg)):'—'}</td><td>${eur0(nominalValue(x.i))}</td></tr>`).join('')}</table></div>`):'')};

/* ---------- Dettaglio strumento ---------- */
const _inv=viewInvestment;
viewInvestment=function(id){const h=_inv(id),i=state.investments.find(x=>x.id===id);if(!i||i.priceMode!=='percent')return h;
  const st=steps(i),t=todayISO(),nx=couponDates(i,t,i.maturity||t)[0];
  const box=section(isHTM(i)?'🔒 Mantieni fino a scadenza':'Rimborso e cedole',`<div class="grid">${kv('Valore nominale',eur0(i.qty))}${kv('Rimborso previsto',eur0(nominalValue(i)))}${kv('Valore di mercato',num(i.price)>0?eur0(invValue(i)):'—')}${kv('Usato nella pianificazione',eur0(planValue(i)))}${kv('Tasso cedola attuale',fnum(rateAt(i,t),2)+' %')}${kv('Prossima cedola',nx?fdate(nx)+' · '+eur(netOf(i,couponAmt(i,nx)))+' netti':'—')}${loyaltyGross(i)?kv('Premio fedeltà',eur(netOf(i,loyaltyGross(i)))+' netti'):''}</div>${st.length?`<div class="muted">Cedole crescenti: ${st.map(s=>'dal '+fdate(s.date)+' '+fnum(s.rate,2)+'%').join(' · ')}</div>`:''}${isHTM(i)?'<div class="muted">Il prezzo di mercato non è necessario: il rimborso a scadenza resta soggetto al rischio dell’emittente.</div>':''}`);
  const mk='<section class="card"><h2>Andamento del prezzo';return h.includes(mk)?h.replace(mk,box+mk):h+box};

/* ---------- Buoni: scheda con valore attuale e valore a scadenza ---------- */
VIEWS['patrimonio.buoni']=()=>{const card=p=>{const e=bfpCalc(p),C=num(p.capital);
    const now=e?e.netNow:num(p.netValue),end=e?e.netEnd:null,grossEnd=e?C+e.grossEnd:num(p.grossValue);
    return section(esc(p.type||'Buono fruttifero'),`<div class="grid">${kv('Capitale investito',eur(C))}${kv('Valore netto oggi',eur(now))}${kv('Interessi netti maturati',eur(now-C),cls(now-C))}${kv('Netto a scadenza',end!==null?eur(end):'—',end!==null?'pos':'')}${kv('Lordo a scadenza',grossEnd?eur(grossEnd):'—')}${kv('Interessi netti a scadenza',end!==null?eur(end-C):'—',end!==null?'pos':'')}</div>
    <div class="muted">Emissione ${fdate(p.issueDate)} · scadenza ${fdate(p.maturity)}${p.series?' · serie '+esc(p.series):''}${e?' · rendimento '+fnum(p.grossRate,2)+'% lordo annuo, '+(p.interestMode==='maturazione'?'interessi maturati progressivamente':'interessi solo a scadenza'):' · valore inserito a mano al '+fdate(p.valueDate)}</div>
    ${p.notes?`<p class="muted">${esc(p.notes)}</p>`:''}<div class="acts">${btn('Aggiorna / Modifica','bfpEdit',p.id,'sec')}${btn('Elimina','bfpDel',p.id,'dan sm')}</div>`)};
  const tn=sum(state.postal,postalNow),te=sum(state.postal,p=>{const e=bfpCalc(p);return e?e.netEnd:num(p.netValue)});
  return `<div class="note">Se indichi il <b>rendimento annuo lordo</b>, l’app calcola da sola il valore di oggi e quello a scadenza (tassazione 12,5%, bollo escluso). Altrimenti usa il valore netto inserito a mano. Stime da verificare con Poste.</div><div class="acts">${btn('+ Nuovo buono','bfpAdd')}</div>`
   +(state.postal.length?`<div class="grid">${kv('Totale netto oggi',eur0(tn))}${kv('Totale netto a scadenza',eur0(te),'pos')}</div>`+state.postal.map(card).join(''):section('Nessun buono','<div class="empty">Nessun buono inserito.</div>'))};

/* ---------- Cometa: erogazione frazionata ---------- */
const payMode=()=>state.cometa.payoutMode||'frazionata';
const fracYears=()=>Math.max(5,Math.round(num(state.cometa.fracYears)||15));
const _cp=cometaProj;
cometaProj=function(rPct){const p=_cp(rPct);if(payMode()!=='frazionata')return p;const n=fracYears(),r=num(rPct)/100,tax=num(state.cometa.taxRate)/100,B=p.annuityBase;
  const pay=r?B*r/(1-Math.pow(1+r,-n)):B/n;return{...p,mode:'frazionata',fracN:n,annuityGross:pay,annuityNet:pay*(1-tax),totalNet:pay*n*(1-tax)}};
window.fhFracSchedule=function(rPct){const p=cometaProj(rPct),r=num(rPct)/100;let res=p.annuityBase;const rows=[],y0=retYear();for(let k=0;k<(p.fracN||0);k++){res=res*(1+r)-p.annuityGross;rows.push({y:y0+k,pay:p.annuityGross,net:p.annuityNet,res:Math.max(0,res)})}return rows};
const _com=VIEWS['previdenza.cometa'];
VIEWS['previdenza.cometa']=()=>{let h=_com();if(payMode()!=='frazionata')return h;
  h=h.replace(/<div class="note">Per stimare la rendita[\s\S]*?<\/div>/,'').replace('Rendita annua netta stimata','Erogazione annua netta ('+fracYears()+' anni)');
  h=h.replace(/(<tr><td>Erogazione annua netta[^<]*<\/td>)((?:<td>[^<]*<\/td>){3})/,(m,a)=>a+['prudente','intermedio','dinamico'].map(k=>`<td>${eur0(cometaProj(state.scenarios[k].cometa).annuityNet)}</td>`).join(''));
  const sc=window.fhFracSchedule(state.scenarios.intermedio.cometa);
  return h+section('Erogazione frazionata – '+fracYears()+' anni (scenario intermedio)',`<p class="muted">Dal ${retYear()} il capitale non liquidato (${fnum(100-num(state.cometa.liquidPct),0)}%) viene pagato in ${fracYears()} rate annue costanti, restando investito. In caso di decesso il residuo va ai beneficiari designati. Stima: durata minima 5 anni; condizioni e tassazione da verificare con Cometa.</p>
  ${lineChart([{name:'Capitale residuo',values:sc.map(r=>r.res)}],sc.map(r=>String(r.y)),{zero:true})}
  <div class="tw"><table><tr><th>Anno</th><th>Lordo</th><th>Netto</th><th>Residuo</th></tr>${sc.map(r=>`<tr><td>${r.y}</td><td>${eur0(r.pay)}</td><td>${eur0(r.net)}</td><td>${eur0(r.res)}</td></tr>`).join('')}</table></div>`)};

/* ---------- Piano 2027–2045 ---------- */
plan=function(key){const s=state.scenarios[key],T=totals(),R=retYear(),p=state.pension,rd=retDate();
  const frac=Math.min(1,Math.max(0,daysBetween(R+'-01-01',rd)/365));const cp=cometaProj(s.cometa),tp=tfrProj(),ms=mortgageSchedule();
  const isFr=cp.mode==='frazionata',N=cp.fracN||0;let cap=T.liquidFin;const rows=[];
  for(let y=2027;y<=2045;y++){const start=cap,k=y-2026,infl=Math.pow(1+num(s.infl)/100,k);const work=y<R?1:y===R?frac:0;
    const salary=num(p.salaryNetAnnual)*work;
    let com;if(isFr){const share=y<R?0:y===R?1-frac:y<R+N?1:y===R+N?frac:0;com=cp.annuityNet*share}else com=cp.annuityNet*(1-work);
    const pens=num(p.publicMonthly)*num(p.months)*(1-work)+com,other=num(p.otherAnnual);
    const loyal=sum(state.investments.filter(i=>i.maturity&&i.maturity.startsWith(String(y))&&i.maturity>=todayISO()),i=>netOf(i,loyaltyGross(i)));
    const lump=(y===R?tp.net+cp.capitalNet+num(p.lumpRetire):0)+loyal;
    const exp=(num(p.expensesWork)*work+num(p.expensesRetire)*(1-work))*infl*(1+num(s.expAdj)/100);
    const mort=sum(ms.rows.filter(r=>r.date.startsWith(String(y))),r=>r.payment);
    const gross=start>0?start*num(s.ret)/100:0,netRet=gross>0?gross*(1-num(s.tax)/100):gross,cost=start>0?start*num(s.cost)/100:0;
    const income=salary+pens+other,end=start+netRet-cost+income+lump-exp-mort-num(s.withdraw);
    rows.push({y,start,ret:netRet-cost,income,salary,pens,lump,exp,mort,end,gap:income-exp-mort,mortBal:mortgageBalanceAt(y+'-12-31')});cap=end}
  return rows};
})();
