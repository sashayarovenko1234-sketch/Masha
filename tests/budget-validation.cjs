const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,640]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  const field=id=>page.locator('#'+id);
  await page.goto(url+'#/budget/21',{waitUntil:'domcontentloaded'});
  const build=page.getByRole('button',{name:'Build itinerary',exact:true});
  const exportButton=page.getByRole('button',{name:'Export budget',exact:true});
  await field('days').fill('100');
  await field('people').fill('0');
  assert.equal(await build.count(),0,'invalid trip fields must not produce or open a silently clamped itinerary');
  assert.equal(await exportButton.count(),0);
  assert.equal(await field('days').inputValue(),'100');
  assert.equal(await field('people').inputValue(),'0');
  assert.equal(await field('days').getAttribute('aria-invalid'),'true');
  assert.equal(await field('people').getAttribute('aria-invalid'),'true');
  assert.match(await page.locator('#days-error').innerText(),/1 to 60/);
  assert.match(await page.locator('#people-error').innerText(),/1 to 20/);
  assert.match(await page.locator('#budgetValidationStatus').innerText(),/2 fields/);
  assert.equal(await page.locator('#cost > strong').count(),0);
  if(width<=1000)assert.match(await page.locator('#budgetQuick').innerText(),/Estimate paused/);
  await page.getByRole('button',{name:'Calculate budget',exact:true}).press('Enter');
  assert.ok(await field('days').evaluate(e=>document.activeElement===e));
  if(process.env.ATLAS_SCREENSHOTS){
   if(width>1000)await page.evaluate(()=>window.scrollTo({top:340,behavior:'instant'}));
   await page.screenshot({path:'/tmp/atlas-budget-validation-'+width+'.png'});
  }
  await field('days').fill('');
  assert.match(await page.locator('#days-error').innerText(),/1 to 60/);
  await field('days').fill('60');
  await field('people').fill('20');
  await field('reserve').fill('1.5');
  assert.equal(await field('reserve').getAttribute('aria-invalid'),'true');
  await field('reserve').fill('0');
  assert.equal(await field('reserve').getAttribute('aria-invalid'),null);
  await field('lodging').fill('');
  await field('food').fill('0');
  await field('budgetCap').fill('');
  assert.match(await page.locator('#cost > p').first().innerText(),/60 days · 20 travellers/);
  assert.ok(await build.isVisible());
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await field('lodging').inputValue(),'');
  assert.equal(await field('food').inputValue(),'0');
  assert.equal(await field('budgetCap').inputValue(),'');
  await build.press('Enter');
  assert.equal(new URL(page.url()).hash,'#/planner/21');
  for(const [id,value] of Object.entries({days:'60',people:'20',reserve:'0',limit:'0'}))assert.equal(await field(id).inputValue(),value);
  await page.goBack();
  assert.ok(await build.evaluate(e=>document.activeElement===e));
  await page.goto(url+'#/budget',{waitUntil:'domcontentloaded'});
  await field('days').fill('7');
  await field('days').fill('999');
  assert.equal(await build.count(),0);
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await field('days').inputValue(),'7','invalid edits must not overwrite the valid general draft');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(faults,[]);
  console.log(width+'×'+height+': validation, draft, planner and empty expenses passed');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
