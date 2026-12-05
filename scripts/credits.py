"""Собирает автономную страницу атрибуции из каталога фотографий."""
from pathlib import Path
from html import escape
import json
root = Path(__file__).resolve().parents[1] / 'public'
places = json.loads((root / 'data/destinations.json').read_text())
def link(url, label):
    return '<a href="'+escape(url,quote=True)+'">'+escape(label)+'</a>'
def license_link(name):
    for text,part in [('CC BY-SA ','by-sa'),('CC BY ','by')]:
        if name.startswith(text):
            return link('https://creativecommons.org/licenses/'+part+'/'+name[len(text):].strip()+'/', name)
    if name=='CC0':return link('https://creativecommons.org/publicdomain/zero/1.0/',name)
    return escape(name)
rows=[]
for p in places:
    for n,im in enumerate([p]+p.get('gallery',[]),1):
        rows.append('<tr><td>'+escape(p['name'])+' · '+str(n)+'</td><td>'+link(im['photoSource'],im['credit'])+'</td><td>'+license_link(im['license'])+'</td></tr>')
page='''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Фотографии и источники — ATLAS TRAVEL</title><style>body{max-width:980px;margin:5vh auto;padding:0 20px;font:16px/1.6 system-ui;color:#192e25;background:#f7f5ef}h1{font:normal clamp(38px,6vw,72px)/1.1 Georgia,serif}a{color:#86442f}td,th{padding:10px 6px;text-align:left;border-bottom:1px solid #ccc;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse}</style><main><a href="/#home">← ATLAS TRAVEL</a><h1>Фотографии и источники</h1><p>Фотографии уменьшены, перекодированы в WebP и кадрированы в интерфейсе. Производные CC BY-SA распространяются под той же лицензией, что оригинал.</p><p>Главная панорама Японии — <a href="https://commons.wikimedia.org/wiki/File:Chuurei-tou_Fujiyoshida_17025277650_c59733d6ba_o.jpg">reggiepen, пагода Тюрэйто</a>, <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>. Видеопанорама Комо — <a href="https://commons.wikimedia.org/wiki/File:Como_MVI_1266.webm">Deror avi, Como MVI 1266</a>, <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>. Фрагмент уменьшен и опубликован без звука на тех же условиях. Карта и рельеф — <a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth, общественное достояние</a>.</p><p>Города отправления — <a href="https://api.travelpayouts.com/data/ru/cities.json">справочник Travelpayouts</a>. Координаты аэропортов — <a href="https://ourairports.com/data/">OurAirports, общественное достояние</a>. Климат — <a href="https://power.larc.nasa.gov/">NASA POWER</a>. Валюты — <a href="https://www.cbr.ru/currency_base/daily/">Банк России</a>. Сводка въезда для российского паспорта — <a href="https://en.wikipedia.org/wiki/Visa_requirements_for_Russian_citizens">справочник Wikipedia</a>, просмотрен 4 декабря 2026 года. Перед бронированием уточните правила у консульства страны назначения.</p><p>У каждого путеводителя указана ссылка на статью Wikipedia или Wikivoyage. Описания прогулок составлены для ATLAS TRAVEL. Шрифты Inter и PT Serif распространяются на условиях <a href="/fonts/Inter-LICENSE.txt">OFL</a> и <a href="/fonts/PTSerif-LICENSE.txt">лицензии PT Serif</a>.</p><table><thead><tr><th>Направление</th><th>Автор и оригинал</th><th>Лицензия</th></tr></thead><tbody>'''
(root/'credits.html').write_text(page+''.join(rows)+'</tbody></table></main></html>')

