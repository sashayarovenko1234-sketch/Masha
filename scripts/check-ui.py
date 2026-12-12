"""Desktop regression checks. Start scripts/server.py before running."""
import argparse
import json
import os
import re
import shutil
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--url',default='http://127.0.0.1:3000')
parser.add_argument('--screens',action='store_true')
args=parser.parse_args()
out=root/'qa'
out.mkdir(exist_ok=True)
data=json.loads((root/'public/data/destinations-en.json').read_text())
errors=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),args=['--no-sandbox'])
    ctx=browser.new_context(viewport={'width':1440,'height':900},locale='en-GB',reduced_motion='reduce')
    page=ctx.new_page()
    page.set_default_timeout(6000)
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status>=400 and r.url.startswith(args.url) else None)
    def visit(path):
        page.goto(args.url+'/#'+path)
        page.wait_for_function("document.querySelector('main') && document.fonts.status==='loaded'")
    def assert_english_ui():
        # Credit lines and author names may retain their original spelling.
        labels = page.locator("main :is(h1,h2,h3,h4,label,button,summary,th,option),header a,footer a")
        russian = [s for s in labels.all_text_contents() if re.search(r"[А-Яа-яЁё]", s)]
        assert not russian, (page.url, russian[:6])

    def capture(name):
        if args.screens: page.screenshot(path=str(out/(name+'.jpg')),type='jpeg',quality=78,animations='disabled')
    visit('home')
    expect(page.locator('.curated .card')).to_have_count(3)
    assert_english_ui()
    page.get_by_role('button',name='Next panorama').click()
    assert 'Italy' in page.locator('.location').inner_text()
    page.get_by_role('button',name='Previous panorama').click()
    for w,h in [(1366,768),(1440,900),(1920,1080),(2560,1440),(3840,2160)]:
        page.set_viewport_size({'width':w,'height':h})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),(w,h)
        capture('home-'+str(w))
    page.set_viewport_size({'width':1440,'height':900})
    page.get_by_role('button',name='Search',exact=True).click()
    page.locator('.grid .card').first.wait_for()
    assert page.locator('.grid .card').count()==len(data)
    capture('catalog')
    page.get_by_label('Search destinations').fill('Lake Kawaguchi')
    assert page.locator('.grid .card').count()==1
    page.get_by_label('Favourite: Lake Kawaguchi').click()
    page.get_by_role('link',name='Open Lake Kawaguchi').click()
    page.get_by_role('button',name='Add to comparison').click()
    page.get_by_role('button',name='Add country to wishlist').click()
    page.get_by_role('button',name='Enlarge photo 1').click()
    assert page.locator('dialog[open]').is_visible()
    page.keyboard.press('Escape')
    page.get_by_role('link',name='Build a local budget').click()
    for label,v in [('Accommodation','28000'),('Food','14000')]:
        page.get_by_role('spinbutton',name=label,exact=True).fill(v)
    def amount():return ''.join(c for c in page.locator('.budget-box h2').inner_text() if c.isdigit())
    assert amount()=='42000'
    assert_english_ui()
    page.get_by_role('button',name='Premium',exact=True).click()
    assert amount()=='0'
    page.get_by_role('button',name='Standard',exact=True).click()
    assert amount()=='42000'
    page.get_by_role('spinbutton',name='Food',exact=True).fill('21000')
    assert amount()=='49000'
    capture('budget')
    visit('compare')
    selector=page.get_by_label('Add to comparison')
    for pid in ['italy','norway','rome','tokyo','kyoto']:selector.select_option(pid)
    assert selector.is_disabled()
    assert page.locator('thead th').count()==7
    capture('comparison')
    visit('map/japan')
    page.locator('.earth').wait_for()
    page.get_by_role('button',name='Flat map').click()
    page.get_by_role('button',name='Globe',exact=True).click()
    page.get_by_label('Country',exact=True).select_option('Italy')
    assert page.locator('.map-list button').count()>0
    page.locator('.map-list button').first.click()
    capture('globe')
    visit('plan/japan')
    page.get_by_label('Arrival date').fill('2027-04-12')
    page.get_by_label('Day itinerary 1',exact=True).fill('Oishi Park')
    page.get_by_role('button',name='Save itinerary').click()
    visit('saved')
    assert page.get_by_role('link',name='Lake Kawaguchi →',exact=True).is_visible()
    page.reload()
    page.locator('.card').first.wait_for()
    assert page.locator('.card').count()==1
    ctx.grant_permissions(['clipboard-read','clipboard-write'])
    visit('compare')
    page.get_by_role('button',name='Share comparison and budgets').click()
    shared=page.evaluate('navigator.clipboard.readText()')
    guest=browser.new_context()
    receiver=guest.new_page()
    receiver.goto(shared)
    receiver.get_by_text('Showing the budgets',exact=False).wait_for()
    assert receiver.locator('tbody').get_by_text('28,000 ₽',exact=True).first.is_visible()
    assert not receiver.evaluate("Object.keys(localStorage).some(k=>k.startsWith('atlas:budget/'))")
    guest.close()
    visit('place/japan')
    capture('guide')
    for p in data:
        visit('place/'+p['id'])
        page.get_by_role('heading',name=p['name'],level=1,exact=True).wait_for()
        assert page.locator('.guide-hero').evaluate("(n)=>getComputedStyle(n).backgroundImage.includes('url(')")
        assert page.locator('.month-tabs button').count()==12
        assert_english_ui()
    visit('countries')
    page.get_by_role('heading', name='Countries', exact=True).wait_for()
    search_country = page.get_by_label('Find a country or city')
    search_country.fill('Vladivostok')
    expect(page.locator('.country-directory a')).to_have_count(1)
    page.locator('.country-directory a').click()
    page.get_by_role('heading', name='Russia', exact=True).wait_for()
    page.get_by_label('Travel month').select_option(value='6')
    page.get_by_label('Trip length, days').fill('6')
    page.get_by_role('heading', name='6-day itinerary', exact=True).wait_for()
    assert_english_ui()
    page.evaluate('window.scrollTo(0,0)')
    capture('country-russia')
    visit('city/vladivostok')
    expect(page.locator('.ce-place-list button')).to_have_count(14)
    for category in ['Sightseeing','Beaches','Nature','Food','Culture','Photo spots','Nightlife']:
        page.locator('.ce-filters').get_by_role('button', name=category, exact=True).click()
        expect(page.locator('.ce-place-list button')).to_have_count(2)
        page.locator('.ce-place-list button').last.click()
        expect(page.locator('.ce-details h3')).to_have_text(page.locator('.ce-place-list button').last.locator('span').nth(1).evaluate('(el)=>el.firstChild.textContent'))
    page.get_by_role('button',name='All places').click()
    page.locator('.ce-place-list button').first.click()
    capture('vladivostok')
    page.get_by_role('button',name='Map',exact=True).click()
    expect(page.locator('.ce-marker')).to_have_count(14)
    for marker in page.locator('.ce-marker').all():
        marker.click()
        expect(page.locator('.ce-details h3')).to_have_text(marker.get_attribute('aria-label').removeprefix('Show '))
    page.get_by_role('button',name='Show Glass Bay').click()
    expect(page.locator('.ce-details h3')).to_have_text('Glass Bay')
    page.locator('.ce-section-title').evaluate('(el)=>el.scrollIntoView()')
    capture('vladivostok-map')
    page.get_by_label('Itinerary day').select_option('1')
    page.get_by_role('button',name='Add to plan').click()
    page.get_by_role('link',name='View itinerary').click()
    expect(page.get_by_label('Day itinerary 2',exact=True)).to_have_value('Glass Bay')
    page.reload()
    expect(page.get_by_label('Day itinerary 2',exact=True)).to_have_value('Glass Bay')
    capture('planner')
    page.goto(args.url+'/credits.html')
    assert page.get_by_role('heading',level=1).count()==1
    cinema=browser.new_context(reduced_motion='no-preference')
    film=cinema.new_page()
    film.goto(args.url)
    film.get_by_role('button',name='Next panorama').click()
    film.wait_for_function("document.querySelector('.live video')?.currentTime > 0", timeout=10000)
    film.get_by_role('button',name='Pause slideshow').click()
    assert film.locator('video').count()==0
    cinema.close()
    assert not errors,errors[:20]
    browser.close()
print(f'Passed {len(data)} destination guides, five desktop sizes, country routes and core travel flows.')

