const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url,{waitUntil:'domcontentloaded'});
   const g=page.locator('#atlasGallery'),scope=g.getByRole('group',{name:'Filter postcards by interest'}),themes=g.locator('[data-gallery-theme]');
   assert.equal(await themes.count(),8);
   await themes.filter({hasText:'Beaches'}).press('Enter');
   assert.equal(await g.locator('[data-gallery-theme="beaches"]').getAttribute('aria-pressed'),'true');
   const coast=await page.evaluate(()=>ATLAS_PHOTOS.filter(p=>placeBy(p.place)?.category==='beaches').map(p=>p.place));
   assert.ok(coast.includes('17-1')&&coast.includes('29-3')&&coast.includes('30-1'));
   assert.deepEqual(await g.locator('.gallery-thumb').evaluateAll(thumbs=>thumbs.map(t=>t.dataset.photoId)),coast);
   const regionalCoast=await page.evaluate(()=>ATLAS_PHOTOS.filter(p=>cBy(p.country).region==='South America'&&placeBy(p.place)?.category==='beaches').map(p=>p.place));
   await g.getByRole('button',{name:`South America, ${regionalCoast.length} ${regionalCoast.length===1?'postcard':'postcards'}`,exact:true}).press('Enter');
   assert.equal(await g.locator('.gallery-thumb').count(),regionalCoast.length);
   assert.match(await g.locator('.gallery-photo').getAttribute('alt'),/^Ipanema Beach/);
   await g.getByRole('button',{name:'Photo grid',exact:true}).press('Enter');
   const cards=g.locator('.gallery-grid-card'),card=g.locator('.gallery-grid-card[data-photo-id="29-3"]'),guide=g.getByRole('link',{name:/Ipanema place guide/});
   assert.equal(await cards.count(),regionalCoast.length);
   await card.press('Enter');
   const dialog=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await dialog.locator('.viewer-count').innerText(),`1 / ${regionalCoast.length}`);
   assert.equal(await dialog.getByRole('button',{name:'Next photograph',exact:true}).count(),Number(regionalCoast.length>1));
   await page.keyboard.press('Escape');
   assert.equal(await card.evaluate(el=>document.activeElement===el),true);
   await guide.press('Enter');
   await page.waitForURL(/#\/place\/29-3$/);
   await page.goBack();
   assert.equal(await guide.evaluate(el=>document.activeElement===el),true);
   assert.equal(await g.getByRole('button',{name:'Photo grid',exact:true}).getAttribute('aria-pressed'),'true');
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await guide.count(),1);
   await scope.getByRole('button',{name:/^Nightlife, /}).press('Enter');
   const regionalNightlife=await page.evaluate(()=>ATLAS_PHOTOS.filter(p=>cBy(p.country).region==='South America'&&placeBy(p.place)?.category==='nightlife').map(p=>p.place));
   assert.deepEqual(await g.locator('.gallery-grid-card').evaluateAll(cards=>cards.map(c=>c.dataset.photoId)),regionalNightlife);
   await g.getByRole('button',{name:/^All regions, /}).press('Enter');
   await scope.getByRole('button',{name:/^Nightlife, /}).press('Enter');
   const nightlife=await page.evaluate(()=>ATLAS_PHOTOS.filter(p=>placeBy(p.place)?.category==='nightlife').map(p=>p.place));
   assert.ok(nightlife.includes('0-3'));
   assert.deepEqual(await g.locator('.gallery-grid-card').evaluateAll(cards=>cards.map(c=>c.dataset.photoId)),nightlife);
   await scope.getByRole('button',{name:/^All interests, /}).press('Enter');
   assert.equal(await g.locator('.gallery-grid-card').count(),await page.evaluate(()=>galleryIndices('','').length));
   if(process.env.ATLAS_SCREENSHOTS){
    await scope.scrollIntoViewIfNeeded();
    await page.screenshot({path:'/tmp/atlas-gallery-themes-'+width+'.png'});
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.deepEqual(errors,[]);
   console.log(width+'px: catalog-backed interest filters, filmstrip/grid, scoped viewer, guide/back and reload passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
