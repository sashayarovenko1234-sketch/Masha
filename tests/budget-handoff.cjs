const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[390,844],[320,568],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  await page.goto(url+'#/budget',{waitUntil:'domcontentloaded'});
  const field=id=>page.locator('#'+id);
  await field('country').selectOption({label:'Norway'});
  const code=await field('country').inputValue();
  await field('tier').selectOption('economy');
  for(const [id,value] of Object.entries({days:'8',people:'3',room:'3',reserve:'5',budgetCap:'65000',lodging:'4000',food:'875',localTransport:'0',activities:'0',other:'0'}))await field(id).fill(value);
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await field('country').inputValue(),code);
  const quote=page.locator('#cost > strong');
  assert.equal(await quote.textContent(),'51,450 ₽');
  const build=page.getByRole('button',{name:'Build itinerary',exact:true});
  await build.press('Enter');
  assert.equal(await page.evaluate(()=>location.hash),'#/planner/'+code,'country from the restored budget must reach planner');
  for(const [id,value] of Object.entries({country:code,tier:'economy',days:'8',people:'3',room:'3',reserve:'5',limit:'65000'}))assert.equal(await field(id).inputValue(),value,'carry '+id);
  assert.match(await page.locator('#plannerBudgetSource').textContent(),/custom expense rates were not copied/i);
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await field('limit').inputValue(),'65000');
  assert.match(await page.locator('#plannerBudgetSource').textContent(),/custom expense rates were not copied/i);
  await page.goBack();
  assert.ok(await build.evaluate(el=>document.activeElement===el),'Back returns focus to Build itinerary');
  assert.equal(await field('food').inputValue(),'875','custom rate remains intact in calculator');
  assert.equal(await quote.textContent(),'51,450 ₽');
  if(width<=1000){
   const quick=page.locator('#budgetQuick');
   assert.ok(await quick.isVisible());
   assert.equal(await quick.locator('strong').textContent(),'51,450 ₽');
   await quick.getByRole('button',{name:'See expense breakdown'}).press('Enter');
   assert.ok(await page.locator('#budgetBreakdownTitle').evaluate(el=>el===document.activeElement));
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await field('tier').selectOption('comfort');
  await field('budgetCap').fill('0');
  await build.press('Enter');
  assert.equal(await field('limit').inputValue(),'0','no cap must not become the planner default cap');
  assert.doesNotMatch(await page.locator('#plannerBudgetSource').textContent(),/custom expense rates/i);
  assert.deepEqual(faults,[]);
  await page.close();
  console.log(width+'×'+height+': retained budget brief, clear rate scope, Back and quote verified');
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
