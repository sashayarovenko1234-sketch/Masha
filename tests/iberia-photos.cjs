const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const ids=['20-2','20-4','20-5','20-6','20-7','20-8','20-9','21-3','21-7'];
const order=['20-7','20-2','20-4','20-5','20-6','20-8','20-9'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url,{waitUntil:'domcontentloaded'});
   const launch=page.getByRole('button',{name:'Open the Spain photo edition'});
   await launch.press('Enter');
   await page.waitForURL(/#\/country\/20$/);
   const edition=page.locator('#countryAtlasEdition'),title=edition.locator('h2');
   assert.match(await title.innerText(),/Spain, from coast to caldera/);
   assert.ok(await title.evaluate(e=>document.activeElement===e));
   assert.deepEqual(await edition.locator('img').evaluateAll(img=>img.map(e=>e.dataset.photoId)),order);
   if(process.env.ATLAS_SCREENSHOTS){
    const first=edition.locator('article').first();
    await first.scrollIntoViewIfNeeded();
    await first.locator('img[src]').waitFor({state:'attached'});
    await first.locator('img').evaluate(e=>e.decode());
    await first.screenshot({path:'/tmp/atlas-spain-'+width+'.png'});
   }
   const lead=edition.locator('[data-edition-place="20-7"]');
   const leadPhoto=lead.getByRole('button',{name:/View photograph/});
   await leadPhoto.press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'20-7');
   await viewer.getByRole('button',{name:'Next photograph'}).press('Enter');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'20-2');
   await page.keyboard.press('Escape');
   assert.ok(await leadPhoto.evaluate(e=>document.activeElement===e));
   await lead.getByRole('button',{name:'Shortlist Alhambra'}).press('Enter');
   await edition.locator('[data-edition-place="20-9"]').getByRole('button',{name:'Shortlist Teide National Park'}).press('Enter');
   const plan=edition.getByRole('button',{name:'Plan shortlist (2)'});
   await plan.press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Granada');
   assert.equal(await page.locator('[data-shortlist-row="20-9"]').getAttribute('data-shortlist-state'),'other-hub');
   await page.goBack();
   assert.ok(await plan.evaluate(e=>document.activeElement===e));
   await page.goBack();
   assert.ok(await launch.evaluate(e=>document.activeElement===e));
   const coverage=await page.evaluate(()=>['20','21'].map(id=>cBy(id).places.filter(p=>atlasPhoto(cBy(id),p)?.place===p.id).length));
   assert.deepEqual(coverage,[10,10]);
   for(const id of ids){
    await page.goto(url+'#/place/'+id,{waitUntil:'domcontentloaded'});
    const img=page.locator('.place-hero img');
    assert.equal(await img.getAttribute('data-photo-id'),id);
    assert.ok(await img.evaluate(async e=>{await e.decode();return e.naturalWidth>=850||e.naturalHeight>=900}));
    assert.match(await page.locator('.guide-photo-rail .photo-credit a').first().getAttribute('href'),/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
   }
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await context.close();
  }
 }finally{await browser.close()}
 console.log('Both catalogs complete; Spain edition, ordered viewer and separate mainland/island shortlist verified');
})().catch(err=>{console.error(err);process.exitCode=1});
