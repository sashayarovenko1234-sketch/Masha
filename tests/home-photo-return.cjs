const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
async function focused(locator){
 const view=await locator.evaluate(e=>{
  const r=e.getBoundingClientRect(),h=document.querySelector('body > header').getBoundingClientRect(),f=document.querySelector('#mobileNav').getBoundingClientRect();
  const top=h.right>r.left&&h.left<r.right?Math.max(h.bottom,0):0,bottom=f.height?f.top:innerHeight;
  return {focus:e===document.activeElement,top,bottom,y:r.top,end:r.bottom};
 });
 assert.ok(view.focus&&view.y>=view.top+2&&view.end<=view.bottom-2,JSON.stringify(view));
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[320,568],[390,844],[600,710],[900,710],[1100,710],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  await page.goto(url+'#/home',{waitUntil:'domcontentloaded'});
  const deck=page.getByRole('region',{name:'Featured destinations'}),details=deck.locator('details');
  const lead=deck.getByRole('button',{name:'Open guide: Geirangerfjord, Norway'});
  assert.equal(await lead.locator('img').getAttribute('fetchpriority'),'high');
  if(width===320){
   const initial=await lead.evaluate(el=>{
    const rect=el.getBoundingClientRect(), cutoff=document.querySelector('#mobileNav').getBoundingClientRect().top||innerHeight;
    return Math.min(cutoff,rect.bottom)-rect.top;
   });
   assert.ok(initial>=105,'the shortest phone viewport should show the lead photo before scrolling: '+initial);
  }
  if(process.env.ATLAS_CAPTURE){
   const images=await deck.locator('img').all();
   for(const img of (width>=1000?images:images.slice(0,1)))await img.evaluate(el=>el.decode());
   await page.screenshot({path:'/tmp/atlas5108-home-'+width+'.png'});
  }
  await details.locator('summary').press('Enter');
  assert.equal(await details.locator('.photo-credit').count(),3);
  assert.ok(await details.evaluate(e=>e.open));
  for(const [id,index] of [['25-5',0],['0-5',1],['22-3',2]]){
   const control=deck.locator('.home-photo-card').nth(index);
   assert.equal(await control.locator('.home-photo-index').textContent(),String(index+1).padStart(2,'0'));
   await control.scrollIntoViewIfNeeded();
   assert.ok(await control.locator('img').evaluate(async img=>{await img.decode();return img.dataset.photoId&&img.naturalWidth>0}));
   // Cover opens on tap as well as by keyboard; keyboard focus must not depend on default click focus.
   if(index===1&&width<=900)await control.click();
   else await control.press('Enter');
   await page.waitForURL(new RegExp('#/place/'+id+'$'));
   await page.goBack();
   await focused(control);
   assert.ok(await details.evaluate(e=>e.open),'cover credits disclosure must survive guide and Back');
  }
  const coverFocus=deck.locator('.home-photo-card').nth(2);
  if(process.env.ATLAS_CAPTURE)await page.screenshot({path:'/tmp/atlas5108-return-'+width+'.png'});
  await page.reload({waitUntil:'domcontentloaded'});
  await focused(coverFocus);
  assert.ok(await details.evaluate(e=>e.open),'the cover photo and credits survive a reload');
  const query=page.locator('#homeQuery');
  await query.fill('  Japan  ');await query.press('Enter');await page.waitForURL(/#\/explore$/);
  assert.equal(await page.locator('#q').inputValue(),'Japan');
  await page.goBack();await focused(query);assert.equal(await query.inputValue(),'  Japan  ');
  assert.ok(await details.evaluate(e=>e.open));
  const shelves=page.locator('#homeEditorial'),japan=shelves.getByRole('button',{name:'Explore Japan',exact:true});
  assert.equal(await japan.evaluate(e=>e.tagName),'BUTTON');
  assert.equal(await shelves.locator('article[role="button"]').count(),0,'editorial card must not wrap bookmarks and credits in another interactive role');
  await japan.scrollIntoViewIfNeeded();await japan.press('Enter');await page.waitForURL(/#\/country\/0$/);await page.goBack();
  await focused(japan);
  await page.locator('#homeMediaToggle').press('Enter');assert.equal(await deck.count(),0);assert.ok(await page.locator('#heroGlobe').count());
  await page.locator('#homeMediaToggle').press('Enter');assert.equal(await deck.locator('img').count(),3);assert.ok(await details.evaluate(e=>e.open));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(faults,[]);
  console.log(width+'×'+height+': cover and editorial links, credits, Back and reload, photo mode');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
