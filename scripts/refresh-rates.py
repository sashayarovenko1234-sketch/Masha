"""Обновить опубликованные ЦБ РФ курсы. Дата берётся из ответа источника."""
from pathlib import Path
from xml.etree import ElementTree
import json
import subprocess
url='https://www.cbr.ru/scripts/XML_daily.asp'
data=ElementTree.fromstring(subprocess.check_output(['curl','-fsSL','--max-time','20',url]))
rates={v.findtext('CharCode'):float(v.findtext('Value').replace(',','.'))/int(v.findtext('Nominal')) for v in data.findall('Valute')}
rates['RUB']=1
dest=Path(__file__).resolve().parents[1]/'public/data/rates.json'
tmp=dest.with_suffix('.tmp')
tmp.write_text(json.dumps(dict(date=data.attrib['Date'],source=url,rates=rates)))
tmp.replace(dest)

