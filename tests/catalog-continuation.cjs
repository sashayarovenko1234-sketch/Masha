const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
async function inView(locator){
 const frame=await locator.evaluate(el=>{
  const r=el.getBoundingClientRect(),h=document.querySelector('body > header').getBoundingClientRect(),f=document.querySelector('#mobileNav').getBoundingClientRect();
  const top=h.right>r.left&&h.left<r.right?Math.max(h.bottom,0):0,bottom=f.height?f.top:innerHeight;
  return {top,bottom,y:r.top,end:r.bottom};
 });
 assert.ok(frame.y>=frame.top+2&&frame.end<=frame.bottom-2,JSON.stringify(frame));
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[320,568],[390,844],[600,710],[900,710],[1100,710],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  await page.goto(url+'#/explore',{waitUntil:'domcontentloaded'});
  const more=page.locator('#catalogMore button'), cards=page.locator('#results .catalog-guide-open'),count=page.locator('#count');
  assert.equal(await count.textContent(),'Showing 24 of 40 countries');
  await cards.nth(23).scrollIntoViewIfNeeded();
  const original=await cards.nth(23).elementHandle();
  await more.press('Enter');
  assert.equal(await count.textContent(),'Showing 40 of 40 countries');
  assert.equal(await cards.count(),40);
  assert.equal(await more.count(),0);
  assert.ok(await original.evaluate(el=>el.isConnected),'pagination must retain existing result cards');
  const first=cards.nth(24), marker=page.locator('#catalogBatch-24');
  assert.match(await marker.textContent(),/Countries 25–40 of 40/);
  assert.ok(await first.evaluate(el=>el===document.activeElement));
  await inView(marker);await inView(first);
  const photo=first.locator('xpath=ancestor::article').locator('img.atlas-photo');
  await page.waitForFunction(()=>{const e=document.activeElement.closest('article')?.querySelector('img.atlas-photo');return e?.complete&&e.naturalWidth>0;});
  assert.ok(await photo.count());
  await first.press('Enter');await page.waitForURL(/#\/country\//);await page.goBack();
  assert.ok(await first.evaluate(el=>el===document.activeElement));
  assert.equal(await cards.count(),40);
  await inView(first);
  if(process.env.ATLAS_CAPTURE)await page.screenshot({path:'/tmp/atlas5107-'+width+'.png'});
  await page.getByRole('button',{name:'Back to search',exact:true}).press('Enter');
  const q=page.locator('#q');assert.ok(await q.evaluate(el=>el===document.activeElement));await inView(q);
  if(width<=900)await page.locator('#catalogFilterToggle').press('Enter');
  await page.locator('#catalogType').selectOption('places');
  await page.locator('#catalogMedia').selectOption('photos');
  await page.locator('#region').selectOption('Europe');
  await page.locator('#sort').selectOption('budget');
  await page.locator('#listView').press('Enter');
  const firstIds=await cards.evaluateAll(links=>links.map(x=>x.dataset.catalogResult));
  await more.press('Enter');assert.equal(await cards.count(),48);
  await more.press('Enter');assert.equal(await cards.count(),72);
  assert.equal(await page.locator('#catalogBatch-48').count(),1);
  assert.equal(await page.locator('#catalogBatch-24').count(),1);
  assert.ok(await cards.nth(48).evaluate(el=>el===document.activeElement));
  await inView(page.locator('#catalogBatch-48'));await inView(cards.nth(48));
  assert.deepEqual((await cards.evaluateAll(links=>links.map(x=>x.dataset.catalogResult))).slice(0,24),firstIds);
  await cards.nth(48).press('Enter');await page.waitForURL(/#\/place\//);await page.goBack();
  assert.equal(await cards.count(),72);
  assert.ok(await cards.nth(48).evaluate(el=>el===document.activeElement));
  await inView(cards.nth(48));
  for(const [id,value] of [['region','Europe'],['sort','budget'],['catalogType','places'],['catalogMedia','photos']])assert.equal(await page.locator('#'+id).inputValue(),value);
  assert.equal(await page.locator('#listView').getAttribute('aria-pressed'),'true');
  await q.fill('no matching destination xyz');
  assert.equal(await cards.count(),0);assert.equal(await page.locator('#catalogTail').isVisible(),false);
  assert.equal(await page.locator('.catalog-batch').count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(faults,[]);
  console.log(width+'×'+height+': country and filtered-place batches, photographs, focus, history and empty state');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
