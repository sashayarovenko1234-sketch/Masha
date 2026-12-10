const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const ids=Array.from({length:10},(_,i)=>'13-'+i);
const editionOrder=['13-7','13-6','13-3','13-4','13-1','13-2','13-0','13-5','13-8','13-9'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/country/13',{waitUntil:'domcontentloaded'});
   const cover=page.locator('.country-hero img');
   assert.equal(await cover.getAttribute('data-photo-id'),'13-6');
   await page.getByRole('button',{name:'Photo edition ↓'}).press('Enter');
   const title=page.locator('#countryAtlasEditionTitle');
   assert.match(await title.innerText(),/Kazakhstan, from the shore at Kolsai to the skyline of Astana/);
   assert.ok(await title.evaluate(e=>document.activeElement===e));
   const edition=page.locator('#countryAtlasEdition');
   assert.deepEqual(await edition.locator('img').evaluateAll(img=>img.map(e=>e.dataset.photoId)),editionOrder);
   const lead=edition.locator('[data-edition-place="13-7"]');
   const photo=lead.getByRole('button',{name:/View photograph/});
   if(process.env.ATLAS_SCREENSHOTS){
    await photo.scrollIntoViewIfNeeded();
    await photo.locator('img[src]').waitFor({state:'attached'});
    await photo.locator('img').evaluate(e=>e.decode());
    await lead.screenshot({path:'/tmp/atlas-kazakhstan-'+width+'.png'});
   }
   await photo.press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'13-7');
   await viewer.getByRole('button',{name:'Next photograph'}).press('Enter');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'13-6');
   await page.keyboard.press('Escape');
   assert.ok(await photo.evaluate(e=>document.activeElement===e));
   const museum=edition.locator('[data-edition-place="13-9"]');
   assert.equal(await museum.locator('img').getAttribute('data-photo-id'),'13-9');
   assert.equal(await museum.getByRole('link',{name:'National Museum exhibition halls'}).getAttribute('href'),'https://www.nmrk.kz/en/structure/exhibition-activities/');
   assert.match(await museum.locator('.country-edition-credit').innerText(),/Muzaffar Turgunov/);
   const deck=edition.locator('[data-edition-place="13-8"]');
   assert.match(await deck.innerText(),/not its exterior/);
   assert.match(await deck.locator('.country-edition-credit').innerText(),/Vyacheslav Bukharov/);
   assert.match(await museum.innerText(),/not the museum exterior/);
   const valley=edition.locator('[data-edition-place="13-8"]');
   await lead.getByRole('button',{name:'Shortlist Kolsai Lakes'}).press('Enter');
   await valley.getByRole('button',{name:'Shortlist Baiterek'}).press('Enter');
   const plan=edition.getByRole('button',{name:'Plan shortlist (2)'});
   await plan.press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Almaty Region');
   assert.equal(await page.locator('[data-shortlist-row="13-8"]').getAttribute('data-shortlist-state'),'other-hub');
   await page.goBack();
   assert.ok(await plan.evaluate(e=>document.activeElement===e));
   const coverage=await page.evaluate(()=>cBy('13').places.filter(p=>atlasPhoto(cBy('13'),p)?.place===p.id).length);
   assert.equal(coverage,10);
   for(const id of ids){
    await page.goto(url+'#/place/'+id,{waitUntil:'domcontentloaded'});
    const img=page.locator('.place-hero img');
    assert.equal(await img.getAttribute('data-photo-id'),id);
    assert.ok(await img.evaluate(async e=>{await e.decode();return Math.max(e.naturalWidth,e.naturalHeight)>=900}));
    assert.match(await page.locator('.guide-photo-rail .photo-credit a').first().getAttribute('href'),/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
   }
   await page.goto(url+'#/place/13-9',{waitUntil:'domcontentloaded'});
   assert.match(await page.locator('.place-hero img').getAttribute('alt'),/Taksay gold plaques/);
   assert.match(await page.locator('.guide-photo-rail .photo-credit').first().innerText(),/CC0 1.0/);
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await context.close();
  }
 }finally{await browser.close()}
 console.log('Kazakhstan 10/10: precise photographs, edition viewer and separate-city shortlist verified');
})().catch(err=>{console.error(err);process.exitCode=1});
