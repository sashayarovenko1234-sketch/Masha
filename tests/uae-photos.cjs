const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const ids=Array.from({length:10},(_,i)=>'14-'+i).filter(id=>!['14-7','14-8'].includes(id));
const editionOrder=['14-2','14-3','14-5','14-6','14-1','14-4','14-0','14-9'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/country/14',{waitUntil:'domcontentloaded'});
   const cover=page.locator('.country-hero img');
   assert.equal(await cover.getAttribute('data-photo-id'),'14-9');
   await page.getByRole('button',{name:'Photo edition ↓'}).press('Enter');
   const title=page.locator('#countryAtlasEditionTitle');
   assert.match(await title.innerText(),/United Arab Emirates, from old Dubai to the coast and mountains/);
   assert.ok(await title.evaluate(e=>document.activeElement===e));
   const edition=page.locator('#countryAtlasEdition');
   assert.deepEqual(await edition.locator('img').evaluateAll(img=>img.map(e=>e.dataset.photoId)),editionOrder);
   const lead=edition.locator('[data-edition-place="14-2"]');
   const photo=lead.getByRole('button',{name:/View photograph/});
   if(process.env.ATLAS_SCREENSHOTS){
    await photo.scrollIntoViewIfNeeded();
    await photo.locator('img[src]').waitFor({state:'attached'});
    await photo.locator('img').evaluate(e=>e.decode());
    await lead.screenshot({path:'/tmp/atlas-uae-'+width+'.png'});
   }
   await photo.press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'14-2');
   await viewer.getByRole('button',{name:'Next photograph'}).press('Enter');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'14-3');
   await page.keyboard.press('Escape');
   assert.ok(await photo.evaluate(e=>document.activeElement===e));
   const market=edition.locator('[data-edition-place="14-7"]');
   assert.equal(await market.locator('img').count(),0);
   assert.equal(await market.getByRole('link',{name:'Sheikh Zayed Grand Mosque visitor guide'}).getAttribute('href'),'https://www.szgmc.gov.ae/en/individual-booking');
   assert.match(await market.locator('.country-edition-credit').innerText(),/not a photograph/);
   const deck=edition.locator('[data-edition-place="14-0"]');
   assert.match(await deck.innerText(),/not the tower itself/);
   assert.match(await deck.locator('.country-edition-credit').innerText(),/Harveychl/);
   assert.match(await edition.locator('[data-edition-place="14-4"]').innerText(),/Kite Beach/);
   assert.match(await market.innerText(),/No verified photograph is shown/);
   const louvre=edition.locator('[data-edition-place="14-8"]');
   assert.equal(await louvre.locator('img').count(),0);
   assert.equal(await louvre.getByRole('link',{name:'Louvre Abu Dhabi photography guidelines'}).getAttribute('href'),'https://www.louvreabudhabi.ae/about-us/pressroom/photography-guidelines');
   const valley=edition.locator('[data-edition-place="14-9"]');
   await lead.getByRole('button',{name:'Shortlist Al Fahidi'}).press('Enter');
   await valley.getByRole('button',{name:'Shortlist Jebel Hafeet'}).press('Enter');
   const plan=edition.getByRole('button',{name:'Plan shortlist (2)'});
   await plan.press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Dubai');
   assert.equal(await page.locator('[data-shortlist-row="14-9"]').getAttribute('data-shortlist-state'),'other-hub');
   await page.goBack();
   assert.ok(await plan.evaluate(e=>document.activeElement===e));
   const coverage=await page.evaluate(()=>cBy('14').places.filter(p=>atlasPhoto(cBy('14'),p)?.place===p.id).length);
   assert.equal(coverage,8);
   for(const id of ids){
    await page.goto(url+'#/place/'+id,{waitUntil:'domcontentloaded'});
    const img=page.locator('.place-hero img');
    assert.equal(await img.getAttribute('data-photo-id'),id);
    assert.ok(await img.evaluate(async e=>{await e.decode();return Math.max(e.naturalWidth,e.naturalHeight)>=900}));
    assert.match(await page.locator('.guide-photo-rail .photo-credit a').first().getAttribute('href'),/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
   }
   for(const id of ['14-7','14-8']){
    await page.goto(url+'#/place/'+id,{waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('.place-hero img').count(),0);
    assert.match(await page.locator('.atlas-field-illustration').innerText(),/not a photograph/);
   }
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await context.close();
  }
 }finally{await browser.close()}
 console.log('United Arab Emirates 8/10: precise photographs, edition viewer and separate-city shortlist verified');
})().catch(err=>{console.error(err);process.exitCode=1});
