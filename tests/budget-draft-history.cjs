const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,640]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  const f=id=>page.locator('#'+id),home=page.locator('#nav').getByRole('button',{name:'Home',exact:true});
  const read=key=>page.evaluate(key=>localStorage.getItem('atlas.budgetDraft.v1'+key),key);
  await page.goto(url+'#/budget',{waitUntil:'domcontentloaded'});
  await f('country').selectOption('2');
  await f('days').fill('9');
  const general=await read('');
  await page.goto(url+'#/budget/21',{waitUntil:'domcontentloaded'});
  await f('days').fill('11');
  await f('food').fill('1100');
  const valid=await read('.country.21');
  await f('days').fill('100');await f('people').fill('0');await f('food').fill('9.5');
  const verifyPaused=async()=>{
   for(const [id,value] of Object.entries({days:'100',people:'0',food:'9.5'})){
    assert.equal(await f(id).inputValue(),value);
    assert.equal(await f(id).getAttribute('aria-invalid'),'true');
   }
   assert.match(await f('budgetQuick').innerText(),/Estimate paused/);
   assert.equal(await f('budgetPlanAction').count(),0);
   assert.equal(await page.getByRole('button',{name:'Export budget',exact:true}).count(),0);
   assert.equal(await f('cost').locator('> strong').count(),0);
  };
  await verifyPaused();
  await f('budgetGeneralAction').press('Enter');
  assert.match(page.url(),/#\/budget$/);
  assert.equal(await f('country').inputValue(),'2');
  assert.equal(await f('days').inputValue(),'9');
  await page.goBack();
  await page.waitForURL(/#\/budget\/21$/);
  assert.match(page.url(),/#\/budget\/21$/);
  await verifyPaused();
  assert.ok(await f('budgetGeneralAction').evaluate(e=>e===document.activeElement));
  assert.equal(await read(''),general);assert.equal(await read('.country.21'),valid);
  if(process.env.ATLAS_SCREENSHOTS)await f('budgetQuick').screenshot({path:'/tmp/atlas585-quick-'+width+'.png'});
  await f('budgetReviewAction').press('Enter');
  assert.ok(await f('days').evaluate(e=>{
   const r=e.getBoundingClientRect(),nav=document.querySelector('#mobileNav');
   return e===document.activeElement&&r.top>=0&&r.bottom<=(nav.getClientRects().length?nav.getBoundingClientRect().top:innerHeight);
  }));
  await home.press('Enter');
  await page.goBack();
  await page.waitForURL(/#\/budget\/21$/);
  await verifyPaused();
  // A partial number cannot be reconstructed, but it must not become a zero expense.
  await f('days').fill('11');await f('people').fill('2');
  await f('food').fill('');
  await f('food').press('-');
  assert.ok(await f('food').evaluate(e=>e.validity.badInput));
  const before=await read('.country.21');
  await home.press('Enter');await page.goBack();
  await page.waitForURL(/#\/budget\/21$/);
  assert.equal(await f('food').inputValue(),'');
  assert.equal(await f('food').getAttribute('aria-invalid'),'true');
  assert.match(await f('food-error').innerText(),/Re-enter food/);
  assert.equal(await f('budgetPlanAction').count(),0);
  assert.equal(await read('.country.21'),before);
  await f('food').fill('1100');
  await f('days').fill('12');
  await f('people').fill('3');
  await f('budgetPlanAction').press('Enter');
  assert.match(page.url(),/#\/planner\/21$/);
  assert.equal(await f('days').inputValue(),'12');
  assert.equal(await f('people').inputValue(),'3');
  await page.goBack();
  await page.waitForURL(/#\/budget\/21$/);
  assert.ok(await f('budgetPlanAction').evaluate(e=>e===document.activeElement));
  await f('days').fill('999');await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await f('days').inputValue(),'12','reload starts from the last valid saved budget');
  assert.equal(await read(''),general);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(faults,[]);
  console.log(width+'×'+height+': scoped Back, partial number, saved isolation, focus, repair, planner and reload passed');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
