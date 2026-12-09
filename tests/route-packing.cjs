const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',acceptDownloads:true});
   const errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/planner/20',{waitUntil:'domcontentloaded'});
   await page.locator('#hub').selectOption('Barcelona');
   await page.locator('#routeMode').selectOption('rail');
   await page.locator('#planMonth').selectOption('6');
   const expected=await page.evaluate(()=>({
    stops:latestPlanStops,gear:[...new Set(latestPlanStops.flatMap(({id})=>{const p=placeBy(id);return preparationItems(p,p.category)}))].sort()
   }));
   assert.ok(expected.stops.length>2);
   assert.ok(expected.stops.some(x=>x.day>1));
   await page.locator('#plannerPrep').press('Enter');
   await page.waitForURL(/#\/essentials\/20$/);
   const whole=page.locator('[data-prep-route=""]');
   const title=page.locator('#packTitle'),items=page.locator('#packing input[type="checkbox"]');
   assert.equal(await whole.getAttribute('aria-pressed'),'true');
   assert.equal(await title.innerText(),'Whole itinerary');
   assert.equal(await page.locator('#month').inputValue(),'6');
   assert.deepEqual(await page.locator('[data-prep-route]:not([data-prep-route=""])').evaluateAll(els=>els.map(e=>({id:e.dataset.prepRoute,day:Number(e.querySelector('small').textContent.match(/Day (\d+)/)[1])}))),expected.stops);
   assert.deepEqual(await items.evaluateAll(els=>els.map(e=>e.value).sort()),expected.gear);
   await items.first().check();
   const checkedText=await items.first().inputValue();
   const downloadPromise=page.waitForEvent('download');
   await page.getByRole('button',{name:'Download packing list',exact:true}).press('Enter');
   const download=await downloadPromise;
   assert.equal(download.suggestedFilename(),'ATLAS-TRAVEL-packing-list.txt');
   const text=await fs.readFile(await download.path(),'utf8');
   assert.ok(text.includes('[x] '+checkedText));
   assert.ok(text.includes('Scheduled stops: '));
   const first=page.locator('[data-prep-route]:not([data-prep-route=""])').first();
   await first.press('Enter');
   assert.equal(await first.getAttribute('aria-pressed'),'true');
   assert.equal(await first.evaluate(el=>document.activeElement===el),true);
   assert.equal(await title.innerText(),await first.locator('span').innerText());
   assert.equal(await page.locator('#packProgress').evaluate(el=>el.value),0);
   await whole.press('Enter');
   assert.equal(await items.first().isChecked(),true);
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await title.innerText(),'Whole itinerary');
   assert.equal(await items.first().isChecked(),true);
   if(process.env.ATLAS_SCREENSHOTS){
    await page.locator('.atlas-prep-route').scrollIntoViewIfNeeded();
    await page.screenshot({path:'/tmp/route-packing-'+width+'.png'});
   }
   await page.goBack();
   assert.equal(await page.locator('#routeMode').inputValue(),'rail');
   assert.equal(await page.locator('#planMonth').inputValue(),'6');
   assert.equal(await page.evaluate(()=>document.activeElement?.id),'plannerPrep');
   await page.goForward();
   assert.equal(await title.innerText(),'Whole itinerary');
   await page.locator('#country').selectOption('0');
   assert.equal(await whole.count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.deepEqual(errors,[]);
   console.log(width+'px: scheduled stops, aggregated and isolated checklist, text export, planner back and reload passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
