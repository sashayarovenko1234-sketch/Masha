const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url = process.env.ATLAS_URL || pathToFileURL(path.resolve(__dirname, '../public/offline.html')).href;
const cases = [
 {city:'Tokyo',category:'photo-spots',id:'0-1',pins:['0-0','0-1'],imageCredit:/Kakidai/,guide:/GO TOKYO/},
 {city:'Kyoto',category:'nature',id:'0-6',pins:['0-5','0-6','0-7'],imageCredit:/Basile Morin/,guide:/Kyoto Travel/}
];
(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 try {
  for (const [width,height] of [[1366,768],[1920,1080],[390,844]]) {
   const page = await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors = [];
   page.on('pageerror', e => errors.push(e.message));
   for (const {city,category,id,pins,imageCredit,guide} of cases) {
    await page.goto(url + '#/country/0',{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:new RegExp('^'+city+' \\d+ places')}).press('Enter');
    await page.locator('#countryViewMap').press('Enter');
    const markers = page.locator('[data-site-pin]');
    assert.deepEqual(await markers.evaluateAll(items => items.map(e=>e.dataset.sitePin)),pins);
    await page.locator('#countryCategoryFilter').selectOption(category);
    assert.deepEqual(await markers.evaluateAll(items => items.map(e=>e.dataset.sitePin)),[id]);
    await markers.first().press('Enter');
    await page.waitForURL(new RegExp('#/place/'+id+'$'));
    let img = page.locator('.place-art img');
    assert.equal(await img.getAttribute('data-photo-id'),id);
    const cover=await img.evaluate(async e=>{await e.decode();return {size:Math.max(e.naturalWidth,e.naturalHeight),compact:e.currentSrc.includes('/covers/')}});
    assert.ok(cover.compact?cover.size===960:cover.size>=1000);
    if(cover.compact)assert.equal(id,'0-1');
    assert.match(await page.locator('.guide-photo-rail').innerText(),imageCredit);
    assert.match(await page.locator('.atlas-field-pack').innerText(),guide);
    assert.match(await page.locator('.atlas-field-map .fine').innerText(),/georeferenced field photograph/);
    if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas-japan-'+id+'-'+width+'.png'});
    await page.getByRole('button',{name:'Open packing checklist'}).press('Enter');
    assert.equal(await page.locator('#prepPlace').inputValue(),id);
    await page.goBack();
    await page.goBack();
    assert.equal(await page.locator('#countryCategoryFilter').inputValue(),category);
    assert.equal(await markers.first().evaluate(e=>e===document.activeElement),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   }
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': Japan photographs, pin scopes, credits, field guides and checklist');
   await page.close();
  }
 } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
