"""Проверка поведения адаптера без обращения к партнёрскому сервису."""
import json
from datetime import date,timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.error import URLError
import airfares

with TemporaryDirectory() as directory:
    db=Path(directory)/'offers.sqlite'
    params={'origin':['Казань'],'id':['japan'],'date':[str(date.today()+timedelta(days=30))],'nights':['7']}
    with patch.dict('os.environ',{'TRAVELPAYOUTS_TOKEN':''}):
        assert airfares.lookup(db,params)['status']=='unconfigured'
    with patch.dict('os.environ',{'TRAVELPAYOUTS_TOKEN':'test'}):
        with patch.object(airfares,'fetch_leg',return_value=[]) as api:
            assert airfares.lookup(db,params)['status']=='cached'
            assert api.call_count==2
            assert airfares.lookup(db,params)['offers']==[]
            assert api.call_count==2
        with airfares.sqlite3.connect(db) as conn:conn.execute("UPDATE fare_cache SET fetched='2000-01-01T00:00:00+00:00'")
        with patch.object(airfares,'fetch_leg',side_effect=URLError('offline')):
            assert airfares.lookup(db,params)['status']=='stale'
        assert airfares.lookup(db,{**params,'date':['invalid']})['status']=='parameters'
print('Проверены отключённый поставщик, даты, повторное чтение кэша и недоступность API.')
