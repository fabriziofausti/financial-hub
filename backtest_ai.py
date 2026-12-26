"""Backtest esplorativo di segnali AI. Dati FRED reali, nessun dato sintetico."""
import csv, io, json, math, pathlib, urllib.request
from collections import Counter
from datetime import datetime
from statistics import mean

SERIES=['NASDAQ100','NASDAQSOX','VXNCLS']
OUT=pathlib.Path('ai_backtest_results.json')
def load(s):
    url=f'https://fred.stlouisfed.org/graph/fredgraph.csv?id={s}'
    req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 (compatible; FinancialHubResearch/1.0)'})
    with urllib.request.urlopen(req,timeout=35) as r: content=r.read().decode('utf-8-sig')
    rows=list(csv.DictReader(io.StringIO(content)))
    if not rows or s not in rows[0]: raise ValueError(f'Formato non valido per {s}: {rows[:1]}')
    values={}
    for row in rows:
        try:
            v=float(row[s]); d=row.get('DATE') or row.get('observation_date')
            if d and math.isfinite(v) and v>0: values[d]=v
        except (ValueError,TypeError):pass
    if len(values)<1000:raise ValueError(f'Serie {s} troppo corta: {len(values)}')
    return values

def calc(nas,sox,vxn,params):
    dates=sorted(set(nas)&set(sox)&set(vxn)); n=len(dates)
    a=[nas[d] for d in dates]; b=[sox[d] for d in dates]; c=[vxn[d] for d in dates]
    ma=[None]*n; peak=[None]*n; mkt=[None]*n; vol=[None]*n
    for i in range(251,n):
        ma[i]=mean(a[i-199:i+1]); peak[i]=max(b[i-251:i+1]);
        below=a[i]/ma[i]-1; dd=b[i]/peak[i]-1
        mkt[i]=2 if below<=-params['ma_red'] and dd<=-params['sox_red'] else (1 if below<0 or dd<=-params['sox_yellow'] else 0)
        vol[i]=2 if c[i]>params['vxn_red'] else (1 if c[i]>=params['vxn_yellow'] else 0)
    # Solo 2 indicatori giornalieri: nessuna simulazione del terzo (fondamentali trimestrali).
    # Un 'rosso confermato' richiede contemporaneamente rosso mercati e rosso VXN per 3 sedute.
    red=[False]*n; yellow=[False]*n
    for i in range(253,n):
        red[i]=all(mkt[j]==2 and vol[j]==2 for j in range(i-2,i+1))
        yellow[i]=(mkt[i] or 0)+(vol[i] or 0)>=2
    # Entrata del segnale: primo giorno dopo un periodo senza rosso.
    events=[i for i in range(253,n) if red[i] and not red[i-1]]
    def eval_events(es, horizon):
        rr=[]
        for i in es:
            if i+horizon<n:rr.append(a[i+horizon]/a[i]-1)
        return {'n':len(rr),'media_pct':round(100*mean(rr),2) if rr else None,
                'ribassi_oltre_10pct':sum(r<=-.10 for r in rr),
                'ribassi_oltre_20pct':sum(r<=-.20 for r in rr),
                'quota_ribassi_oltre_10pct':round(sum(r<=-.10 for r in rr)/len(rr),3) if rr else None}
    def segment(start,end):
        es=[i for i in events if start<=dates[i]<=end]
        return {'eventi_rossi':len(es),'date_segnali':[dates[i] for i in es],
                'successivi_20_giorni':eval_events(es,20),
                'successivi_60_giorni':eval_events(es,60),
                'successivi_90_giorni':eval_events(es,90)}
    return {'periodo_dati':[dates[0],dates[-1]],'soglie':params,
            'calibrazione_2005_2018':segment('2005-01-01','2018-12-31'),
            'verifica_2019_2026':segment('2019-01-01','2026-12-31'),
            'nota':'Solo indicatori di mercato e volatilita. Nessun indicatore trimestrale capex/OCF; nessuna probabilita di crollo validata. Rendimenti misurati da chiusura segnale, non performance di una strategia eseguibile.'}

def main():
    raw={s:load(s) for s in SERIES}
    candidates=[]
    for mr in [0.01,0.03,0.05]:
      for sr in [0.15,0.20,0.25]:
       for vr in [30,35,40]:
        p={'ma_red':mr,'sox_red':sr,'sox_yellow':0.15,'vxn_yellow':25,'vxn_red':vr}
        candidates.append(calc(raw['NASDAQ100'],raw['NASDAQSOX'],raw['VXNCLS'],p))
    # NESSUNA selezione ottimizzata sui dati 2019-26: stampiamo tutte le combinazioni e quella proposta.
    proposed=next(x for x in candidates if x['soglie']['ma_red']==0.03 and x['soglie']['sox_red']==0.20 and x['soglie']['vxn_red']==35)
    result={'fonti':{s:f'https://fred.stlouisfed.org/series/{s}' for s in SERIES},
            'generato':datetime.now().isoformat(),'proposta':proposed,'sensibilita_27_combinazioni':candidates,
            'limiti':['Nessuna serie trimestrale di capex/OCF inclusa','Il backtest non dimostra che una vendita anticipi un crollo','Non sono calcolati costi, imposte o riacquisti','Valutazione out-of-sample da interpretare con cautela']}
    OUT.write_text(json.dumps(result,ensure_ascii=False,indent=2))
    print('DATI REALI:',{s:(len(raw[s]),max(raw[s])) for s in SERIES})
    print('SOGLIE PROPOSTE:',proposed['soglie'])
    for k in ['calibrazione_2005_2018','verifica_2019_2026']:
        print(k,proposed[k])
    print('Risultati:',OUT)
if __name__=='__main__':main()
