const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const ids=Array.from({length:10},(_,i)=>'29-'+i);
const editionOrder=['29-7','29-9','29-8','29-5','29-6','29-4','29-0','29-1','29-2','29-3'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/country/29',{waitUntil:'domcontentloaded'});
   const cover=page.locator('.country-hero img');
   assert.equal(await cover.getAttribute('data-photo-id'),'29-1');
   await page.getByRole('button',{name:'Photo edition ↓'}).press('Enter');
   const title=page.locator('#countryAtlasEditionTitle');
   assert.match(await title.innerText(),/Brazil, from the spray of Iguaçu to the Rio waterfront/);
   assert.ok(await title.evaluate(e=>document.activeElement===e));
   const edition=page.locator('#countryAtlasEdition');
   assert.deepEqual(await edition.locator('img').evaluateAll(img=>img.map(e=>e.dataset.photoId)),editionOrder);
   const lead=edition.locator('[data-edition-place="29-7"]');
   const photo=lead.getByRole('button',{name:/View photograph/});
   if(process.env.ATLAS_SCREENSHOTS){
    await photo.scrollIntoViewIfNeeded();
    await photo.locator('img[src]').waitFor({state:'attached'});
    await photo.locator('img').evaluate(e=>e.decode());
    await lead.screenshot({path:'/tmp/atlas-brazil-'+width+'.png'});
   }
   await photo.press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'29-7');
   await viewer.getByRole('button',{name:'Next photograph'}).press('Enter');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'29-9');
   await page.keyboard.press('Escape');
   assert.ok(await photo.evaluate(e=>document.activeElement===e));
   assert.match(await lead.innerText(),/from the Brazilian side/);
   assert.match(await lead.locator('.country-edition-credit').innerText(),/CC BY-SA 4.0/);
   const corcovado=edition.locator('[data-edition-place="29-0"]');
   assert.match(await corcovado.innerText(),/photographed from Lagoa Rodrigo de Freitas/);
   assert.match(await corcovado.locator('.country-edition-credit').innerText(),/Monique Figueira/);
   const masp=edition.locator('[data-edition-place="29-6"]');
   assert.match(await masp.locator('.country-edition-credit').innerText(),/Architecture: Lina Bo Bardi/);
   assert.equal(await masp.getByRole('link',{name:'MASP: the building and its history'}).getAttribute('href'),'https://masp.org.br/en/about');
   const other=edition.locator('[data-edition-place="29-9"]');
   await lead.getByRole('button',{name:'Shortlist Iguaçu Falls',exact:true}).press('Enter');
   await other.getByRole('button',{name:'Shortlist Meeting of Waters',exact:true}).press('Enter');
   const plan=edition.getByRole('button',{name:'Plan shortlist (2)'});
   await plan.press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Foz do Iguaçu');
   assert.equal(await page.locator('[data-shortlist-row="29-9"]').getAttribute('data-shortlist-state'),'other-hub');
   await page.goBack();
   assert.ok(await plan.evaluate(e=>document.activeElement===e));
   const coverage=await page.evaluate(()=>cBy('29').places.filter(p=>atlasPhoto(cBy('29'),p)?.place===p.id).length);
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
 console.log('Brazil 10/10: exact photographs, credit, viewer and separate-city shortlist verified');
})().catch(err=>{console.error(err);process.exitCode=1});
