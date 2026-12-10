const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const ids=Array.from({length:10},(_,i)=>'32-'+i).filter(id=>id!=='32-3');
const editionOrder=['32-6','32-8','32-7','32-9','32-5','32-4','32-2','32-1','32-0'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/country/32',{waitUntil:'domcontentloaded'});
   const cover=page.locator('.country-hero img');
   assert.equal(await cover.getAttribute('data-photo-id'),'32-7');
   await page.getByRole('button',{name:'Photo edition ↓'}).press('Enter');
   const title=page.locator('#countryAtlasEditionTitle');
   assert.match(await title.innerText(),/New Zealand, from winter lakes to steaming terraces/);
   assert.ok(await title.evaluate(e=>document.activeElement===e));
   const edition=page.locator('#countryAtlasEdition');
   assert.deepEqual(await edition.locator('img').evaluateAll(img=>img.map(e=>e.dataset.photoId)),editionOrder);
   const lead=edition.locator('[data-edition-place="32-6"]');
   const photo=lead.getByRole('button',{name:/View photograph/});
   if(process.env.ATLAS_SCREENSHOTS){
    await photo.scrollIntoViewIfNeeded();
    await photo.locator('img[src]').waitFor({state:'attached'});
    await photo.locator('img').evaluate(e=>e.decode());
    await lead.screenshot({path:'/tmp/atlas-nz-'+width+'.png'});
   }
   await photo.press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'32-6');
   await viewer.getByRole('button',{name:'Next photograph'}).press('Enter');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'32-8');
   await page.keyboard.press('Escape');
   assert.ok(await photo.evaluate(e=>document.activeElement===e));
   const hobbiton=edition.locator('[data-edition-place="32-3"]');
   assert.equal(await hobbiton.locator('img').count(),0);
   assert.equal(await hobbiton.getByRole('link',{name:'Hobbiton photography terms'}).getAttribute('href'),'https://www.hobbitontours.com/terms-and-conditions/');
   assert.match(await hobbiton.locator('.country-edition-credit').innerText(),/not a photograph/);
   const cave=edition.locator('[data-edition-place="32-4"]');
   assert.match(await cave.innerText(),/visitor centre, not the interior/);
   assert.equal(await cave.getByRole('link',{name:'Discover Waitomo photography rules'}).getAttribute('href'),'https://www.waitomo.com/discover/more/frequently-asked-questions');
   const valley=edition.locator('[data-edition-place="32-8"]');
   await lead.getByRole('button',{name:'Shortlist Lake Wakatipu'}).press('Enter');
   await valley.getByRole('button',{name:'Shortlist Hooker Valley'}).press('Enter');
   const plan=edition.getByRole('button',{name:'Plan shortlist (2)'});
   await plan.press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Queenstown');
   assert.equal(await page.locator('[data-shortlist-row="32-8"]').getAttribute('data-shortlist-state'),'other-hub');
   await page.goBack();
   assert.ok(await plan.evaluate(e=>document.activeElement===e));
   const coverage=await page.evaluate(()=>cBy('32').places.filter(p=>atlasPhoto(cBy('32'),p)?.place===p.id).length);
   assert.equal(coverage,9);
   for(const id of ids){
    await page.goto(url+'#/place/'+id,{waitUntil:'domcontentloaded'});
    const img=page.locator('.place-hero img');
    assert.equal(await img.getAttribute('data-photo-id'),id);
    assert.ok(await img.evaluate(async e=>{await e.decode();return Math.max(e.naturalWidth,e.naturalHeight)>=900}));
    assert.match(await page.locator('.guide-photo-rail .photo-credit a').first().getAttribute('href'),/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
   }
   await page.goto(url+'#/place/32-3',{waitUntil:'domcontentloaded'});
   assert.equal(await page.locator('.place-hero img').count(),0);
   assert.match(await page.locator('.atlas-field-illustration').innerText(),/not a photograph/);
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await context.close();
  }
 }finally{await browser.close()}
 console.log('New Zealand 9/10: precise photographs, edition viewer and separate-city shortlist verified');
})().catch(err=>{console.error(err);process.exitCode=1});
