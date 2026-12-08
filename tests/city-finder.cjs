const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
const viewportSizes=[[1366,768],[1920,1080],[390,844]];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of viewportSizes){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   const city=page.locator('#countryHubFilter'),category=page.locator('#countryCategoryFilter'),title=page.locator('#countryPlacesTitle');
   const map=page.locator('#countryViewMap'),list=page.locator('#countryViewList');
   const resultIds=()=>page.locator('#countryPlacesResults [data-browse-place]').evaluateAll(cards=>cards.map(c=>c.dataset.browsePlace));
   await page.goto(url+'#/country/1',{waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:/^Vladivostok 7 places/}).press('Enter');
   assert.equal(await title.innerText(),'Vladivostok');
   assert.ok(await page.locator('.atlas-city-cover').evaluate(el=>el.clientWidth>=el.parentElement.clientWidth-2),'city hero fills the content column');
   assert.equal(await city.inputValue(),'Vladivostok');
   assert.equal(await page.locator('.atlas-city-cover img').getAttribute('data-photo-id'),'1-0');
   assert.equal((await resultIds()).length,7);
   assert.equal(await page.locator('[data-guide-category]').count(),8);
   await page.locator('[data-guide-category="nature"]').press('Enter');
   assert.deepEqual(await resultIds(),['1-0']);
   assert.equal(await category.inputValue(),'nature');
   assert.ok(await page.locator('[data-guide-category="nature"]').evaluate(e=>e===document.activeElement));
   await map.press('Enter');
   assert.equal(await map.getAttribute('aria-pressed'),'true');
   assert.deepEqual(await resultIds(),['1-0']);
   assert.ok(await page.locator('#map').isVisible());
   assert.match(await page.locator('.country-map-main .fine').innerText(),/not an exact place/);
   await page.reload({waitUntil:'domcontentloaded'});
   assert.deepEqual(await resultIds(),['1-0']);
   assert.equal(await map.getAttribute('aria-pressed'),'true');
   await list.press('Enter');
   const card=page.getByRole('button',{name:'Explore Cape Tobizina'});
   await card.press('Enter');
   assert.match(page.url(),/#\/place\/1-0$/);
   await page.goBack();
   assert.deepEqual(await resultIds(),['1-0']);
   assert.ok(await card.evaluate(e=>e===document.activeElement));
   await card.press('Enter');
   await page.getByRole('button',{name:'Open area map'}).press('Enter');
   assert.equal(await city.inputValue(),'Vladivostok');
   assert.deepEqual((await resultIds()).slice(0,7),['1-0','1-1','1-2','1-3','1-4','1-5','1-6']);
   assert.ok(await page.locator('#map').isVisible());
   await page.goto(url+'#/country/20');
   await page.getByRole('button',{name:/^Barcelona 4 places/}).press('Enter');
   await category.selectOption('food');
   assert.deepEqual(await resultIds(),['20-3']);
   await map.press('Enter');assert.deepEqual(await resultIds(),['20-3']);
   await page.locator('[data-guide-category="nightlife"]').press('Enter');
   assert.deepEqual(await resultIds(),[]);
   assert.match(await page.locator('.atlas-city-empty').innerText(),/No places in this category/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   if(process.env.ATLAS_SCREENSHOTS){
    await list.press('Enter');
    await category.selectOption('all');
    await page.locator('.atlas-city-cover').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
    await page.locator('.atlas-city-cover img').evaluate(async el=>await el.decode());
    await page.screenshot({path:'/tmp/atlas5-city-'+width+'.png'});
   }
   assert.deepEqual(errors,[]);
   await page.close();
   console.log(width+'×'+height+': city and category controls, filtered map/list, guide and return OK');
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
