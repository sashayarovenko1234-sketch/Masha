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
   const errors=[];page.on('pageerror',e=>errors.push(String(e)));
   const preview=page.locator('#countryMapPreview'),subjects=page.locator('[data-map-subject]');
   await page.goto(url+'#/country/1',{waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:/^Vladivostok 7 places/}).press('Enter');
   await page.locator('#countryViewMap').press('Enter');
   assert.equal(await subjects.count(),7);
   assert.equal(await preview.locator('[data-map-preview]').getAttribute('data-map-preview'),'1-0');
   const beach=page.locator('[data-map-subject="1-2"]');
   await beach.press('Enter');
   assert.equal(await beach.getAttribute('aria-pressed'),'true');
   assert.match(await preview.innerText(),/Glass Beach[\s\S]*exact position is not verified/);
   assert.match(await preview.innerText(),/Approximate area only/);
   assert.equal(await preview.locator('.atlas-photo').getAttribute('data-photo-id'),'1-2');
   await preview.locator('.atlas-photo').evaluate(e=>e.decode());
   await preview.getByRole('button',{name:'Show in list'}).press('Enter');
   assert.equal(await page.evaluate(()=>document.activeElement.closest('[data-browse-place]').dataset.browsePlace),'1-2');
   await preview.getByRole('button',{name:'Open place guide'}).press('Enter');
   await page.waitForURL(url+'#/place/1-2');
   await page.goBack();
   assert.equal(await page.locator('#countryMapFeaturedGuide').evaluate(e=>document.activeElement===e),true);
   assert.equal(await beach.getAttribute('aria-pressed'),'true');
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await beach.getAttribute('aria-pressed'),'true');
   await page.locator('#countryCategoryFilter').selectOption('nature');
   assert.equal(await subjects.count(),1);
   assert.equal(await preview.locator('[data-map-preview]').getAttribute('data-map-preview'),'1-0');
   await page.locator('#countryCategoryFilter').selectOption('all');
   if(process.env.ATLAS_SCREENSHOTS){
    await page.locator('.country-map-workspace').evaluate(e=>e.scrollIntoView({block:'start'}));
    await page.screenshot({path:'/tmp/atlas-local-'+width+'.png'});
   }
   await page.goto(url+'#/country/20');
   await page.getByRole('button',{name:/^Barcelona 4 places/}).press('Enter');
   await page.locator('#countryViewMap').press('Enter');
   assert.equal(await page.locator('[data-site-pin]').count(),4);
   await page.locator('[data-map-subject="20-2"]').press('Enter');
   assert.match(await preview.innerText(),/Verified site[\s\S]*not a lifeguard point/);
   assert.equal(await preview.getByRole('link',{name:/Barcelona City Council/}).getAttribute('href'),'https://guia.barcelona.cat/es/detall/platja-de-la-barceloneta_92086030396.html');
   await page.locator('#countryCategoryFilter').selectOption('nightlife');
   assert.equal(await preview.locator('[data-map-preview]').count(),0);
   assert.equal(await subjects.count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': photo preview, point precision, keyboard, filters and Back/reload passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
