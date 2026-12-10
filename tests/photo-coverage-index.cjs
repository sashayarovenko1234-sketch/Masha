const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url,{waitUntil:'domcontentloaded'});
   const index=page.locator('#homePhotoCoverage'),summary=index.locator('summary');
   const expected=await page.evaluate(()=>{
    const ids=new Set(ATLAS_PHOTOS.map(photo=>photo.place)),unpictured=places.filter(p=>!ids.has(p.id));
    return {count:places.length-unpictured.length,total:places.length,gaps:unpictured.map(p=>p.id),countries:DATA.length};
   });
   assert.equal(await index.evaluate(e=>e.open),false);
   assert.equal(await index.locator('.photo-coverage-tally b').innerText(),`${expected.count} / ${expected.total}`);
   await summary.press('Enter');
   assert.equal(await index.evaluate(e=>e.open),true);
   assert.equal(await index.locator('meter').getAttribute('value'),String(expected.count));
   assert.equal(await index.locator('[data-coverage-country]').count(),expected.countries);
   assert.deepEqual((await index.locator('[data-coverage-place]').evaluateAll(els=>els.map(e=>e.dataset.coveragePlace))).sort(),expected.gaps.sort());
   const country=index.locator('[data-coverage-country="11"]');
   assert.match(await country.innerText(),/Georgia\s+10 \/ 10/);
   await country.scrollIntoViewIfNeeded();
   const top=await page.evaluate(()=>scrollY);
   await country.press('Enter');assert.ok(page.url().endsWith('#/country/11'));await page.goBack();
   assert.ok(await country.evaluate(e=>e===document.activeElement));
   assert.equal(await index.evaluate(e=>e.open),true);
   assert.ok(Math.abs((await page.evaluate(()=>scrollY))-top)<=1);
   const gap=index.locator('[data-coverage-place="14-8"]');
   await gap.press('Enter');assert.ok(page.url().endsWith('#/place/14-8'));
   assert.equal(await page.locator('.place-hero img').count(),0);
   await page.goBack();
   assert.ok(await gap.evaluate(e=>e===document.activeElement));
   assert.equal(await index.evaluate(e=>e.open),true);
   await page.getByRole('button',{name:'Use illustrations',exact:true}).click();
   assert.equal(await index.evaluate(e=>e.open),true);
   assert.equal(await index.locator('meter').getAttribute('value'),String(expected.count));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.deepEqual(errors,[]);
   if(process.env.ATLAS_SCREENSHOTS){
    await summary.scrollIntoViewIfNeeded();
    const box=await index.boundingBox();
    await page.screenshot({path:'/tmp/atlas-photo-index-'+width+'.png',clip:{x:box.x,y:Math.max(box.y,0),width:box.width,height:Math.min(height-110,box.height)}});
   }
   await context.close();
  }
 }finally{await browser.close()}
 console.log('Photo index: exact catalog counts, missing place links, keyboard and history restoration checked.');
})().catch(err=>{console.error(err);process.exitCode=1});
