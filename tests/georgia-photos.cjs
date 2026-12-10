const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const photoSource='https://architektura-urbanizmus.sk/2023/07/07/architecture-without-architects-informal-redevelopment-of-late-modern-prefabricated-housing-in-tbilisi-georgia/';
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const ids=Array.from({length:10},(_,i)=>'11-'+i);
const editionOrder=['11-6','11-7','11-5','11-4','11-0','11-1','11-2','11-8','11-9','11-3'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/country/11',{waitUntil:'domcontentloaded'});
   const cover=page.locator('.country-hero img');
   assert.equal(await cover.getAttribute('data-photo-id'),'11-5');
   await page.getByRole('button',{name:'Photo edition ↓'}).press('Enter');
   const title=page.locator('#countryAtlasEditionTitle');
   assert.match(await title.innerText(),/Georgia, from the towers of Svaneti to the Black Sea/);
   assert.ok(await title.evaluate(e=>document.activeElement===e));
   const edition=page.locator('#countryAtlasEdition');
   assert.deepEqual(await edition.locator('img').evaluateAll(img=>img.map(e=>e.dataset.photoId)),editionOrder);
   const lead=edition.locator('[data-edition-place="11-6"]');
   const photo=lead.getByRole('button',{name:/View photograph/});
   if(process.env.ATLAS_SCREENSHOTS){
    await photo.scrollIntoViewIfNeeded();
    await photo.locator('img[src]').waitFor({state:'attached'});
    await photo.locator('img').evaluate(e=>e.decode());
    await lead.screenshot({path:'/tmp/atlas-georgia-'+width+'.png'});
   }
   await photo.press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'11-6');
   await viewer.getByRole('button',{name:'Next photograph'}).press('Enter');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'11-7');
   await page.keyboard.press('Escape');
   assert.ok(await photo.evaluate(e=>document.activeElement===e));
   const market=edition.locator('[data-edition-place="11-3"]');
   assert.equal(await market.locator('img').getAttribute('data-photo-id'),'11-3');
   assert.equal(await market.getByRole('link',{name:'Georgia Travel: Dezerter Bazaar'}).getAttribute('href'),'https://georgia.travel/markets/deserters-bazaar');
   assert.match(await market.locator('.country-edition-credit').innerText(),/Daniela Majzlanová.*CC BY 4.0.*132/);
   const trail=edition.locator('[data-edition-place="11-7"]');
   assert.match(await trail.innerText(),/trail, not the glacier/);
   assert.match(await trail.locator('.country-edition-credit').innerText(),/Boris Kuznetsov/);
   assert.match(await market.innerText(),/2016.*archival image/);
   const valley=edition.locator('[data-edition-place="11-8"]');
   await lead.getByRole('button',{name:'Shortlist Svaneti towers'}).press('Enter');
   await valley.getByRole('button',{name:'Shortlist Batumi Boulevard'}).press('Enter');
   const plan=edition.getByRole('button',{name:'Plan shortlist (2)'});
   await plan.press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Mestia');
   assert.equal(await page.locator('[data-shortlist-row="11-8"]').getAttribute('data-shortlist-state'),'other-hub');
   await page.goBack();
   assert.ok(await plan.evaluate(e=>document.activeElement===e));
   const coverage=await page.evaluate(()=>cBy('11').places.filter(p=>atlasPhoto(cBy('11'),p)?.place===p.id).length);
   assert.equal(coverage,10);
   for(const id of ids){
    await page.goto(url+'#/place/'+id,{waitUntil:'domcontentloaded'});
    const img=page.locator('.place-hero img');
    assert.equal(await img.getAttribute('data-photo-id'),id);
    assert.ok(await img.evaluate(async e=>{await e.decode();return Math.max(e.naturalWidth,e.naturalHeight)>=900}));
    const credit=await page.locator('.guide-photo-rail .photo-credit a').first().getAttribute('href');
    if(id==='11-3')assert.equal(credit,photoSource);
    else assert.match(credit,/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
   }
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await context.close();
  }
 }finally{await browser.close()}
 console.log('Georgia 10/10: precise photographs, edition viewer and separate-city shortlist verified');
})().catch(err=>{console.error(err);process.exitCode=1});
