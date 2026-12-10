const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const ids=Array.from({length:10},(_,i)=>'12-'+i);
const editionOrder=['12-6','12-7','12-5','12-8','12-9','12-0','12-1','12-2','12-3','12-4'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/country/12',{waitUntil:'domcontentloaded'});
   const cover=page.locator('.country-hero img');
   assert.equal(await cover.getAttribute('data-photo-id'),'12-5');
   await page.getByRole('button',{name:'Photo edition ↓'}).press('Enter');
   const title=page.locator('#countryAtlasEditionTitle');
   assert.match(await title.innerText(),/Armenia, from the basalt columns of Garni to the forests of Dilijan/);
   assert.ok(await title.evaluate(e=>document.activeElement===e));
   const edition=page.locator('#countryAtlasEdition');
   assert.deepEqual(await edition.locator('img').evaluateAll(img=>img.map(e=>e.dataset.photoId)),editionOrder);
   const lead=edition.locator('[data-edition-place="12-6"]');
   const photo=lead.getByRole('button',{name:/View photograph/});
   if(process.env.ATLAS_SCREENSHOTS){
    await photo.scrollIntoViewIfNeeded();
    await photo.locator('img[src]').waitFor({state:'attached'});
    await photo.locator('img').evaluate(e=>e.decode());
    await lead.screenshot({path:'/tmp/atlas-armenia-'+width+'.png'});
   }
   await photo.press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'12-6');
   await viewer.getByRole('button',{name:'Next photograph'}).press('Enter');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'12-7');
   await page.keyboard.press('Escape');
   assert.ok(await photo.evaluate(e=>document.activeElement===e));
   assert.match(await lead.innerText(),/basalt/i);
   assert.match(await lead.locator('.country-edition-credit').innerText(),/CC BY-SA 4.0/);
   const market=edition.locator('[data-edition-place="12-3"]');
   assert.match(await market.locator('.country-edition-credit').innerText(),/Dor Shabashewitz/);
   assert.match(await market.innerText(),/honey/i);
   const archive=edition.locator('[data-edition-place="12-2"]');
   assert.match(await archive.locator('.country-edition-credit').innerText(),/Mark Grigoryan/);
   const monastery=edition.locator('[data-edition-place="12-7"]');
   assert.equal(await monastery.getByRole('link',{name:'UNESCO World Heritage listing'}).getAttribute('href'),'https://whc.unesco.org/en/list/960/');
   const other=edition.locator('[data-edition-place="12-8"]');
   await lead.getByRole('button',{name:'Shortlist Symphony of Stones',exact:true}).press('Enter');
   await other.getByRole('button',{name:'Shortlist Lake Sevan',exact:true}).press('Enter');
   const plan=edition.getByRole('button',{name:'Plan shortlist (2)'});
   await plan.press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Garni');
   assert.equal(await page.locator('[data-shortlist-row="12-8"]').getAttribute('data-shortlist-state'),'other-hub');
   await page.goBack();
   assert.ok(await plan.evaluate(e=>document.activeElement===e));
   const coverage=await page.evaluate(()=>cBy('12').places.filter(p=>atlasPhoto(cBy('12'),p)?.place===p.id).length);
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
 console.log('Armenia 10/10: exact photographs, credit, viewer and separate-city shortlist verified');
})().catch(err=>{console.error(err);process.exitCode=1});
