const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const ids=Array.from({length:10},(_,i)=>'5-'+i);
const editionOrder=['5-7','5-8','5-1','5-0','5-2','5-6','5-3','5-4','5-5','5-9'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/country/5',{waitUntil:'domcontentloaded'});
   const cover=page.locator('.country-hero img');
   assert.equal(await cover.getAttribute('data-photo-id'),'5-1');
   await page.getByRole('button',{name:'Photo edition ↓'}).press('Enter');
   const title=page.locator('#countryAtlasEditionTitle');
   assert.match(await title.innerText(),/China, from the pillars of Zhangjiajie to Shanghai’s waterfront/);
   assert.ok(await title.evaluate(e=>document.activeElement===e));
   const edition=page.locator('#countryAtlasEdition');
   assert.deepEqual(await edition.locator('img').evaluateAll(img=>img.map(e=>e.dataset.photoId)),editionOrder);
   const lead=edition.locator('[data-edition-place="5-7"]');
   const photo=lead.getByRole('button',{name:/View photograph/});
   if(process.env.ATLAS_SCREENSHOTS){
    await photo.scrollIntoViewIfNeeded();
    await photo.locator('img[src]').waitFor({state:'attached'});
    await photo.locator('img').evaluate(e=>e.decode());
    await lead.screenshot({path:'/tmp/atlas-china-'+width+'.png'});
   }
   await photo.press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'5-7');
   await viewer.getByRole('button',{name:'Next photograph'}).press('Enter');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'5-8');
   await page.keyboard.press('Escape');
   assert.ok(await photo.evaluate(e=>document.activeElement===e));
   assert.match(await lead.innerText(),/Forested pillars/);
   assert.match(await lead.locator('.country-edition-credit').innerText(),/xiquinhosilva.*CC BY 2.0/);
   const garden=edition.locator('[data-edition-place="5-4"]');
   assert.match(await garden.innerText(),/Exquisite Jade Rock/);
   const museum=edition.locator('[data-edition-place="5-6"]');
   assert.match(await museum.innerText(),/rows of Terracotta Warriors/);
   assert.equal(await museum.getByRole('link',{name:'Museum visitor information'}).getAttribute('href'),'https://www.bmy.com.cn/jingtai/bmyweb/ticketing.html');
   const other=edition.locator('[data-edition-place="5-8"]');
   await lead.getByRole('button',{name:'Shortlist Zhangjiajie National Forest Park',exact:true}).press('Enter');
   await other.getByRole('button',{name:'Shortlist Li River',exact:true}).press('Enter');
   const plan=edition.getByRole('button',{name:'Plan shortlist (2)'});
   await plan.press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Zhangjiajie');
   assert.equal(await page.locator('[data-shortlist-row="5-8"]').getAttribute('data-shortlist-state'),'other-hub');
   await page.goBack();
   assert.ok(await plan.evaluate(e=>document.activeElement===e));
   const coverage=await page.evaluate(()=>cBy('5').places.filter(p=>atlasPhoto(cBy('5'),p)?.place===p.id).length);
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
 console.log('China 10/10: exact photographs, credit, viewer and separate-city shortlist verified');
})().catch(err=>{console.error(err);process.exitCode=1});
