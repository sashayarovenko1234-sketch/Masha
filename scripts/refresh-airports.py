"""Подготовить справочник для поиска рейсов. Цены и расписания в него не входят."""
import csv
import io
import json
import math
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
FIELDS = ROOT / 'src/data/airports.json'
def fetch(url):
    return subprocess.check_output(['curl','-fsSL','--max-time','60',url]).decode('utf-8-sig')

def km(lat, lon, airport):
    phi, other = map(math.radians, [lat, float(airport['latitude_deg'])])
    delta = math.radians(float(airport['longitude_deg']) - lon)
    a = math.sin((other-phi)/2)**2 + math.cos(phi)*math.cos(other)*math.sin(delta/2)**2
    return 12742 * math.asin(math.sqrt(min(1,a)))

def build():
    cities = json.loads(fetch('https://api.travelpayouts.com/data/ru/cities.json'))
    origins = {c['name']:{'iata':c['code'],'lon':c['coordinates']['lon'],'lat':c['coordinates']['lat']}
               for c in cities if c['country_code']=='RU' and c['has_flightable_airport'] and c.get('name')}
    english_cities = json.loads(fetch('https://api.travelpayouts.com/data/en/cities.json'))
    english_by_code = {c['code']: c['name'] for c in english_cities if c['country_code']=='RU' and c.get('name')}
    names = {name: english_by_code[city['iata']] for name, city in origins.items()}
    airports = [a for a in csv.DictReader(io.StringIO(fetch('https://davidmegginson.github.io/ourairports-data/airports.csv')))
                if a['scheduled_service']=='yes' and len(a['iata_code'])==3 and a['type'] in ('medium_airport','large_airport')]
    destinations={}
    for place in json.loads((ROOT/'public/data/destinations.json').read_text()):
        options=[a for a in airports if a['iso_country']==place['iso']]
        if not options:continue
        nearest=min(options,key=lambda a:km(place['lat'],place['lon'],a))
        destinations[place['id']]={'iata':nearest['iata_code'],'name':nearest['name'],
                                    'km':round(km(place['lat'],place['lon'],nearest))}
    tmp=FIELDS.with_suffix('.tmp')
    tmp.write_text(json.dumps({'origins':origins,'destinations':destinations},ensure_ascii=False,indent=2))
    names_file = FIELDS.with_name('origin-names-en.json')
    names_tmp = names_file.with_suffix('.tmp')
    names_tmp.write_text(json.dumps(names, ensure_ascii=False, indent=2)+'\n')
    tmp.replace(FIELDS)
    names_tmp.replace(names_file)
    print(f'{len(origins)} городов отправления, {len(destinations)} точек прибытия')
if __name__=='__main__':build()
