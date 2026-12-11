const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
async function focusedInView(page,locator,hint){
 const result=await locator.evaluate(el=>{
  const r=el.getBoundingClientRect(),h=document.querySelector('body > header').getBoundingClientRect(),f=document.querySelector('#mobileNav').getBoundingClientRect();
  const top=h.right>r.left&&h.left<r.right?Math.max(h.bottom,0):0;
  const bottom=f.height?Math.min(innerHeight,f.top):innerHeight;
  return {focus:el===document.activeElement,visible:r.top>=top&&r.bottom<=bottom,top:r.top,bar:top,bottom:r.bottom,limit:bottom};
 });
 assert.ok(result.focus&&result.visible,hint+': '+JSON.stringify(result));
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1100,710],[900,710],[390,844],[320,640],[844,390],[1366,768],[1920,1080]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}), faults=[];
   page.on('pageerror',err=>faults.push(String(err)));
   await page.goto(url+'#/collection');
   await page.evaluate(()=>localStorage.setItem('atlas.tripShortlist',JSON.stringify(['0-1','1-2','0-5'])));
   await page.reload();
   const totals=page.locator('.collection-totals');
   const jump=async(id)=>{
    const from=totals.locator('[aria-controls="'+id+'"]');
    if(width===390)await from.click();else await from.press('Enter');
    await focusedInView(page,page.locator('#'+id),width+' '+id);
   };
   await jump('collectionShortlistTitle');
   assert.equal(await page.locator('#collectionShortlistTitle + p').count()>0,true);
   const back=async(section)=>{
    await page.locator(section).getByRole('button',{name:'Collection overview'}).press('Enter');
    await focusedInView(page,page.locator('#collectionTitle'),width+' overview');
   };
   await back('.collection-shortlist-head');
   await jump('collectionBookmarksTitle');
   await back('.collection-bookmarks-head');
   await jump('collectionTripsTitle');
   await back('.collection-trips-head');
   await page.locator('#collectionExplore').press('Enter');
   await page.waitForURL(/#\/explore/);
   await page.goBack();
   await page.waitForURL(/#\/collection/);
   assert.ok(await page.locator('#collectionExplore').evaluate(el=>el===document.activeElement),'Back restores Explore button');
   assert.deepEqual(await page.locator('[data-shortlist-board="0"] [data-board-stop]').evaluateAll(els=>els.map(e=>e.dataset.boardStop)),['0-1','0-5']);
   assert.equal(await page.locator('.collection-overview-photo img').count(),1);
   const img=page.locator('.collection-overview-photo img');
   assert.ok(await img.evaluate(async el=>{await el.decode();return el.naturalWidth>0}));
   await back('.collection-bookmarks-head');
   if(process.env.ATLAS_SCREENSHOTS&&[320,1100,1366].includes(width))await page.screenshot({path:'/tmp/collection-overview-'+width+'.png'});
   await page.evaluate(()=>{
    localStorage.setItem('atlas.saved',JSON.stringify(['0-5','1-2']));
    localStorage.setItem('atlas.savedPlan.21',JSON.stringify({country:'21',fields:{days:'9',people:'2',hub:'Lisbon'}}));
   });
   await page.reload();
   assert.deepEqual(await totals.locator('strong').allTextContents(),['3','1','2']);
   await jump('collectionTripsTitle');
   assert.match(await page.locator('[data-collection-trip="21"]').innerText(),/9 days/);
   await jump('collectionBookmarksTitle');
   const country=page.locator('#collectionCountry');
   await country.selectOption('1');
   await focusedInView(page,country,width+' bookmark country filter');
   assert.equal(await page.locator('.collection-postcard').count(),1);
   const guide=page.locator('[data-saved-trip-focus="bookmark-guide-1-2"]');
   await guide.press('Enter');
   await page.waitForURL(/#\/place\/1-2$/);
   await page.goBack();
   assert.equal(await country.inputValue(),'1');
   await focusedInView(page,guide,width+' bookmark guide Back');
   if(width===1100){
    await page.evaluate(()=>localStorage.setItem('atlas.photos','off'));
    await page.reload();
    assert.equal(await page.locator('.collection-overview-photo').count(),0);
    await jump('collectionShortlistTitle');
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal document overflow');
   assert.ok(await totals.locator("button > span").evaluateAll(els=>els.every(el=>el.scrollWidth<=el.clientWidth+1)),"Collection tile labels do not overflow");
   assert.deepEqual(faults,[]);
   console.log(width+'px: shelf jumps, truthful empty states, overview photo and return passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
