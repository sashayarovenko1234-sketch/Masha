const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
const added=['0-3','0-4','0-7','0-9'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',offline:!process.env.ATLAS_URL});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/country/0',{waitUntil:'domcontentloaded'});
   const info=await page.evaluate(()=>({countries:DATA.length,cover:DATA.filter(c=>atlasPhoto(c)).length,japan:cBy('0').places.map(p=>[p.id,atlasPhoto(cBy('0'),p)?.place])}));
   assert.equal(info.cover,info.countries);
   assert.equal(info.japan.length,10);
   assert.deepEqual(info.japan.map(p=>p[0]),info.japan.map(p=>p[1]));
   await page.getByRole('button',{name:/^Tokyo 5 places/}).press('Enter');
   const contact=page.locator('.atlas-city-contact-sheet');
   const tokyo=await page.locator('.atlas-city-spread [data-city-photo]').evaluateAll(els=>els.map(e=>e.dataset.cityPhoto));
   assert.deepEqual(tokyo.sort(),['0-0','0-1','0-2','0-3','0-4']);
   for(const id of ['0-3','0-4']){
    const figure=contact.locator('[data-city-photo="'+id+'"]');
    await figure.scrollIntoViewIfNeeded();
    await figure.locator('img[src]').waitFor({state:'attached'});
    assert.ok(await figure.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   }
   for(const id of added){
    await page.goto(url+'#/place/'+id,{waitUntil:'domcontentloaded'});
    const img=page.locator('.place-hero img');
    assert.equal(await img.getAttribute('data-photo-id'),id);
    assert.ok(await img.evaluate(async e=>{await e.decode();return e.naturalWidth>=960}));
    assert.match(await page.locator('.guide-photo-rail .photo-credit a').first().getAttribute('href'),/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    await page.getByRole('button',{name:'View full photograph',exact:true}).press('Enter');
    assert.equal(await page.locator('dialog[open] img').getAttribute('data-photo-id'),id);
    await page.keyboard.press('Escape');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   }
   assert.deepEqual(errors,[]);
   await context.close();
  }
 }finally{await browser.close()}
 console.log('All 10 Japan places have exact photos; new guide cards and all country-cover records verified');
})().catch(err=>{console.error(err);process.exitCode=1});
