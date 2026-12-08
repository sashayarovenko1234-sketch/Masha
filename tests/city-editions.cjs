const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url = process.env.ATLAS_URL || pathToFileURL(path.resolve(__dirname, '../public/offline.html')).href;
(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 try {
  for (const [width,height] of [[1366,768],[1920,1080],[390,844]]) {
   const page = await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors = [];
   page.on('pageerror', e => errors.push(e.message));
   await page.goto(url+'#/country/0',{waitUntil:'domcontentloaded'});
   const photo = id=>page.locator('[data-city-photo="'+id+'"]');
   const city = name => page.getByRole('button',{name:new RegExp('^'+name+' \\d+ places')}).press('Enter');
   const cover = page.locator('.atlas-city-edition');
   const images = () => cover.locator('img').evaluateAll(async xs=>Promise.all(xs.map(async i=>{await i.decode();return i.naturalWidth})));
   await city('Tokyo');
   assert.equal(await cover.locator('h2').innerText(),'Tokyo');
   assert.match(await cover.locator('.atlas-city-proof').innerText(),/5 matching places\s+2 verified pins/);
   assert.ok((await images()).every(Boolean));
   assert.ok(await photo('0-1').isVisible());
   if(process.env.ATLAS_SCREENSHOTS)await cover.screenshot({path:'/tmp/atlas-edition-tokyo-'+width+'.png'});
   await photo('0-1').press('Enter');
   await page.waitForURL(/#\/place\/0-1$/);
   await page.goBack();
   assert.equal(await photo('0-1').evaluate(e=>e===document.activeElement),true);
   await page.locator('#countryHubFilter').selectOption('Kyoto');
   await page.locator('#countryCategoryFilter').selectOption('nature');
   assert.equal(await page.locator('.atlas-city-contact-sheet').count(),0);
   assert.equal(await cover.locator('img').getAttribute('data-photo-id'),'0-6');
   assert.match(await cover.locator('.atlas-city-proof').innerText(),/1 matching place\s+1 verified pin/);
   if(process.env.ATLAS_SCREENSHOTS){await images();await cover.screenshot({path:'/tmp/atlas-edition-kyoto-'+width+'.png'})}
   await page.locator('#cityPlanAction').press('Enter');
   await page.waitForURL(/#\/planner\/0$/);
   assert.equal(await page.locator('#hub').inputValue(),'Kyoto');
   assert.equal(await page.locator('#focus').inputValue(),'nature');
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await page.locator('#hub').inputValue(),'Kyoto');
   assert.equal(await page.locator('#focus').inputValue(),'nature');
   await page.goBack();
   assert.equal(await page.locator('#cityPlanAction').evaluate(e=>e===document.activeElement),true);
   assert.equal(await page.locator('#countryHubFilter').inputValue(),'Kyoto');
   assert.equal(await page.locator('#countryCategoryFilter').inputValue(),'nature');
   await page.evaluate(()=>photoSettings());
   assert.equal(await cover.getByRole('button',{name:/Open photo guide/}).count(),0);
   assert.match(await cover.innerText(),/Atlas illustration/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': city spread, photographic guides, filtered pin count, planner and return focus');
   await page.close();
  }
 } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
