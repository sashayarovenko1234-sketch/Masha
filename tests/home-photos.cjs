const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url=process.env.ATLAS_URL || pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844],[375,667]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('https://**',route=>route.request().url().startsWith(url)?route.continue():route.abort());
   await page.addInitScript(()=>{
    window.homePhotoTransitions=0;
    const transition=document.startViewTransition?.bind(document);
    if(transition)document.startViewTransition=(update)=>{window.homePhotoTransitions++;return transition(update)};
   });
   await page.goto(url,{waitUntil:'domcontentloaded'});
   const deck=page.getByRole('region',{name:'Featured destinations'});
   const lead=deck.getByRole('button',{name:'Open guide: Geirangerfjord, Norway'});
   assert.deepEqual(await deck.locator('img').evaluateAll(imgs=>imgs.map(img=>img.dataset.photoId)),['25-5','0-5','22-3']);
   assert.equal(await lead.locator('img').getAttribute('fetchpriority'),'high');
   const layout=await lead.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    const cutoff=document.querySelector('#mobileNav').getBoundingClientRect().top||innerHeight;
    return {visible:Math.min(cutoff,rect.bottom)-rect.top,overflows:document.documentElement.scrollWidth>innerWidth};
   });
   assert.ok(!layout.overflows&&layout.visible>=120,JSON.stringify(layout));
   if(url.startsWith('http')&&!url.includes('/offline.html')){
    assert.match(await lead.locator('img').getAttribute('src'),/\.\/media\/atlas-25-5\.webp$/);
    assert.ok((await deck.locator('img').nth(1).getAttribute('src')).includes('/media/thumbs/'));
   }
   for(const img of await deck.locator('img').all()){
    await img.scrollIntoViewIfNeeded();
    assert.ok(await img.evaluate(async el=>{await el.decode();return el.naturalWidth>0}));
   }
   await deck.locator('summary').press('Enter');
   assert.equal(await deck.locator('details[open] .photo-credit').count(),3);
   if(width>=1000)await page.emulateMedia({reducedMotion:'no-preference'});
   await lead.scrollIntoViewIfNeeded();
   await lead.press('Enter');
   await page.waitForURL(/#\/place\/25-5$/);
   const starts=await page.evaluate(()=>window.homePhotoTransitions);
   if(width>=1000&&await page.evaluate(()=>typeof document.startViewTransition==='function'))assert.equal(starts,1);
   if(width<1000)assert.equal(starts,0);
   assert.equal(await page.locator('.place-art .atlas-photo').getAttribute('data-photo-id'),'25-5');
   await page.goBack();
   assert.ok(await lead.isVisible());
   await page.locator('#homeQuery').fill('Japan');
   await page.locator('#homeQuery').press('Enter');
   await page.waitForURL(/#\/explore$/);
   assert.equal(await page.locator('#q').inputValue(),'Japan');
   await page.evaluate(()=>go('World Map'));
   assert.ok(await page.locator('#map').isVisible());
   await page.evaluate(()=>{go('Home');photoSettings()});
   assert.equal(await deck.count(),0);
   assert.ok(await page.locator('#heroGlobe').isVisible());
   await page.evaluate(()=>photoSettings());
   assert.equal(await deck.locator('img').count(),3);
   assert.deepEqual(errors,[]);
   await page.close();
   console.log(width+'×'+height+': first-screen photos, credits, guides, search and globe OK');
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
