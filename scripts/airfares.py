"""Опциональный адаптер кэширующего Aviasales Data API v3."""
import json
import math
import os
import sqlite3
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
from urllib.error import URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]
ENDPOINT = 'https://api.travelpayouts.com/aviasales/v3/prices_for_dates'

@lru_cache(maxsize=1)
def airports():
    return json.loads((ROOT/'src/data/airports.json').read_text())

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def fetch_leg(origin, destination, departure, return_day, token):
    params = dict(origin=origin,destination=destination,departure_at=departure,currency='rub',
                  market='ru',sorting='price',limit='5',one_way='false' if return_day else 'true')
    if return_day:
        params['return_at']=return_day
    req = Request(ENDPOINT+'?'+urlencode(params),headers={'X-Access-Token':token,'Accept':'application/json'})
    with build_opener(NoRedirect()).open(req, timeout=7) as reply:
        payload=json.load(reply)
    if not payload.get('success') or str(payload.get('currency','rub')).lower()!='rub':
        raise ValueError('Ответ поставщика недоступен')
    result=[]
    for row in payload.get('data',[]):
        if departure!=(row.get('departure_at') or '')[:10] or (return_day or '')!=(row.get('return_at') or '')[:10]:
            continue
        if origin not in (row.get('origin'),row.get('origin_airport')) or destination not in (row.get('destination'),row.get('destination_airport')):
            continue
        link=urlsplit(row.get('link',''))
        price=row.get('price')
        if link.netloc or link.scheme or not link.path.startswith('/search/') or type(price) not in (int,float) or not math.isfinite(price) or price<=0:
            continue
        result.append(dict(price=price,url='https://www.aviasales.com'+row['link'],airline=row.get('airline'),
          departure=row['departure_at'],arrival_airport=row.get('destination_airport') or destination,
          origin_airport=row.get('origin_airport') or origin,return_at=row.get('return_at'),
          stops=row.get('transfers'),return_stops=row.get('return_transfers'),
          minutes=row.get('duration_to') or (row.get('duration') if not return_day else None),
          return_minutes=row.get('duration_back')))
    return sorted(result,key=lambda r:r['price'])[:3]

def lookup(db, params):
    origin_name=params.get('origin',[''])[0].strip().casefold()
    orig=next((v for k,v in airports()['origins'].items() if k.casefold()==origin_name),None)
    dest=airports()['destinations'].get(params.get('id',[''])[0])
    try:
        start=date.fromisoformat(params.get('date',[''])[0])
        nights=int(params.get('nights',['0'])[0])
        if not (1<=nights<=365 and start>=date.today()):raise ValueError()
        end=start+timedelta(days=nights)
    except (ValueError,OverflowError):
        return {'status':'parameters','offers':[]}
    if not orig or not dest or orig['iata']==dest['iata']:
        return {'status':'parameters','offers':[]}
    key='|'.join([orig['iata'],dest['iata'],str(start),str(end)])
    now=datetime.now(timezone.utc)
    token=os.environ.get('TRAVELPAYOUTS_TOKEN')
    with sqlite3.connect(db) as conn:
        conn.execute('CREATE TABLE IF NOT EXISTS fare_cache (route TEXT PRIMARY KEY, fetched TEXT NOT NULL, content TEXT NOT NULL)')
        old=conn.execute('SELECT fetched,content FROM fare_cache WHERE route=?',(key,)).fetchone()
        if old and (not token or now-datetime.fromisoformat(old[0])<timedelta(minutes=30)):
            return {'status':'cached','checked_at':old[0],'offers':json.loads(old[1])}
        if not token:return {'status':'unconfigured','offers':[]}
        try:
            rows=fetch_leg(orig['iata'],dest['iata'],str(start),str(end),token)
            rows.extend(fetch_leg(orig['iata'],dest['iata'],str(start),None,token))
        except (URLError,TimeoutError,OSError,ValueError,TypeError):
            if old:return {'status':'stale','checked_at':old[0],'offers':json.loads(old[1])}
            return {'status':'unavailable','offers':[]}
        stamp=now.isoformat()
        conn.execute('INSERT INTO fare_cache VALUES(?,?,?) ON CONFLICT(route) DO UPDATE SET fetched=excluded.fetched, content=excluded.content WHERE excluded.fetched>=fare_cache.fetched',(key,stamp,json.dumps(rows)))
    return {'status':'cached','checked_at':stamp,'offers':rows}
