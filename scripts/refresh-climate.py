"""Обновить месячную климатологию NASA POWER. Успешные записи сохраняются атомарно."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
import json
import subprocess

root = Path(__file__).resolve().parents[1] / 'public/data'
target = root / 'climate.json'
places = json.loads((root / 'destinations.json').read_text())
cache = json.loads(target.read_text()) if target.exists() else {}
def get(place):
    query = urlencode(dict(parameters='T2M',community='RE',longitude=place['lon'],latitude=place['lat'],format='JSON'))
    url = 'https://power.larc.nasa.gov/api/temporal/climatology/point?' + query
    try:
        raw = subprocess.check_output(['curl','-fsSL','--retry','1','--max-time','15',url], stderr=subprocess.DEVNULL)
        data = json.loads(raw)
        temps = [data['properties']['parameter']['T2M'][k] for k in 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split()]
        if any(t < -95 or t > 65 for t in temps):
            return None
        return place['id'], dict(months=temps,period=data['header']['range'],source=url,date=datetime.now(timezone.utc).date().isoformat())
    except (ValueError, KeyError, subprocess.SubprocessError):
        return None
with ThreadPoolExecutor(4) as pool:
    for item in pool.map(get, places):
        if item: cache[item[0]] = item[1]
tmp = target.with_suffix('.tmp')
tmp.write_text(json.dumps(cache, ensure_ascii=False))
tmp.replace(target)
print(f'{len(cache)} климатических профилей')
