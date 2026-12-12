"""Локальный сервер ATLAS TRAVEL и хранилище проверенных транспортных предложений."""
import argparse
from airfares import lookup
import json
import math
import sqlite3
from datetime import date, datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / 'atlas.sqlite'
FILTERS = ('id','origin','date','nights','guests','tier')
REQUIRED = (*FILTERS,'provider','price','carrier','direction','duration','stops','baggage','service_class','checked_at','url')

def database():
    connection = sqlite3.connect(DB)
    connection.execute('CREATE TABLE IF NOT EXISTS offers (url TEXT, checked_at TEXT, content TEXT NOT NULL, PRIMARY KEY(url, checked_at, content))')
    return connection

def import_offers(path):
    places = {p['id'] for p in json.loads((ROOT/'public/data/destinations.json').read_text())}
    rows = json.loads(path.read_text())
    if not isinstance(rows,list): raise ValueError('Ожидается массив предложений')
    with database() as conn:
        for record in rows:
            if not isinstance(record,dict) or not all(k in record for k in REQUIRED):
                raise ValueError('Неполная запись')
            if not all(isinstance(record[k], str) and record[k].strip() for k in ('provider','origin','carrier','direction','duration','baggage','service_class','checked_at','url')):
                raise ValueError('Укажите параметры фактического предложения')
            link = urlsplit(record['url'])
            if link.scheme != 'https' or not link.hostname or record['id'] not in places:
                raise ValueError('Некорректный источник или направление')
            if not isinstance(record['price'],(float,int)) or not math.isfinite(record['price']) or record['price']<=0:
                raise ValueError('Цена должна быть положительным числом в рублях')
            if any(type(record[k])!=int or record[k]<minimum for k,minimum in [('nights',1),('guests',1),('stops',0)]):
                raise ValueError('Некорректные числовые параметры')
            if 'duration_minutes' in record and (type(record['duration_minutes'])!=int or record['duration_minutes']<=0): raise ValueError('Некорректная длительность в минутах')
            if datetime.fromisoformat(record['checked_at']).tzinfo is None: raise ValueError('Время проверки должно содержать часовой пояс')
            date.fromisoformat(record['date'])
            conn.execute('INSERT OR IGNORE INTO offers VALUES(?,?,?)',(record['url'],record['checked_at'],json.dumps(record,ensure_ascii=False,sort_keys=True)))
    return len(rows)

class Server(SimpleHTTPRequestHandler):
    def do_GET(self):
        parts=urlsplit(self.path)
        if parts.path=='/api/airfares':
            self.json_response(lookup(DB,parse_qs(parts.query)))
            return
        if parts.path not in ('/api/offers','/api/routes'): return super().do_GET()
        params=parse_qs(parts.query)
        with database() as conn:
            rows=[json.loads(s) for s, in conn.execute('SELECT content FROM offers')]
        fields=FILTERS if parts.path=='/api/offers' else FILTERS[1:]
        selected=[r for r in rows if all(str(r[k])==params.get(k,[''])[0] for k in fields)]
        selected.sort(key=lambda r:datetime.fromisoformat(r['checked_at']),reverse=True)
        latest={}
        for row in selected: latest.setdefault((row['id'],row['url'],row['carrier'],row['direction'],row['service_class'],row['baggage']),row)
        self.json_response(list(latest.values()))

    def json_response(self, value):
        body=json.dumps(value,ensure_ascii=False).encode()
        self.send_response(200)
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--open', action='store_true', help='Open the site in the default browser')
    parser.add_argument('--port',type=int,default=3000)
    parser.add_argument('--import-offers',type=Path)
    args=parser.parse_args()
    if args.import_offers:
        print(f'Обработано предложений: {import_offers(args.import_offers)}')
    else:
        if not (ROOT/'dist/index.html').exists(): parser.error('Сначала выполните npm run build')
        with database(): pass
        server=ThreadingHTTPServer(('127.0.0.1',args.port),partial(Server,directory=str(ROOT/'dist')))
        print(f'ATLAS TRAVEL: http://127.0.0.1:{args.port}',flush=True)
        if args.open:
            import webbrowser
            webbrowser.open(f'http://127.0.0.1:{args.port}')
        server.serve_forever()

