const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,568]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  await page.goto(url+'#/collection',{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>localStorage.setItem('atlas.tripShortlist',JSON.stringify(['0-1','1-2','0-5'])));
  await page.reload({waitUntil:'domcontentloaded'});
  const heading=page.locator('#collectionShortlistTitle'),japan=page.locator('[data-shortlist-board="0"]'),russia=page.locator('[data-shortlist-board="1"]');
  assert.match(await heading.innerText(),/Trip shortlists/);
  const items=()=>japan.locator('[data-board-stop]').evaluateAll(x=>x.map(e=>e.dataset.boardStop));
  assert.deepEqual(await items(),['0-1','0-5']);
  assert.deepEqual(await russia.locator('[data-board-stop]').evaluateAll(x=>x.map(e=>e.dataset.boardStop)),['1-2']);
  const initialCity=await page.evaluate(()=>placeBy('0-1').city);
  const nextCity=await page.evaluate(()=>placeBy('0-5').city);
  assert.notEqual(initialCity,nextCity);
  assert.match(await japan.locator('.collection-board-label').textContent(),new RegExp(initialCity+' start'));
  const selectedStop=japan.locator('[data-board-stop="0-5"]');
  await selectedStop.getByRole('button',{name:/the first stop/}).press('Enter');
  const stopGuide=selectedStop.locator('.shortlist-collection-guide');
  assert.deepEqual(await items(),['0-5','0-1']);
  assert.ok(await stopGuide.evaluate(e=>document.activeElement===e));
  assert.match(await japan.locator('.collection-board-label').textContent(),new RegExp(nextCity+' start'));
  assert.equal(await japan.locator('.collection-board-image img').getAttribute('data-photo-id'),'0-5');
  const credits=japan.getByText('Photo credits (2)',{exact:true});
  await credits.press('Enter');
  assert.equal(await japan.locator('.collection-board-credits a[href^="https://commons.wikimedia.org/wiki/File:"]').count(),2);
  await credits.press('Enter');
  for(const img of await japan.locator('img').all()){
   await img.scrollIntoViewIfNeeded();
   assert.ok(await img.evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.ok(await japan.locator('.collection-board-stop-actions button').evaluateAll(els=>els.every(el=>el.getBoundingClientRect().height>=44)));
  if(process.env.ATLAS_SCREENSHOTS)await japan.screenshot({path:'/tmp/atlas568-'+width+'.png'});
  await stopGuide.press('Enter');
  await page.waitForURL(/#\/place\/0-5$/);
  await page.goBack();
  assert.ok(await stopGuide.evaluate(e=>document.activeElement===e));
  const plan=japan.getByRole('button',{name:'Plan shortlist (2)'});
  await plan.press('Enter');
  await page.waitForURL(/#\/planner\/0$/);
  assert.equal(await page.locator('#hub').inputValue(),nextCity);
  assert.deepEqual(await page.locator('[data-shortlist-row]').evaluateAll(els=>els.map(e=>e.dataset.shortlistRow)),['0-5','0-1']);
  await page.goBack();
  assert.ok(await plan.evaluate(el=>document.activeElement===el));
  const remove=selectedStop.locator('[data-shortlist-id="0-5"]');
  await remove.press('Enter');
  const remainingPlan=japan.getByRole('button',{name:'Plan shortlist (1)'});
  assert.ok(await remainingPlan.evaluate(el=>document.activeElement===el));
  await page.reload({waitUntil:'domcontentloaded'});
  assert.deepEqual(await items(),['0-1']);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('atlas.tripShortlist'))),['0-1','1-2']);
  assert.deepEqual(faults,[]);
  await page.close();
  console.log(width+'×'+height+': photos, stop ordering, base city, removal and Back verified');
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
