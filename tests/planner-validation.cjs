const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,640]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  const f=id=>page.locator('#'+id),quote=f('studioQuote'),save=f('saveItinerary');
  const bill=quote.locator('.studio-quote-price strong'),exportBtn=page.getByRole('button',{name:'Export itinerary',exact:true});
  const stored=()=>page.evaluate(()=>localStorage.getItem('atlas.savedPlan.21'));
  await page.goto(url+'#/planner/21',{waitUntil:'domcontentloaded'});
  assert.match(await bill.innerText(),/₽/);
  await save.press('Enter');
  const original=await stored();
  assert.equal(JSON.parse(original).fields.days,'7');
  await f('days').fill('100');
  await f('people').fill('0');
  await f('limit').focus();
  assert.equal(await f('days').inputValue(),'100');
  assert.equal(await f('people').inputValue(),'0');
  for(const [id,max] of [['days',60],['people',20]]){
   assert.equal(await f(id).getAttribute('aria-invalid'),'true');
   assert.match(await f(id).getAttribute('aria-describedby'),new RegExp(id+'-error'));
   assert.match(await f(id+'-error').innerText(),new RegExp('1 to '+max));
  }
  assert.match(await quote.innerText(),/Itinerary paused/);
  assert.match(await f('plannerValidationStatus').innerText(),/Check 2 fields: Days, Travellers/);
  assert.equal(await page.locator('.studio-quote-price,.plan-budget,.plan-timeline,#readyOptions > *,#plannerPrep').count(),0);
  assert.equal(await save.isEnabled(),false);
  assert.equal(await exportBtn.isEnabled(),false);
  assert.equal(await f('loadReadyItinerary').isEnabled(),true);
  assert.equal(await stored(),original);
  await f('savedTripCollection').press('Enter');
  assert.match(new URL(page.url()).hash,/collection/);
  await page.goBack();
  assert.equal(await f('days').inputValue(),'100');
  assert.equal(await f('people').inputValue(),'0');
  assert.ok(await f('savedTripCollection').evaluate(e=>e===document.activeElement));
  await quote.getByRole('button',{name:'Review trip brief'}).press('Enter');
  assert.ok(await f('days').evaluate(e=>{
   const r=e.getBoundingClientRect(),nav=document.querySelector('#mobileNav');
   return e===document.activeElement&&r.top>=0&&r.bottom<=(nav.getClientRects().length?nav.getBoundingClientRect().top:innerHeight);
  }));
  if(process.env.ATLAS_SCREENSHOTS){
   await page.screenshot({path:'/tmp/atlas583-focus-'+width+'.png'});
   await quote.screenshot({path:'/tmp/atlas583-pause-'+width+'.png'});
  }
  await f('loadReadyItinerary').press('Enter');
  await page.getByRole('button',{name:'Load saved itinerary',exact:true}).press('Enter');
  assert.equal(await f('days').inputValue(),'7');
  assert.equal(await f('people').inputValue(),'2');
  await f('room').fill('');
  assert.equal(await f('room').getAttribute('aria-invalid'),'true');
  await f('room').fill('2');
  for(const [id,invalid] of [['limit','100000001'],['reserve','100.1'],['transfer','-1']]){
   await f(id).fill(invalid);
   assert.equal(await f(id).getAttribute('aria-invalid'),'true');
   assert.equal(await bill.count(),0);
   await f(id).fill('');
   assert.equal(await f(id).getAttribute('aria-invalid'),null);
   assert.ok(await bill.isVisible());
  }
  await page.locator('[data-studio-duration="14"]').press('Enter');
  assert.equal(await f('days').inputValue(),'14');
  assert.match(await f('plan').locator('h2').first().innerText(),/Portugal · 14 days/);
  assert.match(await quote.innerText(),/No budget cap set/);
  await save.press('Enter');
  assert.ok(await f('planReplaceDialog').isVisible());
  await f('planReplaceDialog').getByRole('button',{name:'Replace itinerary'}).press('Enter');
  const replacement=JSON.parse(await stored());
  assert.equal(replacement.fields.days,'14');
  for(const id of ['limit','reserve','transfer'])assert.equal(replacement.fields[id],'0');
  const [download]=await Promise.all([page.waitForEvent('download'),exportBtn.press('Enter')]);
  const exported=await fs.readFile(await download.path(),'utf8');
  assert.match(exported,/14 days \/ 2 travellers/);
  assert.match(exported,/domestic spending only, no airfare/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(faults,[]);
  console.log(width+'×'+height+': paused planner, saved trips, Back, blank allowances and exact restored/exported quote passed');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
