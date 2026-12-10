const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const ids=Array.from({length:10},(_,i)=>'23-'+i);
const editionOrder=['23-9','23-1','23-0','23-2','23-3','23-4','23-5','23-6','23-7','23-8'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/country/23',{waitUntil:'domcontentloaded'});
   const cover=page.locator('.country-hero img');
   assert.equal(await cover.getAttribute('data-photo-id'),'23-0');
   await page.getByRole('button',{name:'Photo edition ↓'}).press('Enter');
   const title=page.locator('#countryAtlasEditionTitle');
   assert.match(await title.innerText(),/Germany, from canal lights to hilltop castles/);
   assert.ok(await title.evaluate(e=>document.activeElement===e));
   const edition=page.locator('#countryAtlasEdition');
   assert.deepEqual(await edition.locator('img').evaluateAll(img=>img.map(e=>e.dataset.photoId)),editionOrder);
   const lead=edition.locator('[data-edition-place="23-9"]');
   const photo=lead.getByRole('button',{name:/View photograph/});
   if(process.env.ATLAS_SCREENSHOTS){
    await photo.scrollIntoViewIfNeeded();
    await photo.locator('img[src]').waitFor({state:'attached'});
    await photo.locator('img').evaluate(e=>e.decode());
    await lead.screenshot({path:'/tmp/atlas-de-'+width+'.png'});
   }
   await photo.press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'23-9');
   await viewer.getByRole('button',{name:'Next photograph'}).press('Enter');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'23-1');
   await page.keyboard.press('Escape');
   assert.ok(await photo.evaluate(e=>document.activeElement===e));
   const wall=edition.locator('[data-edition-place="23-2"]');
   assert.match(await wall.innerText(),/without isolating an individual mural/);
   assert.equal(await wall.locator('img').getAttribute('data-photo-id'),'23-2');
   const castle=edition.locator('[data-edition-place="23-7"]');
   assert.match(await castle.innerText(),/Bavarian countryside/);
   assert.equal(await castle.locator('img').getAttribute('data-photo-id'),'23-7');
   const valley=edition.locator('[data-edition-place="23-1"]');
   await lead.getByRole('button',{name:'Shortlist Speicherstadt'}).press('Enter');
   await valley.getByRole('button',{name:'Shortlist Museum Island'}).press('Enter');
   const plan=edition.getByRole('button',{name:'Plan shortlist (2)'});
   await plan.press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Hamburg');
   assert.equal(await page.locator('[data-shortlist-row="23-1"]').getAttribute('data-shortlist-state'),'other-hub');
   await page.goBack();
   assert.ok(await plan.evaluate(e=>document.activeElement===e));
   const coverage=await page.evaluate(()=>cBy('23').places.filter(p=>atlasPhoto(cBy('23'),p)?.place===p.id).length);
   assert.equal(coverage,10);
   for(const id of ids){
    await page.goto(url+'#/place/'+id,{waitUntil:'domcontentloaded'});
    const img=page.locator('.place-hero img');
    assert.equal(await img.getAttribute('data-photo-id'),id);
    assert.ok(await img.evaluate(async e=>{await e.decode();return Math.max(e.naturalWidth,e.naturalHeight)>=900}));
    assert.match(await page.locator('.guide-photo-rail .photo-credit a').first().getAttribute('href'),/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
   }
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await context.close();
  }
 }finally{await browser.close()}
 console.log('Germany 10/10: precise photographs, edition viewer and separate-city shortlist verified');
})().catch(err=>{console.error(err);process.exitCode=1});
