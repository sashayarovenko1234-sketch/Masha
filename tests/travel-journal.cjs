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
   await page.goto(url+'#/planner/0',{waitUntil:'domcontentloaded'});
   const index=page.getByRole('navigation',{name:'Jump to an itinerary day'});
   const days=index.locator('[data-journal-day]');
   const selected=()=>days.locator('xpath=self::*[@aria-current="step"]').getAttribute('data-journal-day');
   const title=n=>page.locator('#journal-day-title-'+n);
   await page.getByRole('button',{name:'7 days',exact:true}).click();
   await page.locator('#routeMode').selectOption('rail');
   assert.ok(await days.evaluateAll(es=>es.every(e=>e.getBoundingClientRect().width<=50)));
   if(width>=700)assert.ok(await index.locator('.journal-days').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'all seven day chips fit the desktop row');
   const transfer=index.getByRole('button',{name:/Day \d+: Transfer/});
   const n=await transfer.getAttribute('data-journal-day');
   await transfer.press('Enter');
   assert.equal(await selected(),n);
   assert.equal(await title(n).innerText(),'Transfer day');
   assert.equal(await title(n).evaluate(e=>e===document.activeElement),true);
   assert.match(await page.locator('#journal-day-'+n+' .plan-operator').innerText(),/JR Central/);
   await page.locator('#journal-day-'+n).getByRole('button',{name:/Back to days/}).press('Enter');
   assert.ok(await transfer.evaluate(e=>e===document.activeElement));
   const pictured=page.locator('.route-day').filter({has:page.locator('.plan-day-photo')}).first();
   const picture= Number((await pictured.getAttribute('id')).match(/\d+$/)[0]);
   await days.nth(picture-1).press('Enter');
   assert.equal(await selected(),String(picture));
   const preview=pictured.locator('.plan-day-photo img');
   assert.ok(await preview.evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
   const placeId=await preview.getAttribute('data-photo-id');
   const stop=pictured.locator('[data-plan-stop="'+placeId+'"]');
   assert.ok(await stop.isVisible(),'pictured location is a stop on the same day');
   if(process.env.ATLAS_SCREENSHOTS){
    await index.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await index.screenshot({path:'/tmp/atlas-journal-index-'+width+'.png'});
    await pictured.screenshot({path:'/tmp/atlas-journal-day-'+width+'.png'});
   }
   await stop.press('Enter');
   await page.waitForURL(new RegExp('#/place/'+placeId+'$'));
   await page.goBack();
   assert.equal(await selected(),String(picture));
   assert.ok(await stop.evaluate(e=>e===document.activeElement),'return focuses the originating stop');
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await selected(),String(picture));
   assert.equal(await page.locator('#routeMode').inputValue(),'rail');
   await page.locator('#days').fill('60');
   assert.equal(await days.count(),60);
   await days.last().press('Enter');
   assert.match(await days.last().getAttribute('aria-label'),/^Day 60: Flexible/);
   assert.ok(await title(60).evaluate(e=>e===document.activeElement));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.locator('#days').fill('1');
   assert.equal(await selected(),'1');
   assert.equal(await page.locator('.route-day').count(),1);
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': journal jump/return, verified transfer, photograph and guide, 60-day index and reload');
   await page.close();
  }
 } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
