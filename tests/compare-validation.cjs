const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,640]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  const f=id=>page.locator('#'+id),route=page.locator('[data-compare-match] button[data-compare-action]');
  const pause=page.locator('#compareLiveSummary');
  await page.goto(url+'#/compare',{waitUntil:'domcontentloaded'});
  assert.ok(await route.count());
  await f('compareDays').fill('100');
  await f('comparePeople').fill('0');
  assert.equal(await route.count(),0,'invalid trip brief must not open a silently clamped route');
  assert.equal(await f('compareDays').inputValue(),'100');
  assert.equal(await f('comparePeople').inputValue(),'0');
  assert.equal(await f('compareDays').getAttribute('aria-invalid'),'true');
  assert.equal(await f('comparePeople').getAttribute('aria-invalid'),'true');
  assert.match(await f('compareDays-error').innerText(),/1 to 60/);
  assert.match(await f('comparePeople-error').innerText(),/1 to 20/);
  assert.match(await pause.innerText(),/Estimates paused/);
  assert.equal(await page.locator('.compare-ledger,[data-compare-total]').count(),0);
  assert.ok(await page.locator('.compare-season-panel').isVisible());
  assert.equal(await f('compareSeeMatch').getAttribute('aria-controls'),'compareTripFields');
  assert.equal(await page.locator('#compareRows').getByRole('button',{name:'Open guide'}).count()>0,true,'ordinary country guides should remain accessible');
  await page.getByRole('button',{name:'Review trip brief',exact:true}).press('Enter');
  assert.ok(await f('compareDays').evaluate(e=>e===document.activeElement));
  if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas-compare-validation-'+width+'.png'});
  await f('compareDays').fill('');
  assert.equal(await f('compareDays').getAttribute('aria-invalid'),'true');
  await f('compareDays').fill('9');
  await f('comparePeople').fill('2');
  await f('compareLimit').fill('12.5');
  assert.equal(await f('compareLimit').getAttribute('aria-invalid'),'true');
  assert.equal(await route.count(),0);
  await f('compareLimit').fill('');
  assert.equal(await f('compareLimit').getAttribute('aria-invalid'),null);
  assert.equal(await f('compareDays').getAttribute('aria-invalid'),null);
  assert.ok(await page.locator('.compare-ledger').isVisible());
  await route.press('Enter');
  assert.match(new URL(page.url()).hash,/^#\/planner\/\d+$/);
  for(const [id,value] of Object.entries({days:'9',people:'2',limit:'0'}))assert.equal(await f(id).inputValue(),value);
  await page.goBack();
  assert.ok(await route.evaluate(e=>document.activeElement===e));
  assert.equal(await f('compareLimit').inputValue(),'');
  assert.deepEqual(faults,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  console.log(width+'×'+height+': paused invalid comparison, country guides, exact planner and Back passed');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
