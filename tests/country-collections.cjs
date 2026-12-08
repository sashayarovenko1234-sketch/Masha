const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(url+'#/country/20',{waitUntil:'domcontentloaded'});
   const section=page.locator('#countryInterest');
   const chip=key=>section.locator('[data-interest-cat="'+key+'"]');
   assert.equal(await section.locator('[data-interest-cat]').count(),7);
   assert.match(await section.innerText(),/not a popularity ranking/);
   await page.getByRole('button',{name:'Collections ↓',exact:true}).press('Enter');
   assert.equal(await page.evaluate(()=>document.activeElement?.id),'countryInterestTitle');
   await chip('food').press('Enter');
   assert.equal(await chip('food').getAttribute('aria-pressed'),'true');
   assert.equal(await chip('food').evaluate(el=>el===document.activeElement),true);
   const photo=section.locator('img[data-photo-id="20-3"]');
   await photo.scrollIntoViewIfNeeded();
   assert.ok(await photo.evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   assert.ok(await section.locator('.country-interest-credit a').count());
   if(process.env.ATLAS_SCREENSHOTS){
    await section.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
    await page.screenshot({path:'/tmp/atlas5-collections-'+width+'.png'});
   }
   const lead=section.locator('.country-interest-image');
   await lead.press('Enter');
   await page.waitForURL(/#\/place\/20-3$/);
   await page.goBack();
   assert.equal(await chip('food').getAttribute('aria-pressed'),'true');
   assert.equal(await lead.evaluate(el=>el===document.activeElement),true);
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await chip('food').getAttribute('aria-pressed'),'true');
   await page.locator('#countryInterestMap').press('Enter');
   assert.ok(await page.locator('#map').isVisible());
   assert.equal(await page.locator('#countryCategoryFilter').inputValue(),'food');
   await page.locator('#countryViewList').press('Enter');
   assert.equal(await page.locator('#countryCategoryFilter').inputValue(),'food');
   await page.getByRole('button',{name:'Overview',exact:true}).click();
   await page.locator('#countryInterestPlan').press('Enter');
   assert.equal(await page.locator('#country').inputValue(),'20');
   assert.equal(await page.locator('#focus').inputValue(),'food');
   await page.goBack();
   assert.equal(await page.locator('#countryInterestPlan').evaluate(el=>el===document.activeElement),true);
   await page.goto(url+'#/country/1',{waitUntil:'domcontentloaded'});
   await chip('nature').press('Enter');
   assert.ok(await section.locator('[data-interest-place="1-0"]').count());
   await page.evaluate(()=>{document.documentElement.dataset.theme='dark';photoSettings()});
   assert.equal(await section.locator('img').count(),0);
   assert.match(await section.locator('.country-interest-caption').innerText(),/Atlas illustration/);
   await page.locator('#countryInterestList').press('Enter');
   assert.equal(await page.locator('#countryCategoryFilter').inputValue(),'nature');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.deepEqual(errors,[]);
   await page.close();
   console.log(width+'×'+height+': accurate themes, photos/credits, keyboard and history, list/map/planner handoff, illustration fallback');
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
