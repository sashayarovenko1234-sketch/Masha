const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const ids=Array.from({length:10},(_,i)=>'9-'+i);
const editionOrder=['9-9','9-7','9-8','9-5','9-6','9-3','9-4','9-0','9-2','9-1'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/country/9',{waitUntil:'domcontentloaded'});
   const cover=page.locator('.country-hero img');
   assert.equal(await cover.getAttribute('data-photo-id'),'9-3');
   await page.getByRole('button',{name:'Photo edition ↓'}).press('Enter');
   const title=page.locator('#countryAtlasEditionTitle');
   assert.match(await title.innerText(),/India, from Kerala’s backwaters to the gates of Agra/);
   assert.ok(await title.evaluate(e=>document.activeElement===e));
   const edition=page.locator('#countryAtlasEdition');
   assert.deepEqual(await edition.locator('img').evaluateAll(img=>img.map(e=>e.dataset.photoId)),editionOrder);
   const lead=edition.locator('[data-edition-place="9-9"]');
   const photo=lead.getByRole('button',{name:/View photograph/});
   if(process.env.ATLAS_SCREENSHOTS){
    await photo.scrollIntoViewIfNeeded();
    await photo.locator('img[src]').waitFor({state:'attached'});
    await photo.locator('img').evaluate(e=>e.decode());
    await lead.screenshot({path:'/tmp/atlas-india-'+width+'.png'});
   }
   await photo.press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'9-9');
   await viewer.getByRole('button',{name:'Next photograph'}).press('Enter');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'9-7');
   await page.keyboard.press('Escape');
   assert.ok(await photo.evaluate(e=>document.activeElement===e));
   assert.match(await lead.innerText(),/houseboat/i);
   assert.match(await lead.locator('.country-edition-credit').innerText(),/CC BY-SA 4.0/);
   const market=edition.locator('[data-edition-place="9-1"]');
   assert.match(await market.innerText(),/black-and-white photograph dates to 2014/);
   const fort=edition.locator('[data-edition-place="9-4"]');
   assert.match(await fort.locator('.country-edition-credit').innerText(),/ASaber91/);
   const other=edition.locator('[data-edition-place="9-7"]');
   await lead.getByRole('button',{name:'Shortlist Alappuzha backwaters',exact:true}).press('Enter');
   await other.getByRole('button',{name:'Shortlist Palolem Beach',exact:true}).press('Enter');
   const plan=edition.getByRole('button',{name:'Plan shortlist (2)'});
   await plan.press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Kerala');
   assert.equal(await page.locator('[data-shortlist-row="9-7"]').getAttribute('data-shortlist-state'),'other-hub');
   await page.goBack();
   assert.ok(await plan.evaluate(e=>document.activeElement===e));
   const coverage=await page.evaluate(()=>cBy('9').places.filter(p=>atlasPhoto(cBy('9'),p)?.place===p.id).length);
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
 console.log('India 10/10: exact photographs, credit, viewer and separate-city shortlist verified');
})().catch(err=>{console.error(err);process.exitCode=1});
