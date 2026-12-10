const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,568],[844,390]]){
   const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'}),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/place/1-0');
   await page.evaluate(()=>{
    let native=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
     if(window.blockAtlasSave&&['atlas.saved','atlas.tripShortlist'].includes(key))throw new Error('test refused write');
     return native.call(this,key,value);
    };
    window.blockAtlasSave=true;
   });
   const heart=page.locator('.place-hero .atlas-bookmark');
   const notice=page.locator('#atlasSaveNotice');
   await heart.press('Enter');
   assert.equal(await heart.getAttribute('aria-pressed'),'false');
   assert.match(await notice.textContent(),/Bookmark not saved/);
   assert.equal(await page.evaluate(()=>localStorage.getItem('atlas.saved')),null);
   assert.ok(await notice.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>80&&r.bottom<=innerHeight&&r.left>=0;}));
   await page.getByRole('button',{name:/full photograph/i}).first().press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   const save=viewer.locator('#viewerSaveStop'),error=viewer.locator('#viewerStopStatus');
   await save.press('Enter');
   assert.equal(await save.getAttribute('aria-pressed'),'false');
   assert.match(await error.textContent(),/Stop not saved/);
   assert.ok(await error.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>80&&r.bottom<=innerHeight&&r.left>=0;}));
   assert.ok(await save.evaluate(el=>el===document.activeElement));
   if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas576-error-'+width+'.png'});
   await page.evaluate(()=>{window.blockAtlasSave=false;});
   await save.press('Enter');
   assert.equal(await save.getAttribute('aria-pressed'),'true');
   assert.match(await error.textContent(),/added to the Russia shortlist/);
   assert.ok(await error.evaluate(el=>el.getBoundingClientRect().width<=1));
   await page.keyboard.press('Escape');
   await heart.press('Enter');
   assert.equal(await heart.getAttribute('aria-pressed'),'true');
   assert.equal(await notice.textContent(),'');
   await page.evaluate(()=>{window.blockAtlasSave=true;});
   await heart.press('Enter');
   assert.equal(await heart.getAttribute('aria-pressed'),'true','failed removal must not flip state');
   assert.match(await notice.textContent(),/Bookmark not removed/);
   await page.reload();
   assert.equal(await heart.getAttribute('aria-pressed'),'true');
   assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('atlas.tripShortlist'))),['1-0']);
   await page.goto(url+'#/planner/1');
   await page.getByRole('button',{name:'Save itinerary',exact:true}).press('Enter');
   await page.goto(url+'#/collection');
   const tiles=page.locator('.collection-totals button');
   assert.deepEqual(await tiles.locator('strong').allTextContents(),['1','1','1']);
   for(const [ix,id] of ['collectionShortlistTitle','collectionTripsTitle','collectionBookmarksTitle'].entries()){
    await tiles.nth(ix).press('Enter');
    const target=page.locator('#'+id);
    assert.ok(await target.evaluate(el=>document.activeElement===el));
    assert.ok(await target.evaluate(el=>innerWidth>1000||el.getBoundingClientRect().top>=document.querySelector('body > header').getBoundingClientRect().bottom-1));
   }
   assert.match(await page.locator('.collection-bookmarks-head p').textContent(),/0 guides · 1 place/);
   if(process.env.ATLAS_SCREENSHOTS){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'/tmp/atlas576-collection-'+width+'.png'});}
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.deepEqual(errors,[]);
   console.log(width+'px: refused saves and removal, visual feedback, retry, persisted state and collection jumps passed');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
