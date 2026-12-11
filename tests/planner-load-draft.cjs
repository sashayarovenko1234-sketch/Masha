const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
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
  const f=id=>page.locator('#'+id),load=f('loadReadyItinerary'),dialog=f('planLoadDialog'),status=f('planSaveStatus');
  const cancel=dialog.getByRole('button',{name:'Keep editing'});
  const confirm=dialog.getByRole('button',{name:'Load saved itinerary',exact:true});
  const stored=()=>page.evaluate(()=>localStorage.getItem('atlas.savedPlan.21'));
  await f('planMonth').selectOption('4');
  await f('tier').selectOption('economy');
  await f('limit').fill('240000');
  await f('saveItinerary').click();
  const original=await stored();
  assert.match(await f('planSavedSummary').innerText(),/April · 7 days.*2 travellers.*Economy/);
  await load.press('Enter');
  assert.equal(await dialog.isVisible(),false);
  assert.match(await status.innerText(),/already matches/);
  await f('days').fill('12');await f('people').fill('0');
  await load.click();
  assert.equal(await dialog.isVisible(),true);
  assert.match(await dialog.innerText(),/Open draft\s+Needs review.*Saved in Portugal\s+April · 7 days/s);
  assert.equal(await f('days').inputValue(),'12');
  assert.equal(await f('people').inputValue(),'0');
  assert.ok(await cancel.evaluate(el=>el===document.activeElement));
  await page.keyboard.press('Tab');assert.ok(await confirm.evaluate(el=>el===document.activeElement));
  if(process.env.ATLAS_CAPTURE)await page.screenshot({path:'/tmp/atlas5111-restore-'+width+'.png'});
  await page.keyboard.press('Escape');
  assert.equal(await dialog.isVisible(),false);
  assert.equal(await f('days').inputValue(),'12');
  assert.equal(await f('people').inputValue(),'0');
  await visible(load,true);
  await visible(status);
  assert.equal(await stored(),original);
  await load.press('Enter');await confirm.click();
  for(const [id,value] of Object.entries({days:'7',people:'2',planMonth:'4',tier:'economy',limit:'240000'}))assert.equal(await f(id).inputValue(),value);
  assert.equal(await stored(),original);
  await visible(load,true);await visible(status);
  assert.match(await status.innerText(),/restored.*stored copy is unchanged/);
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Export itinerary'}).press('Enter')]);
  const exported=await fs.readFile(await download.path(),'utf8');
  assert.match(exported,/7 days \/ 2 travellers\nApril · domestic spending only, no airfare/);
  await f('days').fill('13');
  await load.click();assert.match(await dialog.innerText(),/Open draft\s+April · 13 days/);
  await page.evaluate(()=>{const key='atlas.savedPlan.21';const next=JSON.parse(localStorage.getItem(key));next.fields.days='9';localStorage.setItem(key,JSON.stringify(next));});
  await confirm.press('Enter');assert.equal(await f('days').inputValue(),'13');
  assert.match(await status.innerText(),/saved itinerary changed/);
  await load.press('Enter');assert.match(await dialog.innerText(),/Saved in Portugal\s+April · 9 days/);
  await confirm.press('Enter');assert.equal(await f('days').inputValue(),'9');
  assert.equal(JSON.parse(await stored()).fields.days,'9');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(faults,[]);await page.close();
  console.log(width+'×'+height+': safe saved-plan load, keyboard focus, draft retention, newer copy guard and exact export');
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
