const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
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
  const f=id=>page.locator('#'+id),all=page.locator('[data-prep-route=""]'),title=f('packTitle'),picker=f('prepPlace');
  const items=page.locator('#packing input[type="checkbox"]'),checked=items.first();
  await page.goto(url+'#/place/1-0',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Open packing checklist',exact:true}).press('Enter');
  await page.waitForURL(/#\/essentials\/1$/);
  assert.equal(await title.innerText(),'Cape Tobizina');assert.equal(await all.count(),0);
  await page.goBack();
  await f('placePlanAction').press('Enter');await page.waitForURL(/#\/planner\/1$/);
  await f('days').fill('8');await f('planMonth').selectOption('8');
  assert.equal(await f('planAnchor').inputValue(),'1-0');
  await f('saveItinerary').press('Enter');
  const expected=await page.evaluate(()=>({
   stops:latestPlanStops.map(x=>x.id),gear:[...new Set(latestPlanStops.flatMap(({id})=>{const p=placeBy(id);return preparationItems(p,p.category)}))].sort()
  }));
  assert.ok(expected.stops.length>2 && expected.stops.includes('1-0'));
  await f('plannerPrep').press('Enter');await page.waitForURL(/#\/essentials\/1$/);
  assert.equal(await title.innerText(),'Whole itinerary');
  assert.equal(await all.getAttribute('aria-pressed'),'true');
  assert.equal(await picker.inputValue(),'');
  assert.match(await f('prepScopeSummary').innerText(),/Whole itinerary[\s\S]+days with stops[\s\S]+August/i);
  assert.equal(await page.locator('.atlas-prep-hero-image .atlas-photo').getAttribute('data-photo-id'),'1-0');
  assert.equal(await page.locator('.atlas-prep-photo-caption').textContent(),'Planned stop photograph');
  assert.deepEqual(await items.evaluateAll(els=>els.map(e=>e.value).sort()),expected.gear);
  assert.deepEqual(await picker.locator('optgroup[label="Scheduled stops"] option').evaluateAll(els=>els.map(e=>e.value)),expected.stops);
  await checked.check();
  const itemName=await checked.inputValue(),progress=f('packProgress');
  await picker.selectOption('1-0');
  assert.equal(await title.innerText(),'Cape Tobizina');assert.equal(await all.getAttribute('aria-pressed'),'false');assert.equal(await progress.evaluate(e=>e.value),0);
  await picker.selectOption('@activity');
  assert.match(await f('prepScopeSummary').innerText(),/General checklist/i);
  assert.equal(await all.getAttribute('aria-pressed'),'false');
  await picker.selectOption('');
  assert.equal(await title.innerText(),'Whole itinerary');assert.equal(await checked.isChecked(),true);
  if(process.env.ATLAS_CAPTURE){
   await page.locator('.atlas-prep-route-head').evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
   await page.screenshot({path:'/tmp/atlas5114-route-'+width+'.png'});
  }
  await f('prepScopeSummary').getByRole('button',{name:'Open selected checklist'}).press('Enter');await visible(title,true);
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download packing list'}).press('Enter')]);
  const exported=await fs.readFile(await download.path(),'utf8');
  assert.match(exported,/Russia · Whole itinerary · August/);
  assert.match(exported,/Scheduled stops: Cape Tobizina/);
  assert.ok(exported.includes('[x] '+itemName));
  await page.reload();assert.equal(await title.innerText(),'Whole itinerary');assert.equal(await checked.isChecked(),true);
  await page.goBack();await visible(f('plannerPrep'),true);assert.equal(await f('planAnchor').inputValue(),'1-0');
  await f('savedTripCollection').press('Enter');await page.waitForURL(/#\/collection/);
  const packing=page.locator('[data-saved-trip-focus="prepare-1"]');
  await packing.press('Enter');await page.waitForURL(/#\/essentials\/1$/);
  assert.equal(await title.innerText(),'Whole itinerary');assert.equal(await checked.isChecked(),true);
  await page.goBack();await visible(packing,true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(faults,[]);await page.close();
  console.log(width+'×'+height+': anchored planner and saved trip share whole-route packing; place, general and full list stay distinct');
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
