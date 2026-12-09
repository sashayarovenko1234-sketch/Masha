const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 const url=(process.env.ATLAS_URL || pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href)+'#/map';
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',error=>errors.push(String(error)));
   await page.goto(url,{waitUntil:'domcontentloaded'});
   const query=page.locator('#mapQuery'),region=page.locator('#mapRegion'),
    count=page.locator('#mapCountryCount'),canvas=page.locator('#map'),
    list=page.locator('#mapCountries'),title=page.locator('#worldPostcardTitle'),
    locate=page.getByRole('button',{name:'Focus map on Japan',exact:true});
   const fit=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
   assert.ok(await fit());
   assert.equal(await count.textContent(),'40 countries');
   await region.selectOption('Asia');
   assert.ok((await list.locator('small').allTextContents()).every(t=>t.startsWith('Asia ·')));
   await query.fill('Japan');
   assert.equal(await count.textContent(),'1 country');
   assert.deepEqual(await page.evaluate(()=>mapPool().map(c=>c.name)),['Japan']);
   assert.equal(await locate.getAttribute('aria-pressed'),'false');
   await locate.press('Enter');
   assert.equal(await locate.evaluate(el=>document.activeElement===el),true);
   assert.equal(await locate.getAttribute('aria-pressed'),'true');
   await page.getByRole('button',{name:'Flat map',exact:true}).press('Enter');
   assert.equal(await page.locator('#worldFlat').getAttribute('aria-pressed'),'true');
   const box=await canvas.boundingBox();
   await canvas.click({position:{x:box.width/2,y:box.height/2}});
   assert.equal(await title.textContent(),'Japan');
   await page.getByRole('button',{name:'View postcard ↓',exact:true}).press('Enter');
   assert.equal(await title.evaluate(el=>document.activeElement===el),true);
   assert.ok(await page.locator('.world-postcard .atlas-photo').evaluate(async image=>{await image.decode();return image.naturalWidth>0}));
   const place=page.getByRole('button',{name:'Visit Lake Kawaguchi',exact:true});
   await place.press('Enter');
   await page.waitForURL(/#\/place\/0-8$/);
   await page.goBack();
   assert.equal(await title.textContent(),'Japan');
   assert.equal(await place.evaluate(el=>document.activeElement===el),true);
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await query.inputValue(),'Japan');
   assert.equal(await region.inputValue(),'Asia');
   assert.equal(await locate.getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('#worldFlat').getAttribute('aria-pressed'),'true');
   await region.selectOption('Europe');
   assert.equal(await count.textContent(),'0 countries');
   assert.equal(await list.locator('button').count(),0);
   assert.equal(await title.count(),0);
   assert.deepEqual(await page.evaluate(()=>mapPool()),[]);
   assert.ok(await fit());
   assert.deepEqual(errors,[]);
   console.log(width+'px: map filters, projected marker, photo, guide/back and reload passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
