const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const ids=['28-2','0-2','21-2','6-2'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[1366,768],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',offline:!process.env.ATLAS_URL});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url,{waitUntil:'domcontentloaded'});
   const chapter=page.locator('#homeChapters'),market=chapter.getByRole('button',{name:/Market tables/});
   await market.press('Enter');
   assert.equal(await market.getAttribute('aria-pressed'),'true');
   assert.deepEqual(await chapter.locator('.home-chapter-card img').evaluateAll(img=>img.map(x=>x.dataset.photoId)),ids.slice(0,2));
   const first=chapter.locator('.home-chapter-card').first();
   await first.scrollIntoViewIfNeeded();
   const lead=first.locator('img[src]');
   await lead.waitFor({state:'attached'});
   assert.ok(await lead.evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   const guide=first.getByRole('button',{name:/Mercado de Coyoacán/});
   if(process.env.ATLAS_SCREENSHOTS){
    await chapter.locator('.home-chapter-spread').screenshot({path:'/tmp/atlas-market-'+width+'.png'});
   }
   await guide.press('Enter');
   await page.waitForURL(/#\/place\/28-2$/);
   await page.goBack();
   assert.equal(await guide.evaluate(e=>e===document.activeElement),true);
   const browse=chapter.getByRole('button',{name:'Browse food spots'});
   await browse.press('Enter');
   assert.equal(await page.locator('#catalogType').inputValue(),'places');
   assert.equal(await page.evaluate(()=>cat),'food');
   const desk=page.locator('#marketDesk'), cards=desk.locator('[data-market-place]');
   const deskIds=()=>cards.evaluateAll(rows=>rows.map(r=>r.dataset.marketPlace));
   assert.deepEqual(await deskIds(),['28-2','0-2','20-3','21-2','6-2']);
   const filterDrawer=page.locator('#catalogFilterToggle[aria-expanded="false"]');
   if(await filterDrawer.isVisible())await filterDrawer.press('Enter');
   await page.locator('#region').selectOption('Europe');
   assert.deepEqual(await deskIds(),['20-3','21-2']);
   await page.locator('#q').fill('Tokyo');
   assert.equal(await desk.isVisible(),false);
   await page.locator('#q').fill('Lisbon');
   assert.deepEqual(await deskIds(),['21-2']);
   const marketGuide=desk.getByRole('button',{name:'Market guide: Time Out Market'});
   if(process.env.ATLAS_SCREENSHOTS){
    await desk.locator('img').scrollIntoViewIfNeeded();
    await desk.locator('img[src]').waitFor({state:'attached'});
    await desk.screenshot({path:'/tmp/atlas-market-desk-'+width+'.png'});
   }
   await marketGuide.press('Enter');
   assert.match(await page.locator('#fieldAccessTitle').innerText(),/Getting there/);
   assert.match(await page.getByRole('link',{name:/Time Out Market Lisboa · directions/}).getAttribute('href'),/timeout.com/);
   await page.locator('#placePlanAction').press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Lisbon');
   assert.equal(await page.locator('#planAnchor').inputValue(),'21-2');
   assert.equal(await page.locator('#focus').inputValue(),'food');
   await page.goBack();
   await page.goBack();
   assert.equal(await page.locator('#region').inputValue(),'Europe');
   assert.equal(await page.locator('#q').inputValue(),'Lisbon');
   assert.equal(await marketGuide.evaluate(e=>e===document.activeElement),true);
   await page.locator('#q').fill('');
   await page.locator('#region').selectOption('');
   await page.goBack();
   assert.equal(await browse.evaluate(e=>e===document.activeElement),true);
   await chapter.getByRole('button',{name:/Find trips by season and budget/}).press('Enter');
   assert.equal(await chapter.locator('#homeTripInterest').innerText(),'Food');
   await chapter.getByRole('button',{name:'Find destinations'}).press('Enter');
   assert.deepEqual(await page.evaluate(()=>submittedDiscovery.interests),['food']);
   await page.goBack();
   assert.equal(await market.getAttribute('aria-pressed'),'true');
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await market.getAttribute('aria-pressed'),'true');
   const photoIds=await page.evaluate(()=>ATLAS_PHOTOS.filter(p=>placeBy(p.place).category==='food').map(x=>x.place));
   assert.ok([...ids,'20-3'].every(id=>photoIds.includes(id)));
   for(const id of ids){
    await page.goto(url+'#/place/'+id,{waitUntil:'domcontentloaded'});
    const pic=page.locator('.place-hero img[data-photo-id="'+id+'"]');
    assert.ok(await pic.evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
    assert.match(await page.locator('.guide-photo-rail .photo-credit a').first().getAttribute('href'),/^https:\/\/commons\.wikimedia\.org/);
   }
   await page.getByRole('button',{name:'Home',exact:true}).filter({visible:true}).first().press('Enter');
   await market.press('Enter');
   await page.getByRole('button',{name:'Use illustrations',exact:true}).press('Enter');
   assert.equal(await chapter.locator('img').count(),0);
   assert.equal(await chapter.getByText('Atlas illustration, not a photograph.',{exact:true}).count(),2);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': photographed market guides, Food discovery, Back and offline behavior verified');
   await context.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
