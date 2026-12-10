const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844],[375,667]]){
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
   assert.equal(await index.locator('#photoCoverageResults img').count(),0,'closed index mounts no covers');
   assert.equal(await index.locator('.photo-coverage-tally b').innerText(),`${expected.count} / ${expected.total}`);
   await summary.press('Enter');
   assert.equal(await index.evaluate(e=>e.open),true);
   assert.equal(await index.locator('meter').getAttribute('value'),String(expected.count));
   const cards=index.locator('[data-coverage-country]');
   await cards.first().waitFor({state:'visible'});
   assert.equal(await cards.count(),6);
   assert.match(await index.locator('.photo-shelf-status').innerText(),new RegExp('of '+expected.countries+'$'));
   const first=await cards.first().getAttribute('data-coverage-country');
   const next=index.getByRole('button',{name:'Next'});
   await next.press('Enter');
   assert.notEqual(await cards.first().getAttribute('data-coverage-country'),first);
   assert.match(await index.locator('.photo-shelf-status').innerText(),/Countries 7–12/);
   assert.ok(await index.locator('#photoCoverageShelfTitle').evaluate(e=>e===document.activeElement));
   const pageTwo=cards.first(),pageTwoId=await pageTwo.getAttribute('data-coverage-country');
   await pageTwo.press('Enter');assert.ok(page.url().endsWith('#/country/'+pageTwoId));
   await page.goBack();
   assert.ok(await pageTwo.evaluate(e=>e===document.activeElement));
   assert.match(await index.locator('.photo-shelf-status').innerText(),/Countries 7–12/);
   const query=index.getByRole('searchbox',{name:'Country, city or place'});
   const scope=index.getByRole('combobox',{name:'Photo coverage'});
   const region=index.getByRole('combobox',{name:'Region'});
   await scope.selectOption('gaps');
   assert.equal(await cards.count(),await page.evaluate(()=>photoCoverageRows().filter(x=>x.missing.length).length));
   const marketRegion=await page.evaluate(()=>cBy('14').region);
   const regionalGaps=await page.evaluate(r=>photoCoverageRows().filter(x=>x.missing.length&&x.country.region===r).map(x=>x.country.id),marketRegion);
   await region.selectOption(marketRegion);
   assert.deepEqual(await cards.evaluateAll(els=>els.map(e=>e.dataset.coverageCountry)),regionalGaps);
   assert.equal(await index.locator('[data-coverage-country="14"]').count(),1);
   await query.fill('No such place zzz');
   assert.equal(await cards.count(),0);
   assert.match(await index.locator('.photo-shelf-status').innerText(),/No countries match/);
   await index.getByRole('button',{name:'Clear filters'}).press('Enter');
   assert.ok(await query.evaluate(e=>e===document.activeElement));
   await query.fill('Louvre Abu Dhabi');
   assert.equal(await cards.count(),1);
   const matchingPlace=index.locator('[data-coverage-match="14-8"]');
   assert.ok(await matchingPlace.isVisible());
   await matchingPlace.press('Enter');assert.ok(page.url().endsWith('#/place/14-8'));
   await page.goBack();
   assert.equal(await query.inputValue(),'Louvre Abu Dhabi');
   assert.ok(await matchingPlace.evaluate(e=>e===document.activeElement));
   await query.fill('Geórgia');
   assert.equal(await cards.count(),1);
   assert.deepEqual((await index.locator('[data-coverage-place]').evaluateAll(els=>els.map(e=>e.dataset.coveragePlace))).sort(),expected.gaps.sort());
   const country=index.locator('[data-coverage-country="11"]');
   assert.match(await country.innerText(),/Georgia\s+10 \/ 10/);
   await country.scrollIntoViewIfNeeded();
   const photo=country.locator('img[src]');await photo.waitFor({state:'attached'});
   assert.ok(await photo.evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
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
   if(process.env.ATLAS_SCREENSHOTS){
    const shelf=index.locator('.photo-shelf');
    await shelf.screenshot({path:'/tmp/atlas-565-shelf-'+width+'.png'});
   }
   await page.getByRole('button',{name:'Use illustrations',exact:true}).click();
   assert.equal(await index.evaluate(e=>e.open),true);
   assert.equal(await index.locator('meter').getAttribute('value'),String(expected.count));
   assert.equal(await query.inputValue(),'Geórgia');
   assert.equal(await index.locator('#photoCoverageResults img').count(),0);
   assert.ok(await index.getByText('Atlas illustration, not a photograph.').isVisible());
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
 console.log('Photo index: exact counts, lazy covers, search, region/status, pagination, links, focus and visual mode checked.');
})().catch(err=>{console.error(err);process.exitCode=1});
