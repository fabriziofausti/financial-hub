"""AI Risk Monitor - verifica storica delle soglie (versione 2).
Fonti: FRED (NASDAQ100, NASDAQSOX, VXNCLS); se FRED non risponde: Yahoo Finance (^NDX, ^SOX, ^VXN).
Nessun dato personale. Nessun dato inventato: se una serie manca il programma lo dice e si ferma."""
import csv, io, json, math, sys, time, urllib.request
from datetime import datetime, timezone
from statistics import mean

START = '2003-01-01'
SERIES = {'NASDAQ100': '^NDX', 'NASDAQSOX': '^SOX', 'VXNCLS': '^VXN'}
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36'}

def http(url, timeout=90, tries=3):
    last = None
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read().decode('utf-8-sig')
        except Exception as e:
            last = e
            print(f'  tentativo {k+1}/{tries} fallito: {type(e).__name__}: {e}', flush=True)
            time.sleep(10 * (k + 1))
    raise last

def from_fred(s):
    txt = http(f'https://fred.stlouisfed.org/graph/fredgraph.csv?id={s}&cosd={START}')
    out = {}
    for row in csv.DictReader(io.StringIO(txt)):
        d = row.get('DATE') or row.get('observation_date')
        try:
            v = float(row.get(s, ''))
        except ValueError:
            continue
        if d and math.isfinite(v) and v > 0:
            out[d] = v
    return out

def from_yahoo(sym):
    p1 = int(datetime(2003, 1, 1, tzinfo=timezone.utc).timestamp())
    p2 = int(time.time())
    u = f'https://query1.finance.yahoo.com/v8/finance/chart/{urllib.request.quote(sym)}?period1={p1}&period2={p2}&interval=1d'
    j = json.loads(http(u, timeout=60))
    r = j['chart']['result'][0]
    close = r['indicators']['quote'][0]['close']
    out = {}
    for t, v in zip(r.get('timestamp', []), close):
        if v and v > 0:
            out[datetime.fromtimestamp(t, timezone.utc).strftime('%Y-%m-%d')] = float(v)
    return out

def load(s):
    for name, fn, arg in (('FRED', from_fred, s), ('Yahoo Finance', from_yahoo, SERIES[s])):
        print(f'Scarico {s} da {name}...', flush=True)
        try:
            v = fn(arg)
            if len(v) >= 2000:
                print(f'  OK {len(v)} giorni, dal {min(v)} al {max(v)}', flush=True)
                return v, name
            print(f'  dati insufficienti ({len(v)} giorni)', flush=True)
        except Exception as e:
            print(f'  {name} non disponibile: {type(e).__name__}: {e}', flush=True)
    raise SystemExit(f'ERRORE: impossibile scaricare {s} da tutte le fonti. Nessun risultato prodotto.')

def signals(dates, a, b, c, p):
    n = len(dates)
    mkt = [None] * n; vol = [None] * n; ma50 = [None] * n
    for i in range(251, n):
        ma200 = mean(a[i-199:i+1]); ma50[i] = mean(a[i-49:i+1]); peak = max(b[i-251:i+1])
        below = a[i] / ma200 - 1; dd = b[i] / peak - 1
        mkt[i] = 2 if (below <= -p['ma_red'] and dd <= -p['sox_red']) else (1 if (below < 0 or dd <= -0.15) else 0)
        vol[i] = 2 if c[i] > p['vxn_red'] else (1 if c[i] >= 25 else 0)
    red = [False] * n
    for i in range(253, n):
        red[i] = all(mkt[j] == 2 and vol[j] == 2 for j in (i-2, i-1, i))
    return red, ma50

def evaluate(dates, a, b, c, p):
    n = len(dates); red, ma50 = signals(dates, a, b, c, p)
    events = [i for i in range(254, n) if red[i] and not red[i-1]]
    def fwd(es, h):
        rr = [a[i+h] / a[i] - 1 for i in es if i + h < n]
        return {'casi': len(rr), 'media_pct': round(100 * mean(rr), 1) if rr else None,
                'ribasso_oltre_10pct': sum(r <= -0.10 for r in rr), 'rialzo': sum(r > 0 for r in rr)}
    # Strategia semplice: vendita alla chiusura del giorno DOPO il rosso confermato;
    # riacquisto alla chiusura del giorno dopo che Nasdaq > media 50 sedute e VXN < 25. Nessun costo o tassa.
    invested = True; equity = 1.0; trades = []; days_out = 0; i0 = 254
    for i in range(i0 + 1, n):
        if invested:
            equity *= a[i] / a[i-1]
        else:
            days_out += 1
        if invested and red[i-1]:
            invested = False; trades.append({'vendita': dates[i], 'prezzo': round(a[i], 1)})
        elif not invested and ma50[i-1] and a[i-1] > ma50[i-1] and c[i-1] < 25:
            invested = True; trades[-1].update({'riacquisto': dates[i], 'prezzo_riacquisto': round(a[i], 1),
                                                'esito_pct': round(100 * (trades[-1]['prezzo'] / a[i] - 1), 1)})
    hold = a[-1] / a[i0]
    good = sum(1 for t in trades if t.get('esito_pct', 0) > 0)
    return {'soglie': p, 'segnali_rossi': len(events), 'date_segnali': [dates[i] for i in events],
            'dopo_20_sedute': fwd(events, 20), 'dopo_60_sedute': fwd(events, 60),
            'strategia_moltiplicatore': round(equity, 2), 'mantenere_moltiplicatore': round(hold, 2),
            'operazioni': trades, 'riacquisti_a_prezzo_inferiore': good,
            'giorni_fuori_mercato_pct': round(100 * days_out / (n - i0 - 1), 1)}

def main():
    raw = {}; src = {}
    for s in SERIES:
        raw[s], src[s] = load(s)
    dates = sorted(set(raw['NASDAQ100']) & set(raw['NASDAQSOX']) & set(raw['VXNCLS']))
    a = [raw['NASDAQ100'][d] for d in dates]; b = [raw['NASDAQSOX'][d] for d in dates]; c = [raw['VXNCLS'][d] for d in dates]
    print(f'\nGiorni comuni: {len(dates)} ({dates[0]} - {dates[-1]}). Fonti: {src}\n')
    grid = [{'ma_red': m, 'sox_red': s, 'vxn_red': v} for m in (0.01, 0.03, 0.05) for s in (0.15, 0.20, 0.25) for v in (30, 35, 40)]
    res = [evaluate(dates, a, b, c, p) for p in grid]
    prop = next(r for r in res if r['soglie'] == {'ma_red': 0.03, 'sox_red': 0.20, 'vxn_red': 35})
    print('================ RIEPILOGO SOGLIE PROPOSTE ================')
    print('Nasdaq 3% sotto media 200 + SOX -20% dal massimo annuo + VXN > 35, per 3 sedute')
    print('Segnali rossi:', prop['segnali_rossi'], prop['date_segnali'])
    print('Nasdaq 20 sedute dopo:', prop['dopo_20_sedute'])
    print('Nasdaq 60 sedute dopo:', prop['dopo_60_sedute'])
    for t in prop['operazioni']:
        print('  operazione:', t)
    print(f"Strategia: x{prop['strategia_moltiplicatore']}  |  Mantenere: x{prop['mantenere_moltiplicatore']}  |  fuori mercato {prop['giorni_fuori_mercato_pct']}% dei giorni")
    print('\n========= SENSIBILITA (27 combinazioni) =========')
    print('media200 SOX  VXN | segnali | strategia | mantenere')
    for r in res:
        p = r['soglie']
        print(f"  -{int(p['ma_red']*100)}%   -{int(p['sox_red']*100)}%  >{p['vxn_red']} | {r['segnali_rossi']:>3}     | x{r['strategia_moltiplicatore']:<6}  | x{r['mantenere_moltiplicatore']}")
    print('\nLIMITI: indice di prezzo senza dividendi; nessun costo, tassa o ritardo di esecuzione oltre 1 seduta;')
    print('risultati passati non garantiscono risultati futuri; indicatore trimestrale investimenti/flussi di cassa non incluso.')
    json.dump({'fonti': src, 'periodo': [dates[0], dates[-1]], 'proposta': prop, 'sensibilita': res},
              open('ai_backtest_results.json', 'w'), ensure_ascii=False, indent=1)

if __name__ == '__main__':
    main()
