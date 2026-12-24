/* Financial Hub 2.4 – Nuova Home: Liquidità · Investimenti · Fondo Cometa */
(function(){
'use strict';
const css=`.hx-hero{margin:-6px -14px 0;padding:18px 20px 64px;background:linear-gradient(160deg,#0b2233 0%,#123a52 55%,#0f5466 100%);color:#fff;border-radius:0 0 28px 28px;position:relative;overflow:hidden}
.hx-hero:after{content:"";position:absolute;right:-60px;top:-50px;width:220px;height:220px;border-radius:50%;background:radial-gradient(circle,#2fd3c133,transparent 70%)}
.hx-lbl{font-size:12.5px;opacity:.75;letter-spacing:.5px;text-transform:uppercase}.hx-net{font-size:38px;font-weight:800;letter-spacing:-1.2px;margin-top:4px}.hx-net small{font-size:21px;opacity:.8}
.hx-chip{display:inline-block;margin:8px 6px 0 0;background:#ffffff1a;border-radius:20px;padding:5px 11px;font-size:12px}.hx-chip.p{background:#2fd3c12e}.hx-chip.n{background:#ff8a8f33}
.hx-wrap{margin-top:-46px;position:relative}.hx-card{background:var(--card);border-radius:22px;padding:16px;box-shadow:0 8px 24px #0b223314;margin-bottom:12px;color:var(--ink)}
.hx-ttl{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.5px;font-weight:650}
.hx-comp{display:flex;height:12px;border-radius:8px;overflow:hidden;margin:10px 0 8px;background:var(--soft)}.hx-lg{display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;font-size:11.5px;color:var(--muted)}
.hx-lg i,.hx-n i{display:inline-block;width:8px;height:8px;border-radius:3px;margin-right:5px}
.hx-big{display:flex;align-items:center;gap:12px;cursor:pointer}.hx-ic{width:44px;height:44px;border-radius:14px;display:flex;align-items:center;justify-content:center;flex:none}
.hx-v{font-size:25px;font-weight:800;letter-spacing:-.5px}.hx-s{font-size:12px;color:var(--muted)}.hx-pct{margin-left:auto;font-weight:700;font-size:13px;padding:4px 9px;border-radius:12px;white-space:nowrap}
.hx-sub{margin-top:12px;border-top:1px solid var(--line);padding-top:6px}.hx-row{display:flex;justify-content:space-between;align-items:center;padding:7px 0;font-size:14px;gap:8px}
.hx-mini{height:5px;background:var(--soft);border-radius:4px;margin:-2px 0 4px}.hx-mini span{display:block;height:100%;border-radius:4px}
.hx-note{font-size:11.5px;color:var(--muted);margin-top:2px}.hx-two{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}.hx-two .hx-card{margin:0}.hx-two .hx-v{font-size:20px;margin-top:4px}
.hx-pen{background:linear-gradient(135deg,#fff8ea,var(--card));border:1px solid #f3e3bf}.hx-bar{height:8px;background:#f1e6cc;border-radius:6px;overflow:hidden;margin-top:10px}.hx-bar span{display:block;height:100%;background:linear-gradient(90deg,#e2a63b,#f2c86a)}
.hx-dl{display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);font-size:13.5px}.hx-dl:last-child{border:0}
.hx-dt{width:46px;text-align:center;background:var(--soft);border-radius:10px;padding:5px 0;font-size:11px;color:var(--brand);font-weight:700;line-height:1.2;flex:none}.hx-dt b{display:block;font-size:16px}
.hx-due{border:1px solid #f0c36a;background:linear-gradient(135deg,#fff4dc,var(--card))}
@media(prefers-color-scheme:dark){.hx-pen{background:linear-gradient(135deg,#3a3018,var(--card));border-color:#5a4a22}.hx-bar{background:#4a3f25}.hx-due{background:linear-gradient(135deg,#3a3018,var(--card))}}`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const svg=(d,c)=>`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC={liq:svg('<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/>','#1f7fa6'),inv:svg('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>','#0a7d8e'),com:svg('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>','#b07a14')};
const MESI=['GEN','FEB','MAR','APR','MAG','GIU','LUG','AGO','SET','OTT','NOV','DIC'];
const pv=i=>window.fhPlanValue?window.fhPlanValue(i):invValue(i);
const e0=n=>{const v=Math.round(num(n)),a=String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');return (v<0?'−':'')+a+' €'};
const pc=(x,tot)=>tot>0?Math.round(x/tot*100):0;
const euro2=n=>{const v=num(n),i=Math.trunc(Math.abs(v)),d=Math.round((Math.abs(v)-i)*100);const a=String(i+(d===100?1:0)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');return `${v<0?'−':''}${a}<small>,${String(d===100?0:d).padStart(2,'0')} €</small>`};
ACT.hxGo=(id)=>{const [t,s]=String(id).split(':');ui.tab=t;ui.detail=null;if(s)ui.sub[t]=s;render();scrollTo(0,0)};
viewHome=function(){const t=totals(),sn=state.snapshots,prev=[...sn].filter(s=>s.month<monthKey()).pop(),delta=prev?t.net-prev.net:null;
  const bonds=sum(state.investments.filter(i=>i.category==='BTP'||i.category==='Obbligazione'),pv);
  const equity=sum(state.investments.filter(i=>!(i.category==='BTP'||i.category==='Obbligazione')),pv);
  const inv=bonds+equity+t.deposits+t.postal,liq=t.liquid,com=t.cometa+t.tfr,fin=liq+inv+com;
  const htm=state.investments.filter(i=>i.holdToMaturity&&i.priceMode==='percent'&&num(i.qty)>0);
  const htmMkt=sum(htm,invValue),htmNom=sum(htm,pv);
  const parts=[['Obbligazioni e BTP',bonds,'#0a7d8e'],['ETF, azioni e altri',equity,'#2fb7a0'],['Conti deposito',t.deposits,'#5a6fd6'],['Buoni postali',t.postal,'#8a5cc2']].filter(p=>p[1]>0);
  const mx=Math.max(1,...parts.map(p=>p[1]));
  const months=Math.max(0,Math.ceil(daysBetween(todayISO(),retDate())/30.44));
  const due=window.fhMatured?window.fhMatured():[];const dl=deadlines().slice(0,4),al=alerts();
  const c=state.cometa,frac=(c.payoutMode||'frazionata')==='frazionata';
  return `<div class="hx-hero"><div class="hx-lbl">Patrimonio netto</div><div class="hx-net">${euro2(t.net)}</div>
   <span class="hx-chip">Aggiornato il ${fdate(state.meta.updated)} · ${new Date(state.meta.updated).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})}</span>${delta===null?'':`<span class="hx-chip ${delta>=0?'p':'n'}">${delta>=0?'▲ +':'▼ '}${e0(delta)} dal mese scorso</span>`}</div>
  <div class="hx-wrap">
  ${due.length?`<div class="hx-card hx-due"><div class="hx-ttl">⏰ Scaduti – da incassare</div>${due.map(x=>`<div class="hx-row"><span>${esc(x.name)}<div class="hx-note">scaduto il ${fdate(x.date)} · circa ${eur(x.amount)}</div></span><button type="button" class="btn sm" data-act="cashIn" data-kind="${x.kind}" data-id="${x.id}">Incassato</button></div>`).join('')}</div>`:''}
  <div class="hx-card"><div class="hx-ttl">Patrimonio finanziario · ${e0(fin)}</div>
   <div class="hx-comp"><span style="width:${pc(liq,fin)}%;background:#3aa0c8"></span><span style="width:${pc(inv,fin)}%;background:#0a7d8e"></span><span style="width:${pc(com,fin)}%;background:#e2a63b"></span></div>
   <div class="hx-lg"><span><i style="background:#3aa0c8"></i>Liquidità ${pc(liq,fin)}%</span><span><i style="background:#0a7d8e"></i>Investimenti ${pc(inv,fin)}%</span><span><i style="background:#e2a63b"></i>Cometa ${pc(com,fin)}%</span></div></div>
  <div class="hx-card"><div class="hx-big" data-act="hxGo" data-id="patrimonio:conti" role="button" tabindex="0"><div class="hx-ic" style="background:#e4f3fa">${IC.liq}</div><div><div class="hx-ttl">Liquidità</div><div class="hx-v">${e0(liq)}</div><div class="hx-s">${state.accounts.length} conti correnti${t.pcash?' · conto titoli':''}</div></div><div class="hx-pct" style="background:#e4f3fa;color:#1f7fa6">${pc(liq,fin)}%</div></div></div>
  <div class="hx-card"><div class="hx-big" data-act="hxGo" data-id="investimenti:strumenti" role="button" tabindex="0"><div class="hx-ic" style="background:#e2f4f3">${IC.inv}</div><div><div class="hx-ttl">Investimenti</div><div class="hx-v">${e0(inv)}</div><div class="hx-s">titoli, depositi e buoni</div></div><div class="hx-pct" style="background:#e2f4f3;color:#0a6c7d">${pc(inv,fin)}%</div></div>
   ${parts.length?`<div class="hx-sub">${parts.map(p=>`<div class="hx-row"><span class="hx-n"><i style="background:${p[2]}"></i>${p[0]}</span><b>${e0(p[1])}</b></div><div class="hx-mini"><span style="width:${p[1]/mx*100}%;background:${p[2]}"></span></div>`).join('')}${htm.length?`<div class="hx-note">BTP “fino a scadenza” al valore di rimborso (${e0(htmNom)}) · a prezzi di mercato ${e0(htmMkt)}</div>`:''}${t.missingPrices?`<div class="hx-note neg">${t.missingPrices} strumenti senza prezzo (contati a 0)</div>`:''}</div>`:''}</div>
  <div class="hx-card"><div class="hx-big" data-act="hxGo" data-id="previdenza:cometa" role="button" tabindex="0"><div class="hx-ic" style="background:#fdf1dc">${IC.com}</div><div><div class="hx-ttl">Fondo Cometa${t.tfr?' e TFR':''}</div><div class="hx-v">${e0(com)}</div><div class="hx-s">${esc(c.compartment||'')}${cometaLatest()?' · dato al '+fdate(cometaLatest().date):''}</div></div><div class="hx-pct" style="background:#fdf1dc;color:#b07a14">${pc(com,fin)}%</div></div>
   <div class="hx-sub"><div class="hx-row"><span>${frac?'Erogazione frazionata':'Rendita'}</span><b>${frac?(Math.max(5,Math.round(num(c.fracYears)||15)))+' anni dal '+retYear():'coefficiente '+fnum(c.conversion)+'%'}</b></div>${num(c.annualContrib)?`<div class="hx-row"><span>Contributi annui</span><b>${e0(c.annualContrib)}</b></div>`:''}${t.tfr?`<div class="hx-row"><span>TFR in azienda</span><b>${e0(t.tfr)}</b></div>`:''}</div></div>
  <div class="hx-two"><div class="hx-card" data-act="hxGo" data-id="patrimonio:immobili" role="button" tabindex="0"><div class="hx-ttl">Immobili</div><div class="hx-v">${e0(t.properties)}</div></div><div class="hx-card" data-act="hxGo" data-id="patrimonio:mutuo" role="button" tabindex="0"><div class="hx-ttl">Mutuo residuo</div><div class="hx-v ${t.mortgage?'neg':''}">${t.mortgage?e0(-t.mortgage):e0(0)}</div></div></div>
  <div class="hx-card hx-pen"><div class="hx-row" style="padding:0"><div><div class="hx-ttl" style="color:#9a6b12">Pensione · ${fdate(retDate())}</div><div class="hx-v" style="font-size:22px;margin-top:4px">${months?'≈ '+months+' mesi':'Raggiunta'}</div></div><div class="hx-s" style="text-align:right">${state.settings.birthYear?'a '+(retYear()-num(state.settings.birthYear))+' anni':''}</div></div><div class="hx-bar"><span style="width:${Math.min(100,Math.max(3,100-months/60*100))}%"></span></div></div>
  <div class="hx-card"><div class="hx-ttl" style="margin-bottom:4px">Prossime scadenze</div>${dl.length?dl.map(d=>{const p=d.date.split('-');return `<div class="hx-dl"><div class="hx-dt"><b>${p[2]}</b>${MESI[Number(p[1])-1]} ${p[0].slice(2)}</div><div style="flex:1">${esc(d.text)}</div></div>`}).join(''):'<div class="empty">Nessuna scadenza nei prossimi 12 mesi</div>'}</div>
  ${al.length?`<details class="hx-card"><summary class="hx-ttl" style="cursor:pointer">⚠️ Avvisi (${al.length})</summary><div class="list">${al.slice(0,10).map(a=>`<div class="it"><span>${esc(a)}</span></div>`).join('')}</div></details>`:`<div class="hx-card"><div class="note ok" style="margin:0">Tutti i dati risultano aggiornati.</div></div>`}
  </div>`};
})();
