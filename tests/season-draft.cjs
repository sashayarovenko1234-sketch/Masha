const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,640]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  const f=id=>page.locator('#'+id), gate=f('seasonDraftGate'), lead=page.locator('.season-postcard [data-season-plan]');
  const guide=page.locator('.season-postcard [data-season-action="highlight-guide"]');
  await page.goto(url+'#/seasons',{waitUntil:'domcontentloaded'});
  await page.locator('[data-season-month="4"]').press('Enter');
  await f('seasonTripPanel').locator('summary').press('Enter');
  await f('seasonDays').fill('12');
  assert.match(await gate.innerText(),/do not use your draft/);
  await f('seasonDiscardDraft').press('Enter');
  assert.equal(await f('seasonDays').inputValue(),'7');
  assert.equal(await gate.isVisible(),false);
  await f('seasonSubmit').press('Enter');
  const applied=await page.locator('.season-applied').innerText();
  assert.match(applied,/Applied: 7 days · 2 travellers/);
  await f('seasonDays').fill('12');
  await f('seasonPeople').fill('0');
  assert.match(await gate.innerText(),/last applied budget/);
  assert.match(await f('seasonPeople-error').innerText(),/1 to 20/);
  assert.equal(await f('seasonPeople').getAttribute('aria-invalid'),'true');
  await lead.press('Enter');
  assert.match(page.url(),/#\/seasons$/);
  assert.ok(await f('seasonPeople').evaluate(e=>{
   const r=e.getBoundingClientRect(),nav=document.querySelector('#mobileNav');
   return e===document.activeElement&&r.top>=0&&r.bottom<=(nav.getClientRects().length?nav.getBoundingClientRect().top:innerHeight);
  }));
  assert.equal(await page.locator('.season-applied').innerText(),applied);
  if(process.env.ATLAS_SCREENSHOTS){
   await page.screenshot({path:'/tmp/atlas584-form-'+width+'.png'});
   await gate.screenshot({path:'/tmp/atlas584-gate-'+width+'.png'});
  }
  await guide.press('Enter');
  assert.match(page.url(),/#\/country\//);
  await page.goBack();
  assert.equal(await f('seasonDays').inputValue(),'12');
  assert.equal(await f('seasonPeople').inputValue(),'0');
  assert.ok(await guide.evaluate(e=>document.activeElement===e));
  assert.equal(await page.locator('.season-applied').innerText(),applied);
  await f('seasonPeople').fill('3');
  await f('seasonLimit').fill('10.5');
  assert.equal(await f('seasonLimit').getAttribute('aria-invalid'),'true');
  await f('seasonLimit').fill('');
  assert.equal(await f('seasonLimit').getAttribute('aria-invalid'),null);
  await lead.press('Enter');
  assert.match(page.url(),/#\/seasons$/);
  assert.ok(await f('seasonSubmit').evaluate(e=>e===document.activeElement));
  await page.keyboard.press('Enter');
  assert.equal(await gate.isVisible(),false);
  assert.match(await page.locator('.season-applied').innerText(),/12 days · 3 travellers · Comfort · No cap/);
  const target=await lead.getAttribute('data-season-plan');
  await lead.press('Enter');
  assert.match(page.url(),new RegExp('#/planner/'+target+'$'));
  for(const [id,value] of Object.entries({days:'12',people:'3',limit:'0',planMonth:'4'}))assert.equal(await f(id).inputValue(),value);
  await page.goBack();
  assert.equal(await f('seasonLimit').inputValue(),'');
  assert.ok(await lead.evaluate(e=>e===document.activeElement));
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await f('seasonDays').inputValue(),'12');
  assert.equal(await f('seasonLimit').inputValue(),'');
  assert.equal(await f('seasonPeople').inputValue(),'3');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(faults,[]);
  console.log(width+'×'+height+': draft kept on Back, stale handoff blocked, exact applied brief exported to planner');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
