"""AI Risk Monitor - fase 1: indicatori fondamentali dai bilanci ufficiali SEC (XBRL).
Per ogni trimestre calcola, su 12 mesi mobili (TTM), per Microsoft, Alphabet, Amazon, Meta:
  copertura = flusso di cassa operativo / investimenti (capex) x 100
e per Nvidia la crescita annua dei ricavi. Usa la data di DEPOSITO del bilancio (nessun dato 'dal futuro').
Poi confronta i segnali con l'andamento successivo del Nasdaq-100. Nessun dato personale, nessun dato inventato."""
import json, time, urllib.request
from datetime import date, datetime, timedelta, timezone

UA = {'User-Agent': 'FinancialHub personal research github.com/fabriziofausti', 'Accept-Encoding': 'identity'}
CIK = {'Microsoft': '0000789019', 'Alphabet': '0001652044', 'Amazon': '0001018724', 'Meta': '0001326801', 'Nvidia': '0001045810'}
HYPER = ['Microsoft', 'Alphabet', 'Amazon', 'Meta']
TAGS = {'ocf': ['NetCashProvidedByUsedInOperatingActivities'],
        'capex': ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets'],
        'rev': ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax']}

def get(url, tries=3):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
                return json.loads(r.read().decode())
        except Exception as e:
            print(f'  tentativo {k+1} fallito: {e}', flush=True); time.sleep(5 * (k + 1))
    raise SystemExit(f'ERRORE: fonte non raggiungibile: {url}')

D = lambda s: date.fromisoformat(s)

def facts(cf, keys):
    """Restituisce la serie con piu' dati recenti tra i tag possibili: lista di (start,end,val,filed)."""
    best = []
    for k in keys:
        u = cf['facts'].get('us-gaap', {}).get(k, {}).get('units', {}).get('USD', [])
        rows = [(D(x['start']), D(x['end']), float(x['val']), D(x['filed'])) for x in u if 'start' in x and x.get('form') in ('10-K', '10-Q', '10-K/A', '10-Q/A')]
        if rows and (not best or max(r[1] for r in rows) > max(r[1] for r in best)):
            best = rows
    return best

def ttm(rows):
    """TTM per ogni data di chiusura trimestre: {end: (valore, filed)}; da dati annuali e progressivi (YTD)."""
    by = {}
    for s, e, v, f in rows:
        cur = by.get((s, e))
        if not cur or f < cur[1]:
            by[(s, e)] = (v, f)            # prima pubblicazione: cio' che si sapeva allora
    def find(end, days, tol=20):
        c = [(k, x) for k, x in by.items() if abs((k[1] - end).days) <= 6 and abs((k[1] - k[0]).days - days) <= tol]
        return c[0] if c else None
    out = {}
    for (s, e), (v, f) in by.items():
        dur = (e - s).days
        if 340 <= dur <= 380:
            out[e] = (v, f)
        elif 70 <= dur < 340:
            prev_ytd = find(e - timedelta(days=364), dur)
            fy = find(s - timedelta(days=1), 364)
            if prev_ytd and fy:
                out.setdefault(e, (v + fy[1][0] - prev_ytd[1][0], max(f, fy[1][1], prev_ytd[1][1])))
    return out

def nasdaq():
    p1 = int(datetime(2012, 1, 1, tzinfo=timezone.utc).timestamp()); p2 = int(time.time())
    j = get(f'https://query1.finance.yahoo.com/v8/finance/chart/%5ENDX?period1={p1}&period2={p2}&interval=1d')
    r = j['chart']['result'][0]
    return [(datetime.fromtimestamp(t, timezone.utc).date(), v) for t, v in zip(r['timestamp'], r['indicators']['quote'][0]['close']) if v]

def main():
    data = {}
    for n, c in CIK.items():
        print(f'Scarico bilanci SEC: {n}', flush=True)
        cf = get(f'https://data.sec.gov/api/xbrl/companyfacts/CIK{c}.json'); time.sleep(0.5)
        data[n] = {k: ttm(facts(cf, t)) for k, t in TAGS.items()}
        print(f"  trimestri TTM - cassa: {len(data[n]['ocf'])}, capex: {len(data[n]['capex'])}, ricavi: {len(data[n]['rev'])}", flush=True)
    ndx = nasdaq(); print(f'Nasdaq-100: {len(ndx)} giorni\n', flush=True)
    def ndx_at(d):
        c = [v for x, v in ndx if x <= d]; return c[-1] if c else None
    def ndx_worst(d, days):
        c = [v for x, v in ndx if d < x <= d + timedelta(days=days)]; base = ndx_at(d)
        return round(100 * (min(c) / base - 1), 1) if c and base else None
    # trimestri: fine trimestre comune alle 4 hyperscaler (tolleranza 6 giorni sulle date)
    ends = sorted(e for e in data['Microsoft']['ocf'] if e >= date(2013, 1, 1))
    rows = []
    for e in ends:
        ocf = capex = 0; filed = e; ok = True
        for n in HYPER:
            def pick(m):
                c = [k for k in m if abs((k - e).days) <= 6]; return m[c[0]] if c else None
            a, b = pick(data[n]['ocf']), pick(data[n]['capex'])
            if not a or not b: ok = False; break
            ocf += a[0]; capex += abs(b[0]); filed = max(filed, a[1], b[1])
        if not ok or capex <= 0: continue
        cov = 100 * ocf / capex
        nv = data['Nvidia']['rev']; nvk = sorted(nv)
        cur = [k for k in nvk if k <= e and nv[k][1] <= filed]
        g = None
        if cur:
            k = cur[-1]; old = [j for j in nvk if abs((j - (k - timedelta(days=364))).days) <= 8]
            if old: g = round(100 * (nv[k][0] / nv[old[0]][0] - 1), 1)
        rows.append({'trimestre': e.isoformat(), 'noto_dal': filed.isoformat(), 'copertura_pct': round(cov, 1),
                     'capex_mld': round(capex / 1e9, 1), 'cassa_mld': round(ocf / 1e9, 1), 'nvidia_crescita_ricavi_pct': g,
                     'nasdaq_peggior_ribasso_6m_pct': ndx_worst(filed, 182), 'nasdaq_peggior_ribasso_12m_pct': ndx_worst(filed, 365)})
    print('=========== COPERTURA INVESTIMENTI AI (Microsoft+Alphabet+Amazon+Meta, 12 mesi mobili) ===========')
    print('trimestre  | noto dal   | copertura | capex mld$ | Nvidia ricavi a/a | Nasdaq peggior calo 6m | 12m')
    for r in rows:
        print(f"{r['trimestre']} | {r['noto_dal']} | {r['copertura_pct']:>7}% | {r['capex_mld']:>8} | {str(r['nvidia_crescita_ricavi_pct'])+'%':>9} | {str(r['nasdaq_peggior_ribasso_6m_pct'])+'%':>8} | {str(r['nasdaq_peggior_ribasso_12m_pct'])+'%':>7}")
    print('\n=========== VERIFICA SOGLIE (calo Nasdaq >15% entro 12 mesi dalla pubblicazione) ===========')
    for name, test in [('copertura < 120%', lambda r: r['copertura_pct'] < 120), ('copertura < 100%', lambda r: r['copertura_pct'] < 100),
                       ('copertura scesa >20 punti in 4 trimestri', None), ('Nvidia ricavi a/a < 0%', lambda r: (r['nvidia_crescita_ricavi_pct'] or 1) < 0)]:
        sel = []
        for i, r in enumerate(rows):
            hit = (i >= 4 and rows[i-4]['copertura_pct'] - r['copertura_pct'] > 20) if test is None else test(r)
            if hit and r['nasdaq_peggior_ribasso_12m_pct'] is not None: sel.append(r)
        base = [r for r in rows if r['nasdaq_peggior_ribasso_12m_pct'] is not None]
        f = lambda L: sum(r['nasdaq_peggior_ribasso_12m_pct'] <= -15 for r in L)
        print(f"{name:<42}: segnali {len(sel):>2}, seguiti da calo >15%: {f(sel)}"
              f"  | tutti i trimestri: {f(base)}/{len(base)}")
    print('\nLIMITI: capex include tutti gli investimenti, non solo AI; pochi episodi di crisi nel periodo; risultati passati non garantiscono il futuro.')
    json.dump(rows, open('ai_fondamentali_results.json', 'w'), indent=1)

if __name__ == '__main__':
    main()
