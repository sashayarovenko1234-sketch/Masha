const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[1366,768],[390,844],[375,667]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',err=>errors.push(String(err)));
   const add=page.locator('#plannerMustVisit'),toggle=id=>page.locator('[data-shortlist-id="'+id+'"]'),row=id=>add.locator('[data-shortlist-row="'+id+'"]');
   await page.goto(url+'#/country/1',{waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:/^Vladivostok 7 places/}).press('Enter');
   await page.locator('#countryViewMap').press('Enter');
   await page.locator('[data-map-subject="1-2"]').press('Enter');
   await toggle('1-2').press('Enter');
   assert.equal(await toggle('1-2').getAttribute('aria-pressed'),'true');
   await page.locator('#countryMapFeaturedGuide').press('Enter');
   assert.equal(await toggle('1-2').getAttribute('aria-pressed'),'true');
   for(const id of ['1-3','1-0','1-7']){
    await page.goto(url+'#/place/'+id);
    await toggle(id).press('Enter');
   }
   await page.goto(url+'#/collection');
   const shelf=page.locator('.collection-shortlists');
   assert.equal(await shelf.locator('[data-shortlist-id]').count(),4);
   assert.equal(await shelf.locator('img').getAttribute('data-photo-id'),'1-2');
   await shelf.getByRole('button',{name:'Plan shortlist (4)'}).press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Vladivostok');
   await page.locator('#days').fill('1');
   assert.deepEqual(await page.locator('.plan-stop-list [data-plan-stop]').evaluateAll(items=>items.map(x=>x.dataset.planStop)),['1-2','1-3']);
   assert.equal(await row('1-2').getAttribute('data-shortlist-state'),'scheduled');
   assert.equal(await row('1-0').getAttribute('data-shortlist-state'),'no-room');
   assert.equal(await row('1-7').getAttribute('data-shortlist-state'),'other-hub');
   if(process.env.ATLAS_SCREENSHOTS){
    await add.evaluate(e=>e.scrollIntoView({block:'start'}));
    await page.screenshot({path:'/tmp/atlas-shortlist-'+width+'.png'});
   }
   const total=await page.locator('.studio-quote-price strong').innerText();
   await row('1-0').getByRole('button',{name:'Prioritize Cape Tobizina'}).press('Enter');
   assert.equal(await row('1-0').getByRole('button',{name:'Top priority: Cape Tobizina'}).evaluate(e=>e===document.activeElement),true);
   assert.deepEqual(await page.locator('.plan-stop-list [data-plan-stop]').evaluateAll(items=>items.map(x=>x.dataset.planStop)),['1-0','1-2']);
   assert.equal(await row('1-3').getAttribute('data-shortlist-state'),'no-room');
   await row('1-3').getByRole('button',{name:'Remove Primorsky Aquarium from trip'}).press('Enter');
   assert.equal(await row('1-0').getAttribute('data-shortlist-state'),'scheduled');
   assert.equal(await page.locator('.studio-quote-price strong').innerText(),total);
   await page.getByRole('button',{name:'Save itinerary',exact:true}).press('Enter');
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await row('1-0').getAttribute('data-shortlist-state'),'scheduled');
   await page.goBack();
   assert.equal(await shelf.getByRole('button',{name:'Plan shortlist (4)'}).evaluate(e=>e===document.activeElement),true);
   assert.equal(await shelf.locator('[data-shortlist-id="1-3"]').getAttribute('aria-pressed'),'true');
   await shelf.locator('[data-shortlist-id="1-3"]').press('Enter');
   assert.equal(await shelf.getByRole('button',{name:'Plan shortlist (3)'}).count(),1);
   await page.getByRole('button',{name:'Resume trip in Russia'}).press('Enter');
   assert.equal(await row('1-0').getAttribute('data-shortlist-state'),'scheduled');
   assert.equal(await row('1-3').count(),0);
   assert.equal(await row('1-0').getByRole('button',{name:'Top priority: Cape Tobizina'}).count(),1);
   if(width===1366){
    const fs=require('node:fs/promises');
    const downloadPromise=page.waitForEvent('download');
    await page.getByRole('button',{name:'Export itinerary',exact:true}).press('Enter');
    const file=await downloadPromise;
    const exported=await fs.readFile(await file.path(),'utf8');
    assert.match(exported,/Cape Tobizina: Day 1/);
    assert.match(exported,/Red Square: Not on this route/);
   }
   await page.goto(url+'#/planner/0',{waitUntil:'domcontentloaded'});
   for(const id of ['0-1','0-5']){
    await page.locator('#addPlanShortlist').selectOption(id);
    await add.getByRole('button',{name:'Add',exact:true}).press('Enter');
   }
   const one=page.locator('[data-compare-route-mode="single"] .route-mode-shortlist'),rail=page.locator('[data-compare-route-mode="rail"] .route-mode-shortlist');
   assert.match(await one.innerText(),/1 of 2 must-visit places scheduled[\s\S]*Not scheduled: Fushimi Inari/);
   assert.match(await rail.innerText(),/2 of 2 must-visit places scheduled/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': map and place pickup, saved shortlist, day capacity, independent budget and resume passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
