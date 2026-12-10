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
   const index=page.locator('#homeEditionIndex'),archive=index.locator('details'),summary=archive.locator('summary');
   const editions=await page.evaluate(()=>Object.entries(ATLAS_COUNTRY_EDITIONS).sort((a,b)=>+b[1].number-+a[1].number).map(([id,e])=>({id,name:cBy(id).name,lead:e.scenes[0][0]})));
   assert.ok(editions.length>=19);
   assert.equal(await index.locator('.home-editions-count b').innerText(),String(editions.length));
   assert.deepEqual(await index.locator('[aria-label="Latest photo editions"] strong').allTextContents(),editions.slice(0,3).map(e=>e.name));
   assert.deepEqual(await index.locator('[data-edition-country]').evaluateAll(els=>els.map(e=>e.dataset.editionCountry)),editions.map(e=>e.id));
   assert.equal(await index.locator('img:not([src])').count(),editions.length);
   assert.equal(await archive.evaluate(e=>e.open),false);
   const [newest]=editions;
   const latest=index.getByRole('button',{name:'Open the '+newest.name+' photo edition',exact:true});
   const jump=async (button,hash)=>{
    await button.scrollIntoViewIfNeeded();
    const top=await page.evaluate(()=>scrollY);
    await button.press('Enter');
    assert.ok(page.url().endsWith(hash),page.url());
    assert.ok(await page.locator('#countryAtlasEditionTitle').evaluate(e=>e===document.activeElement));
    await page.goBack();
    assert.ok(await button.evaluate(e=>e===document.activeElement));
    assert.ok(Math.abs((await page.evaluate(()=>scrollY))-top)<=1);
   };
   await latest.scrollIntoViewIfNeeded();
   const im=latest.locator('img[src]');
   await im.waitFor({state:'attached'});
   assert.equal(await im.getAttribute('data-photo-id'),newest.lead);
   assert.ok(await im.evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
   assert.match(await index.locator('[data-edition-country="'+newest.id+'"] .photo-credit a').first().getAttribute('href'),/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
   if(process.env.ATLAS_SCREENSHOTS)await index.screenshot({path:'/tmp/atlas-home-editions-'+width+'.png'});
   await jump(latest,'#/country/'+newest.id);
   assert.equal(await archive.evaluate(e=>e.open),false);
   await summary.press('Enter');
   assert.equal(await archive.evaluate(e=>e.open),true);
   assert.equal(await archive.getByRole('button').count(),editions.length-3);
   await jump(archive.getByRole('button',{name:'Open the Portugal photo edition',exact:true}),'#/country/21');
   assert.equal(await archive.evaluate(e=>e.open),true);
   await page.getByRole('button',{name:'Use illustrations',exact:true}).click();
   assert.equal(await index.locator('img').count(),0);
   assert.equal(await index.getByText('Atlas illustration, not a photograph.',{exact:true}).count(),editions.length);
   assert.equal(await archive.evaluate(e=>e.open),true);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.deepEqual(errors,[]);
   await context.close();
  }
 }finally{await browser.close()}
 console.log('Home photo editions: all indexed and latest/archived links restore scroll and focus.');
})().catch(err=>{console.error(err);process.exitCode=1});
