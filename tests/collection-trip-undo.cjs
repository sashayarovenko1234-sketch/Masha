const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const focusVisible=el=>{
 const r=el.getBoundingClientRect();
 const chrome=[...document.querySelectorAll('body > header, #mobileNav')].map(e=>e.getBoundingClientRect()).filter(b=>b.height&&b.right>r.left&&b.left<r.right);
 return document.activeElement===el&&r.top>=0&&r.bottom<=innerHeight+1&&chrome.every(b=>r.bottom<=b.top+1||r.top>=b.bottom-1);
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[320,640],[390,844],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'}), errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.goto(url+'#/planner/21',{waitUntil:'domcontentloaded'});
  await page.locator('#saveItinerary').click();
  await page.locator('#savedTripCollection').click();
  await page.waitForURL(/#\/collection$/);
  const card=page.locator('[data-collection-trip="21"]'),remove=page.getByRole('button',{name:'Remove trip in Portugal'}),resume=page.getByRole('button',{name:'Resume trip in Portugal'}),undo=page.getByRole('button',{name:'Undo removal'}),status=page.locator('#collectionTripStatus');
  await remove.click();
  assert.equal(await card.count(),0);
  assert.ok(await undo.evaluate(focusVisible), width+'px: Undo must be focused and unobscured after deleting the last card');
  assert.match(await status.innerText(),/Portugal trip removed/);
  if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas-undo-'+width+'.png'});
  await undo.press('Enter');
  assert.equal(await card.count(),1);
  assert.ok(await resume.evaluate(focusVisible),width+'px: restored card must receive visible focus');
  if(width===320){
   await page.evaluate(()=>localStorage.setItem('atlas.savedPlan.2',JSON.stringify({country:'2',fields:{days:'5',people:'2',hub:'Bangkok'}})));
   await page.reload();
   const other=page.locator('[data-collection-trip="2"]');
   assert.equal(await other.count(),1);
   await page.evaluate(()=>{window.realRemove=Storage.prototype.removeItem;Storage.prototype.removeItem=function(key){if(key==='atlas.savedPlan.21')throw new Error('test remove unavailable');return window.realRemove.call(this,key);};});
   await remove.click();
   assert.equal(await card.count(),1);
   assert.match(await card.locator('[role=status]').innerText(),/could not remove/);
   await page.evaluate(()=>{Storage.prototype.removeItem=window.realRemove;});
   await remove.click();
   assert.ok(await undo.evaluate(focusVisible));
   assert.equal(await other.count(),1);
   await page.evaluate(()=>{window.realSet=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='atlas.savedPlan.21')throw new Error('test restore unavailable');return window.realSet.call(this,key,value);};});
   await undo.click();
   assert.match(await status.innerText(),/could not restore/);
   assert.ok(await undo.evaluate(focusVisible));
   assert.equal(await card.count(),0);
   await page.evaluate(()=>{Storage.prototype.setItem=window.realSet;localStorage.setItem('atlas.savedPlan.21',JSON.stringify({country:'21',fields:{days:'9',people:'2',hub:'Lisbon'}}));});
   await undo.click();
   assert.match(await status.innerText(),/already saved/);
   assert.match(await card.innerText(),/9 days/);
   assert.ok(await resume.evaluate(focusVisible));
  }
  assert.deepEqual(errors,[]);
  console.log(width+'×'+height+': visible undo/resume, last-card flow'+(width===320?', multiple cards, storage failure, conflict':'')+' passed');
  await page.close();
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
