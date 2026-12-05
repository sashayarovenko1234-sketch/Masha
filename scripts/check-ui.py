"""Проверка собранного сайта в Chromium. Сначала запустите scripts/server.py."""
import argparse
import json
import os
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--url',default='http://127.0.0.1:3000')
parser.add_argument('--screens',action='store_true')
args=parser.parse_args()
out=root/'qa'
out.mkdir(exist_ok=True)
data=json.loads((root/'public/data/destinations.json').read_text())
errors=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),args=['--no-sandbox'])
    ctx=browser.new_context(viewport={'width':1440,'height':900},locale='ru-RU',reduced_motion='reduce')
    page=ctx.new_page()
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status>=400 and r.url.startswith(args.url) else None)
    def visit(path):
        page.goto(args.url+'/#'+path)
        page.wait_for_function("document.querySelector('main') && document.fonts.status==='loaded'")
    def capture(name):
        if args.screens: page.screenshot(path=str(out/(name+'.jpg')),type='jpeg',quality=78,animations='disabled')
    visit('home')
    assert page.locator('.curated .card').count()==3
    page.get_by_role('button',name='Следующая панорама').click()
    assert 'Италия' in page.locator('.location').inner_text()
    page.get_by_role('button',name='Предыдущая панорама').click()
    for w,h in [(1366,768),(1440,900),(1920,1080),(2560,1440),(3840,2160),(390,844)]:
        page.set_viewport_size({'width':w,'height':h})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),(w,h)
        capture('home-'+str(w))
    page.set_viewport_size({'width':1440,'height':900})
    page.get_by_role('button',name='Найти',exact=True).click()
    page.locator('.grid .card').first.wait_for()
    assert page.locator('.grid .card').count()==len(data)
    page.get_by_label('Поиск по каталогу').fill('Кавагутико')
    assert page.locator('.grid .card').count()==1
    page.get_by_label('Избранное: Кавагутико').click()
    page.get_by_role('link',name='Открыть Кавагутико').click()
    page.get_by_role('button',name='Добавить к сравнению').click()
    page.get_by_role('button',name='Хочу посетить страну').click()
    page.get_by_role('button',name='Увеличить фотографию 1').click()
    assert page.locator('dialog[open]').is_visible()
    page.keyboard.press('Escape')
    page.get_by_role('link',name='Рассчитать бюджет').click()
    for label,v in [('Проживание','28000'),('Питание','14000')]:
        page.get_by_role('spinbutton',name=label,exact=True).fill(v)
    def amount():return ''.join(c for c in page.locator('.budget-box h2').inner_text() if c.isdigit())
    assert amount()=='42000'
    page.get_by_role('button',name='Премиум',exact=True).click()
    assert amount()=='0'
    page.get_by_role('button',name='Стандарт',exact=True).click()
    assert amount()=='42000'
    page.get_by_role('spinbutton',name='Питание',exact=True).fill('21000')
    assert amount()=='49000'
    capture('budget')
    visit('compare')
    selector=page.get_by_label('Добавить к сравнению')
    for pid in ['italy','norway','rome','tokyo','kyoto']:selector.select_option(pid)
    assert selector.is_disabled()
    assert page.locator('thead th').count()==7
    capture('comparison')
    visit('map/japan')
    page.locator('.earth').wait_for()
    page.get_by_role('button',name='Плоская карта').click()
    page.get_by_role('button',name='Глобус',exact=True).click()
    page.get_by_label('Страна',exact=True).select_option('Италия')
    assert page.locator('.map-list button').count()>0
    page.locator('.map-list button').first.click()
    capture('globe')
    visit('plan/japan')
    page.get_by_label('День приезда').fill('2027-04-12')
    page.get_by_label('Маршрут дня 1',exact=True).fill('Оиси-парк')
    page.get_by_role('button',name='Сохранить маршрут').click()
    visit('saved')
    assert page.get_by_role('link',name='Кавагутико →',exact=True).is_visible()
    page.reload()
    page.locator('.card').first.wait_for()
    assert page.locator('.card').count()==1
    ctx.grant_permissions(['clipboard-read','clipboard-write'])
    visit('compare')
    page.get_by_role('button',name='Поделиться сравнением и расчётами').click()
    shared=page.evaluate('navigator.clipboard.readText()')
    guest=browser.new_context()
    receiver=guest.new_page()
    receiver.goto(shared)
    receiver.get_by_text('Показаны расчёты',exact=False).wait_for()
    assert receiver.locator('tbody').get_by_text('28 000 ₽',exact=True).first.is_visible()
    assert not receiver.evaluate("Object.keys(localStorage).some(k=>k.startsWith('atlas:budget/'))")
    guest.close()
    visit('place/japan')
    capture('guide')
    for p in data:
        visit('place/'+p['id'])
        page.get_by_role('heading',name=p['name'],level=1,exact=True).wait_for()
        assert page.locator('.guide-hero').evaluate("(n)=>getComputedStyle(n).backgroundImage.includes('url(')")
        assert page.locator('.month-tabs button').count()==12
    page.goto(args.url+'/credits.html')
    assert page.get_by_role('heading',level=1).count()==1
    cinema=browser.new_context(reduced_motion='no-preference')
    film=cinema.new_page()
    film.goto(args.url)
    film.get_by_role('button',name='Следующая панорама').click()
    film.wait_for_function("document.querySelector('.live video')?.currentTime > 0", timeout=10000)
    film.get_by_role('button',name='Остановить показ').click()
    assert film.locator('video').count()==0
    cinema.close()
    assert not errors,errors[:20]
    browser.close()
print(f'Проверены {len(data)} путеводителей, шесть размеров окна и основные пользовательские сценарии.')

