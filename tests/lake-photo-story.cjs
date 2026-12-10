const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(url+'#/place/0-8');
   const cover=page.locator('.place-hero img'),story=page.locator('.atlas-place-story');
   assert.equal(await cover.getAttribute('data-photo-id'),'0-8');
   assert.equal(await cover.getAttribute('data-photo-asset'),null);
   assert.match(await cover.getAttribute('alt'),/Mount Fuji from Lake Kawaguchi/);
   assert.equal(await story.getByRole('heading',{name:'One shoreline, three seasons.'}).count(),1);
   const assetIDs=['0-8-spring','0-8-autumn','0-8-winter'];
   assert.deepEqual(await story.locator('[data-story-asset]').evaluateAll(els=>els.map(e=>e.dataset.storyAsset)),assetIDs);
   await page.getByRole('button',{name:'04 Photo story'}).press('Enter');
   assert.ok(await story.locator('h2').evaluate(e=>e===document.activeElement));
   const urls=[];
   for(const id of assetIDs){
    const card=story.locator('[data-story-asset="'+id+'"]'),image=card.locator('img');
    await image.scrollIntoViewIfNeeded();
    await card.locator('img[src]').waitFor({state:'attached'});
    urls.push(await image.getAttribute('src'));
    assert.ok(await image.evaluate(async e=>{await e.decode();return e.naturalWidth>=450}));
    assert.equal(await image.getAttribute('data-photo-asset'),id);
    assert.equal(await image.getAttribute('data-photo-id'),'0-8');
    assert.match(await card.locator('.photo-credit a').first().getAttribute('href'),/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
   }
   assert.equal(new Set(urls).size,3);
   if(process.env.ATLAS_SCREENSHOTS)await story.screenshot({path:'/tmp/atlas-566-story-'+width+'.png'});
   const spring=story.getByRole('button',{name:'View photograph: Cherry blossoms across Lake Kawaguchi'});
   await spring.press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await viewer.locator('.viewer-count').innerText(),'2 / 4');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-asset'),'0-8-spring');
   await page.keyboard.press('ArrowRight');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-asset'),'0-8-autumn');
   assert.equal(await viewer.locator('.viewer-count').innerText(),'3 / 4');
   assert.ok(!await page.locator('#viewerGuide').isVisible());
   await viewer.getByRole('button',{name:'Next photograph'}).press('Enter');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-asset'),'0-8-winter');
   await viewer.getByRole('button',{name:'Next photograph'}).press('Enter');
   assert.equal(await viewer.locator('.viewer-count').innerText(),'1 / 4');
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-asset'),null);
   await page.keyboard.press('Escape');
   assert.ok(await spring.evaluate(e=>e===document.activeElement));
   const plan=story.getByRole('button',{name:'Plan for November'});
   const lake=await page.evaluate(()=>placeBy('0-8'));
   await plan.press('Enter');await page.waitForURL(/#\/planner\/0$/);
   assert.equal(await page.locator('#planMonth').inputValue(),'11');
   assert.equal(await page.locator('#hub').inputValue(),lake.city);
   assert.equal(await page.locator('#planAnchor').inputValue(),lake.id);
   await page.goBack();
   assert.ok(await plan.evaluate(e=>e===document.activeElement));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.deepEqual(await page.evaluate(()=>galleryIndices('','').flatMap(i=>ATLAS_PHOTOS[i].asset?[i]:[])),[]);
   assert.equal(await page.evaluate(()=>new Set(ATLAS_PHOTOS.map(p=>p.place)).size),395);
   assert.deepEqual(errors,[]);
   console.log(width+'px: three distinct source photos, scoped viewer, month, anchor and keyboard focus passed');
   await context.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
