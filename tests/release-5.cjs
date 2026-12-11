const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const url = process.env.ATLAS_URL || require('./offline-fixture.cjs').offlineURL();
const cases = [
 { country: 'Russia', city: 'Vladivostok', category: 'nature', place: 'Cape Tobizina', id: '1-0', tip: /trousers/i },
 { country: 'Spain', city: 'Barcelona', category: 'food', place: 'La Boqueria', id: '20-3', tip: /dietary needs/i }
];
(async () => {
 const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
 try {
  for (const [width, height] of [[1366, 768], [1920, 1080], [390, 844]]) {
   const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
   const failures = [];
   page.on('pageerror', e => failures.push(e.message));
   page.on('response', r => { if (r.status() >= 400 && new URL(r.url()).origin === new URL(url).origin) failures.push(r.status() + ' ' + r.url()); });
   page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') failures.push(r.failure()?.errorText + ' ' + r.url()); });
   const checkScreen = async () => {
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.doesNotMatch(await page.locator('#app').innerText(), /[А-Яа-яЁё]{3,}/, 'rendered English copy in both test cases');
   };
   const screenshot = async label => {
    if (process.env.ATLAS_SCREENSHOTS) await page.screenshot({path: '/tmp/atlas50-' + label + '-' + width + '.png'});
   };
   for (const {country, city, category, place, id, tip} of cases) {
    await page.goto(url, {waitUntil:'domcontentloaded'});
    await checkScreen();
    assert.match(await page.locator('footer').innerText(), /ATLAS TRAVEL 5\.\d+/);
    assert.match(await page.locator('h1').innerText(), /the world is closer\s+than you think/i);
    const lead = page.getByRole('region', {name:'Featured destinations'}).locator('img').first();
    assert.ok(await lead.evaluate(async img => { await img.decode(); return img.naturalWidth; }));
    if (country === 'Russia') await screenshot('home');
    await page.locator('#homeQuery').fill(country);
    await page.locator('#homeQuery').press('Enter');
    const filterDrawer=page.locator('#catalogFilterToggle[aria-expanded="false"]');
    if(await filterDrawer.isVisible())await filterDrawer.press('Enter');
    await page.locator('#catalogType').selectOption('countries');
    await page.getByRole('button', {name:'Explore ' + country, exact:true}).press('Enter');
    await checkScreen();
    await page.getByRole('button', {name:new RegExp('^' + city + ' \\d+ places')}).press('Enter');
    assert.deepEqual(await page.locator('[data-guide-category] span').allTextContents(),
     ['All places','Sightseeing','Beaches','Nature','Food','Culture','Photo Spots','Nightlife']);
    await page.locator('#countryCategoryFilter').selectOption(category);
    const visibleIds = () => page.locator('#countryPlacesResults [data-browse-place]').evaluateAll(nodes => nodes.map(n => n.dataset.browsePlace));
    assert.deepEqual(await visibleIds(), [id]);
    await page.locator('#countryViewMap').press('Enter');
    assert.deepEqual(await visibleIds(), [id]);
    await page.locator('[data-site-pin="' + id + '"]').press('Enter');
    await page.waitForURL(new RegExp('#/place/' + id + '$'));
    assert.equal(await page.locator('h1').innerText(), place);
    assert.ok(await page.locator('.place-art img').evaluate(async img => { await img.decode(); return img.naturalWidth; }));
    assert.match(await page.locator('.atlas-field-pack').innerText(), tip);
    assert.equal(await page.locator('.atlas-field-scales .segments').count(), 5);
    assert.equal(await page.locator('.atlas-field-scales .segments > span').count(), 50);
    assert.match(await page.locator('.atlas-field-scales').innerText(), /Not available/);
    await checkScreen();
    await page.locator('h1').scrollIntoViewIfNeeded();
    await screenshot(id);
    await page.locator('#placePlanAction').press('Enter');
    assert.equal(await page.locator('#hub').inputValue(), city);
    assert.equal(await page.locator('#focus').inputValue(), category);
    await page.getByRole('button', {name:'7 days', exact:true}).click();
    await page.locator('#planMonth').selectOption('8');
    await page.locator('#limit').fill('1');
    assert.match(await page.locator('#readyRouteStatus').innerText(), /No airfare/);
    const lowest = page.locator('.ready-route').first();
    assert.equal(await lowest.getAttribute('data-fit'), 'no');
    assert.match(await lowest.locator('.ready-route-total').innerText(), /₽/);
    await lowest.getByRole('button', {name:/this itinerary/}).press('Enter');
    assert.equal(await page.locator('.plan-timeline li.route-day').count(), 7);
    await page.getByRole('button', {name:'Save itinerary', exact:true}).click();
    await page.reload({waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('#hub').inputValue(), city);
    assert.equal(await page.locator('#planMonth').inputValue(), '8');
    await checkScreen();
    await page.locator('#plannerPrep').press('Enter');
    assert.equal(await page.locator('#packTitle').innerText(), 'Whole itinerary');
    const scheduled=page.locator('[data-prep-route]:not([data-prep-route=""])').filter({hasText:place});
    await scheduled.press('Enter');
    assert.equal(await page.locator('#packTitle').innerText(), place);
    assert.equal(await page.locator('#month').inputValue(), '8');
    await checkScreen();
   }
   assert.deepEqual(failures, []);
   console.log(width + '×' + height + ': release path verified for Vladivostok and Barcelona');
   await page.close();
  }
 } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
