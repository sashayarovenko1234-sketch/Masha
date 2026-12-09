const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[1366,768],[390,844],[375,667]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url,{waitUntil:'domcontentloaded'});
   const feature=page.locator('#homeAtlasEdition'),launch=feature.getByRole('button',{name:'Open the Portugal photo edition'});
   assert.deepEqual(await feature.locator('img').evaluateAll(img=>img.map(x=>x.dataset.photoId)),['21-5','21-8']);
   if(url.startsWith('http'))assert.equal(await feature.locator('img[src]').count(),0);
   await launch.press('Enter');
   await page.waitForURL(/#\/country\/21$/);
   const title=page.locator('#countryAtlasEditionTitle');
   assert.equal(await title.evaluate(e=>e===document.activeElement),true);
   assert.ok(await title.evaluate(e=>e.getBoundingClientRect().top>=0&&e.getBoundingClientRect().bottom<innerHeight));
   await page.goBack();
   assert.equal(await launch.evaluate(e=>e===document.activeElement),true);
   await launch.scrollIntoViewIfNeeded();
   if(process.env.ATLAS_SCREENSHOTS){
    await feature.locator('img[src]').first().waitFor({state:'attached'});
    await feature.screenshot({path:'/tmp/atlas-edition-home-'+width+'.png'});
   }
   await launch.press('Enter');
   await page.locator('#app .tabs').getByRole('button',{name:'Seasons',exact:true}).press('Enter');
   assert.equal(await title.count(),0);
   await page.getByRole('button',{name:'Photo edition ↓'}).press('Enter');
   assert.equal(await title.evaluate(e=>e===document.activeElement),true);
   const edition=page.locator('#countryAtlasEdition');
   const scene=id=>edition.locator('[data-edition-place="'+id+'"]');
   assert.match(await edition.getByRole('heading',{level:2}).innerText(),/Portugal, along the Atlantic/);
   assert.deepEqual(await edition.locator('img').evaluateAll(img=>img.map(x=>x.dataset.photoId)),['21-1','21-5','21-6','21-8','21-9']);
   const pena=scene('21-5'),porto=scene('21-6'),madeira=scene('21-9');
   const zoom=locator=>locator.getByRole('button',{name:/View photograph/});
   for(const [id,author,lic] of [
    ['21-5','Sergey Pesterev','CC BY-SA 4.0'],['21-6','Terry Kearney','CC0 1.0'],
    ['21-8','Marta Araújo','CC BY-SA 4.0'],['21-9','Diego Delso','CC BY-SA 4.0']
   ]){
    const card=scene(id),photo=card.locator('img');
    await photo.scrollIntoViewIfNeeded();
    await photo.and(page.locator('img[src]')).waitFor({state:'attached'});
    assert.ok(await photo.evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
    assert.match(await card.locator('.photo-credit').innerText(),new RegExp(author));
    assert.equal(await card.locator('.photo-credit a').last().innerText(),lic);
   }
   assert.match(await pena.getByRole('link',{name:/Check palace tickets/}).getAttribute('href'),/parquesdesintra\.pt/);
   assert.match(await madeira.innerText(),/Plan the island separately/);
   if(process.env.ATLAS_SCREENSHOTS){
    await edition.evaluate(e=>e.scrollIntoView({block:'start'}));
    await page.screenshot({path:'/tmp/atlas-portugal-'+width+'.png'});
   }
   await zoom(pena).press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'21-5');
   await viewer.getByRole('button',{name:'Next photograph'}).press('Enter');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'21-6');
   await page.keyboard.press('Escape');
   assert.equal(await zoom(pena).evaluate(e=>e===document.activeElement),true);
   const guide=pena.getByRole('button',{name:'Explore Pena Palace'});
   await guide.press('Enter');
   await page.waitForURL(/#\/place\/21-5$/);
   await page.goBack();
   assert.equal(await guide.evaluate(e=>e===document.activeElement),true);
   await pena.getByRole('button',{name:'Shortlist Pena Palace'}).press('Enter');
   await porto.getByRole('button',{name:'Shortlist Ribeira'}).press('Enter');
   const plan=edition.getByRole('button',{name:'Plan shortlist (2)'});
   await plan.press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Sintra');
   assert.equal(await page.locator('[data-shortlist-row="21-6"]').getAttribute('data-shortlist-state'),'other-hub');
   await page.goBack();
   assert.equal(await plan.evaluate(e=>e===document.activeElement),true);
   assert.equal(await porto.getByRole('button',{name:'Shortlist Ribeira'}).getAttribute('aria-pressed'),'true');
   await page.evaluate(()=>photoSettings());
   assert.equal(await edition.locator('img').count(),0);
   assert.equal(await edition.getByText('Atlas illustration, not a photograph.',{exact:true}).count(),5);
   assert.equal(await plan.isVisible(),true);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': Portugal photos, credits, viewer, guide/back and separate-hub shortlist verified');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
