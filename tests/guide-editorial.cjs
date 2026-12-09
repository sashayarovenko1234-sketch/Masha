const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url=process.env.ATLAS_URL || pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/country/0',{waitUntil:'domcontentloaded'});
   const postcards=page.locator('.country-postcard');
   assert.equal(await postcards.count(),3);
   const kyoto=postcards.locator('img[data-photo-id="0-5"]');
   await kyoto.scrollIntoViewIfNeeded();
   assert.ok(await kyoto.evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   const card=postcards.filter({has:page.locator('img[data-photo-id="0-5"]')});
   const photo=card.getByRole('button',{name:/^View photograph:/});
   await photo.press('Enter');
   const dialog=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.ok(await dialog.isVisible());
   assert.match(await dialog.locator('h2').innerText(),/Fushimi Inari/);
   assert.equal(await dialog.locator('.viewer-count').innerText(),'3 / 3');
   await page.keyboard.press('ArrowRight');
   assert.match(await dialog.locator('h2').innerText(),/Sensō-ji/);
   await page.keyboard.press('ArrowRight');
   assert.match(await dialog.locator('h2').innerText(),/Shibuya Crossing/);
   await page.keyboard.press('Escape');
   assert.ok(await photo.evaluate(el=>document.activeElement===el));
   await card.getByRole('button',{name:/^Explore Fushimi/}).press('Enter');
   await page.waitForURL(/#\/place\/0-5$/);
   await page.goBack();
   assert.ok(await card.locator('.country-postcard-guide').evaluate(el=>document.activeElement===el));
   await page.locator('#guideJourneyMap').press('Enter');
   assert.equal(await page.evaluate(()=>document.activeElement?.id),'countryPlacesTitle');
   assert.ok(await page.locator('#map').isVisible());
   await page.reload({waitUntil:'domcontentloaded'});
   assert.ok(await page.locator('#map').isVisible());
   await page.getByRole('button',{name:'Overview',exact:true}).click();
   await page.locator('#guideJourneyPlan').press('Enter');
   assert.equal(await page.locator('#app h1').innerText(),'Plan a trip to Japan');
   await page.goBack();
   assert.equal(await postcards.count(),3);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(process.env.ATLAS_SCREENSHOTS){
    await postcards.first().evaluate(el=>el.closest('.country-editorial').scrollIntoView({block:'start',behavior:'instant'}));
    await page.screenshot({path:'/tmp/atlas-guide-'+width+'.png'});
   }
   await page.evaluate(()=>photoSettings());
   assert.equal(await postcards.count(),0);
   assert.ok(await page.locator('#guideJourneyPlan').isVisible());
   assert.deepEqual(errors,[]);
   await page.close();
  }
  console.log('Country guide postcards, photography, map, planner and narrow layout passed.');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
