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
  await page.goto(url+'#/budget',{waitUntil:'domcontentloaded'});
  await field('country').selectOption({label:'Japan'});
  await field('days').fill('9');
  await field('lodging').fill('3000');
  await page.goto(url+'#/country/21',{waitUntil:'domcontentloaded'});
  const budget=page.locator('#app').getByRole('button',{name:'Budget',exact:true});
  await budget.press('Enter');
  assert.equal(await field('country').inputValue(),'21','Portugal guide must open the Portugal calculator, not Japan’s draft');
  assert.equal(new URL(page.url()).hash,'#/budget/21');
  assert.equal(await page.locator('#app h1').innerText(),'Budget for Portugal');
  assert.equal(await field('days').inputValue(),'7');
  assert.notEqual(await field('lodging').inputValue(),'3000');
  assert.match(await page.locator('#cost .budget-total-label').innerText(),/Portugal/i);
  const titlePhoto=page.locator('.budget-destination img');
  assert.ok(await titlePhoto.evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
  assert.ok(await page.locator('.budget-destination a').count());
  assert.ok(await page.locator('.budget-destination').evaluate(e=>{
   const style=getComputedStyle(e), r=e.getBoundingClientRect();
   const form=document.querySelector('.budget-workspace').getBoundingClientRect();
   return style.position==='static'&&r.width>innerWidth*.7&&r.bottom<=form.top+1;
  }), 'destination banner belongs above the form, not in the fixed site navigation');
  await field('days').fill('5');
  await field('budgetCap').fill('49000');
  const build=page.getByRole('button',{name:'Build itinerary',exact:true});
  await build.press('Enter');
  assert.equal(new URL(page.url()).hash,'#/planner/21');
  assert.equal(await field('days').inputValue(),'5');
  assert.equal(await field('limit').inputValue(),'49000');
  await page.goBack();
  assert.ok(await build.evaluate(e=>document.activeElement===e));
  assert.equal(await field('days').inputValue(),'5');
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await field('country').inputValue(),'21');
  assert.equal(await field('budgetCap').inputValue(),'49000');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if(process.env.ATLAS_SCREENSHOTS){
   await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   await page.screenshot({path:'/tmp/atlas-country-budget-'+width+'.png'});
  }
  const general=page.getByRole('button',{name:'Open general calculator'});
  await general.press('Enter');
  assert.equal(new URL(page.url()).hash,'#/budget');
  assert.equal(await field('country').inputValue(),'0');
  assert.equal(await field('days').inputValue(),'9');
  assert.equal(await field('lodging').inputValue(),'3000');
  await page.goBack();
  assert.ok(await general.evaluate(e=>document.activeElement===e));
  await page.goBack();
  assert.ok(await budget.evaluate(e=>document.activeElement===e));
  await page.goto(url+'#/budget/0',{waitUntil:'domcontentloaded'});
  assert.equal(await field('lodging').inputValue(),'3000','reuse the matching legacy draft without borrowing other countries’ rates');
  await field('lodging').fill('3100');
  await page.goto(url+'#/budget',{waitUntil:'domcontentloaded'});
  assert.equal(await field('lodging').inputValue(),'3000','scoped changes never rewrite the general draft');
  await page.goto(url+'#/budget/unknown',{waitUntil:'domcontentloaded'});
  await page.waitForURL(u=>u.hash==='#/budget');
  assert.equal(new URL(page.url()).hash,'#/budget');
  assert.equal(await field('lodging').inputValue(),'3000');
  assert.deepEqual(faults,[]);
  console.log(width+'×'+height+': scoped budget, existing draft, planner and Back passed');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
