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
   const root=page.locator('#homeChapters'),spread=root.locator('[data-active-home-chapter]');
   await page.goto(url,{waitUntil:'load'});
   assert.deepEqual(await page.locator('.home-photo-deck img').evaluateAll(img=>img.map(x=>x.dataset.photoId)),['25-5','0-5','22-3']);
   assert.match(await page.locator('#app h1').innerText(),/The world is closer\s+than you think/);
   assert.equal(await spread.getAttribute('data-active-home-chapter'),'nature');
   assert.equal(await root.getByRole('button',{name:/Life by the water/}).getAttribute('aria-pressed'),'false');
   const coast=root.getByRole('button',{name:/Life by the water/});
   await coast.press('Enter');
   assert.equal(await coast.getAttribute('aria-pressed'),'true');
   assert.deepEqual(await root.locator('.home-chapter-card img').evaluateAll(img=>img.map(x=>x.dataset.photoId)),['29-3','30-1']);
   const guide=root.getByRole('button',{name:'Open guide: Bondi Beach, Australia',exact:true});
   await guide.scrollIntoViewIfNeeded();
   assert.ok(await guide.locator('img').evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
   assert.equal(await guide.locator('img').evaluate(e=>getComputedStyle(e).transitionDuration),'0s');
   if(process.env.ATLAS_SCREENSHOTS){
    await root.evaluate(e=>e.scrollIntoView({block:'start'}));
    await page.screenshot({path:'/tmp/atlas-chapters-'+width+'.png'});
   }
   await guide.press('Enter');
   await page.waitForURL(/#\/place\/30-1$/);
   await page.goBack();
   assert.equal(await spread.getAttribute('data-active-home-chapter'),'coast');
   assert.equal(await guide.evaluate(e=>e===document.activeElement),true);
   const browse=root.getByRole('button',{name:'Browse beaches',exact:true});
   await browse.press('Enter');
   assert.equal(await page.locator('#catalogType').inputValue(),'places');
   assert.ok((await page.locator('#results .place-summary').count())>0);
   assert.equal(await page.evaluate(()=>cat),'beaches');
   await page.goBack();
   assert.equal(await browse.evaluate(e=>e===document.activeElement),true);
   const planner=root.getByRole('button',{name:/Find trips by season and budget/});
   await planner.press('Enter');
   assert.equal(await page.locator('#app input[name=interest][value=beaches]').evaluate(e=>e.checked),true);
   assert.deepEqual(await page.evaluate(()=>submittedDiscovery.interests),['beaches']);
   assert.equal(await page.locator('#limit').inputValue(),'120000');
   await page.goBack();
   assert.equal(await planner.evaluate(e=>e===document.activeElement),true);
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await spread.getAttribute('data-active-home-chapter'),'coast');
   await page.getByRole('button',{name:'Use illustrations',exact:true}).press('Enter');
   assert.equal(await root.locator('img').count(),0);
   assert.equal(await root.getByText('Atlas illustration, not a photograph.',{exact:true}).count(),2);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': chapter photos, topic handoff, Back/reload and illustration mode verified');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
