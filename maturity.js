/* Financial Hub 2.3.2 – Strumenti scaduti: avviso in Home e pulsante "Incassato"
   che chiude buoni, depositi e BTP e (a scelta) aggiorna il saldo del conto. */
(function(){
'use strict';
const T=()=>todayISO();
const origPN=window.fhPostalNow||(p=>num(p.netValue));
window.fhPostalNow=p=>p.closed?0:origPN(p);
const _dep=depCalc;
depCalc=function(d,at){const c=_dep(d,at);return d.closed?{...c,valueNow:0}:c};
const _totals=totals;
totals=function(){const t=_totals();const x=sum(state.postal.filter(p=>p.closed),origPN);
  t.postal-=x;['liquidFin','financial','assets','net'].forEach(k=>t[k]-=x);return t};
const loyNet=i=>i.priceMode==='percent'?num(i.qty)*num(i.loyaltyPct)/100*(1-num(i.taxRate)/100):0;
const redeem=i=>num(i.qty)*(num(i.redemption)||100)/100*(i.priceMode==='percent'?1:0);
function matured(){const t=T(),out=[];
  state.postal.forEach(p=>{if(!p.closed&&p.maturity&&p.maturity<=t)out.push({kind:'bfp',id:p.id,name:'Buono '+(p.type||''),date:p.maturity,amount:origPN(p)})});
  state.deposits.forEach(d=>{if(!d.closed&&d.end&&d.end<=t)out.push({kind:'dep',id:d.id,name:'Deposito '+(d.name||d.bank),date:d.end,amount:_dep(d).valueEnd})});
  state.investments.forEach(i=>{if(num(i.qty)>0&&i.maturity&&i.maturity<=t&&i.priceMode==='percent')out.push({kind:'inv',id:i.id,name:i.ticker||i.name,date:i.maturity,amount:redeem(i)+loyNet(i)})});
  return out.sort((a,b)=>a.date.localeCompare(b.date))}
window.fhMatured=matured;
const _home=viewHome;
viewHome=function(){const h=_home(),m=matured();if(!m.length)return h;
  const box=section('⏰ Scaduti – da incassare',`<div class="note">Finché non tocchi <b>Incassato</b>, questi importi restano nel patrimonio. Se hai già aggiornato il saldo del conto, risultano contati due volte.</div><div class="list">${m.map(x=>`<div class="it"><div><div class="t">${esc(x.name)}</div><div class="s">scaduto il ${fdate(x.date)} · circa ${eur(x.amount)}</div></div><button type="button" class="btn sm" data-act="cashIn" data-kind="${x.kind}" data-id="${x.id}">Incassato</button></div>`).join('')}</div>`);
  const i=h.indexOf('<div class="grid');return i>0?h.slice(0,i)+box+h.slice(i):box+h};
const _alerts=alerts;
alerts=function(){return matured().map(x=>'Scaduto il '+fdate(x.date)+': '+x.name+' – registra l’incasso').concat(_alerts())};
ACT.cashIn=(id,el)=>{const kind=el.dataset.kind,x=matured().find(m=>m.kind===kind&&m.id===id);if(!x)return toast('Elemento non più da incassare',true);
  const accs=state.accounts.map(a=>[a.id,a.name]);
  openForm('Incassato: '+x.name,[{k:'date',l:'Data incasso',t:'date',req:1},{k:'amount',l:'Importo incassato (€)',t:'num',req:1,help:'Proposto dall’app: correggilo con l’importo effettivo'},{k:'account',l:'Conto di accredito',t:'select',o:[['','— nessuno —']].concat(accs)},{k:'addToAccount',l:'Aggiungi l’importo al saldo del conto',t:'check',help:'Scegli No se hai già aggiornato il saldo'}],{date:T(),amount:Math.round(x.amount*100)/100,account:accs.length?accs[0][0]:'',addToAccount:true},async d=>{
    if(!(d.amount>0))return 'Indica un importo maggiore di zero';
    if(kind==='bfp'||kind==='dep'){const o=state[kind==='bfp'?'postal':'deposits'].find(v=>v.id===id);Object.assign(o,{closed:true,closedDate:d.date,closedAmount:d.amount,closedAccount:d.account})}
    else{const i=state.investments.find(v=>v.id===id);const ln=loyNet(i);const e=applyOperation(i,{type:'Rimborso',date:d.date,qty:i.qty,price:num(i.redemption)||100,fees:0,note:'Rimborso a scadenza'});if(e)return e;
      if(ln>0)state.operations.push({id:uid(),ts:Date.now(),investmentId:i.id,type:'Cedola',date:d.date,qty:0,price:0,fees:0,amount:ln,realized:0,note:'Premio fedeltà (netto)'})}
    if(d.addToAccount&&d.account){const a=state.accounts.find(v=>v.id===d.account);if(a){const prev=accBal(a),same=a.readings.find(r=>r.date===d.date);if(same)same.balance=prev+d.amount;else a.readings.push({id:uid(),date:d.date,balance:prev+d.amount})}}
    await save('Incasso registrato'+(d.addToAccount&&d.account?' e saldo del conto aggiornato':''))},'L’elemento viene chiuso (resta nello storico) e non è più contato nel patrimonio.')};
ACT.cashUndo=async(id,el)=>{const k=el.dataset.kind==='bfp'?'postal':'deposits',o=state[k].find(v=>v.id===id);if(!o)return;
  if(await ask('Riaprire?','L’elemento tornerà nel patrimonio. Il saldo del conto <b>non</b> viene modificato: correggilo a mano se serve.','Riapri',false)){o.closed=false;await save('Elemento riaperto')}};
function wrapList(view,key,kind,label){const orig=VIEWS[view];VIEWS[view]=()=>{const all=state[key],open=all.filter(v=>!v.closed),closed=all.filter(v=>v.closed);
  state[key]=open;let h;try{h=orig()}finally{state[key]=all}
  return h+(closed.length?section(label+' incassati',`<div class="list">${closed.map(v=>`<div class="it"><div><div class="t">${esc(v.type||v.name||v.bank)}</div><div class="s">incassato il ${fdate(v.closedDate)} · ${eur(v.closedAmount)}</div></div><button type="button" class="btn sec sm" data-act="cashUndo" data-kind="${kind}" data-id="${v.id}">Riapri</button></div>`).join('')}</div>`):'')}}
wrapList('patrimonio.buoni','postal','bfp','Buoni');
wrapList('patrimonio.depositi','deposits','dep','Depositi');
})();
