const assert=require('node:assert/strict');
const{chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
async function visible(locator,focus=false){
 const bounds=await locator.evaluate(e=>{
  const r=e.getBoundingClientRect(),h=document.querySelector('body > header').getBoundingClientRect(),f=document.querySelector('#mobileNav').getBoundingClientRect();
  const top=h.right>r.left&&h.left<r.right?Math.max(h.bottom,0):0,bottom=f.height?f.top:innerHeight;
  return {active:e===document.activeElement,top,bottom,y:r.top,end:r.bottom};
 });
 assert.ok((!focus||bounds.active)&&bounds.y>=bounds.top+2&&bounds.end<=bounds.bottom-2,JSON.stringify(bounds));
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[320,568],[390,844],[600,710],[900,710],[1100,710],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'}), faults=[];
  page.on('pageerror',err=>faults.push(String(err)));
  await page.goto(url+'#/planner/21',{waitUntil:'domcontentloaded'});
  const f=id=>page.locator('#'+id),quote=f('studioQuote'),save=f('saveItinerary'),shelf=f('savedTripCollection'),title=f('studioQuoteTitle');
  const stored=()=>page.evaluate(()=>localStorage.getItem('atlas.savedPlan.21'));
  const partial=async id=>{await f(id).fill('');await f(id).pressSequentially('-');assert.ok(await f(id).evaluate(e=>e.validity.badInput));};
  const paused=async id=>{
   assert.equal(await f(id).getAttribute('aria-invalid'),'true');
   assert.match(await f(id+'-error').textContent(),/Re-enter/);
   assert.match(await title.textContent(),/Itinerary paused/);
   assert.equal(await page.locator('.studio-quote-price,#readyOptions > *, .plan-timeline,#plannerPrep').count(),0);
   assert.equal(await save.isEnabled(),false);
   assert.equal(await page.getByRole('button',{name:'Export itinerary'}).isEnabled(),false);
  };
  await f('limit').fill('240000');await save.click();const original=await stored();
  await partial('limit');await paused('limit');
  await shelf.click();await page.waitForURL(/#\/collection/);await page.goBack();
  assert.equal(await f('limit').inputValue(),'');
  assert.equal(await f('limit').evaluate(e=>e.validity.badInput),false,'browser lost the raw minus on rebuilt entry');
  await paused('limit');await visible(shelf,true);assert.equal(await stored(),original);
  await page.reload({waitUntil:'domcontentloaded'});await paused('limit');
  const edit=page.locator('[data-planner-review="limit"]');
  await edit.scrollIntoViewIfNeeded();
  if(process.env.ATLAS_CAPTURE)await page.screenshot({path:'/tmp/atlas5112-review-'+width+'.png'});
  await edit.press('Enter');await visible(f('limit'),true);
  await f('limit').fill('200000');assert.match(await quote.innerText(),/200,000|200\s000/);
  await partial('limit');await partial('reserve');await page.reload();
  await paused('limit');await paused('reserve');await visible(f('reserve'),true);
  await page.locator('[data-planner-empty="limit"]').press('Enter');
  await paused('reserve');await visible(f('reserve'),true);
  assert.equal(await f('limit').getAttribute('aria-invalid'),null);
  await page.locator('[data-planner-empty="reserve"]').press('Enter');
  await visible(title,true);assert.match(await quote.innerText(),/No budget cap set/);
  assert.equal(await f('reserve').getAttribute('aria-invalid'),null);
  assert.ok(await save.isEnabled());assert.equal(await stored(),original);
  await partial('days');await page.reload();await paused('days');
  await page.locator('[data-studio-duration="14"]').press('Enter');
  assert.equal(await f('days').inputValue(),'14');assert.ok(await save.isEnabled());
  await partial('transfer');await page.reload();await paused('transfer');
  await f('loadReadyItinerary').press('Enter');
  await page.getByRole('button',{name:'Load saved itinerary',exact:true}).press('Enter');
  assert.equal(await f('limit').inputValue(),'240000');
  assert.equal(await f('days').inputValue(),'7');
  assert.equal(await f('transfer').inputValue(),'3000');
  assert.ok(await save.isEnabled());assert.equal(await stored(),original);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(faults,[]);await page.close();
  console.log(width+'×'+height+': partial numbers stay paused on Back/reload, explicit blanks, correct focus and saved-copy isolation');
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
