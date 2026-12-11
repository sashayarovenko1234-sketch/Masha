const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,640]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  const f=id=>page.locator('#'+id),lead=page.locator('.discover-lead');
  const plan=lead.locator('[data-discover-action^="plan-"]'),guide=lead.getByRole('button',{name:'View country',exact:true});
  await page.goto(url+'#/discover',{waitUntil:'domcontentloaded'});
  await f('month').selectOption('4');
  await f('limit').fill('500000');
  await f('discoverSubmit').press('Enter');
  const result=lead.locator('[data-discover-total] strong');
  const old=await result.innerText();
  assert.ok(await page.locator('.discover-results-head').evaluate(el=>{
   const style=getComputedStyle(el),r=el.getBoundingClientRect(),parent=el.parentElement.getBoundingClientRect();
   return style.position!=='fixed'&&style.position!=='sticky'&&r.x>=parent.x-1&&r.right<=parent.right+1&&r.top>=parent.top-1;
  }),'result heading belongs to the page flow instead of overlaying main navigation');

  await f('days').fill('12');
  await f('people').fill('0');
  assert.match(await plan.innerText(),/Review trip brief/);
  assert.match(await f('discoverDraftTitle').innerText(),/Fix the brief before planning/);
  assert.match(await f('people-error').innerText(),/1 to 20/);
  assert.equal(await f('people').getAttribute('aria-invalid'),'true');
  await plan.press('Enter');
  assert.match(page.url(),/#\/discover$/);
  assert.ok(await f('people').evaluate(e=>{
   const r=e.getBoundingClientRect(),nav=document.querySelector('#mobileNav');
   return e===document.activeElement&&r.top>=0&&r.bottom<=(nav.getClientRects().length?nav.getBoundingClientRect().top:innerHeight);
  }));
  assert.equal(await result.innerText(),old,'unapplied edit does not re-rank results');
  if(process.env.ATLAS_SCREENSHOTS){
   await page.screenshot({path:'/tmp/atlas586-form-'+width+'.png'});
   await f('discoverDraftGate').evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
   await page.screenshot({path:'/tmp/atlas586-gate-'+width+'.png'});
  }
  await guide.press('Enter');
  await page.waitForURL(/#\/country\//);
  await page.goBack();
  await page.waitForURL(/#\/discover$/);
  assert.equal(await f('days').inputValue(),'12');
  assert.equal(await f('people').inputValue(),'0');
  assert.ok(await guide.evaluate(e=>document.activeElement===e));
  assert.match(await plan.innerText(),/Review trip brief/);
  await f('discoverSubmit').press('Enter');
  assert.equal(await result.innerText(),old);
  assert.ok(await f('people').evaluate(e=>document.activeElement===e));
  await f('people').fill('3');
  assert.match(await plan.innerText(),/Plan last search/);
  assert.match(await f('discoverDraftResults').innerText(),/not your edits/);
  await f('discoverSubmit').press('Enter');
  assert.equal(await f('discoverDraftGate').isVisible(),false);
  assert.match(await plan.innerText(),/Plan this trip/);
  const target=await lead.getAttribute('data-country-id'),total=await result.innerText();
  await plan.press('Enter');
  await page.waitForURL(new RegExp('#/planner/'+target+'$'));
  for(const [id,value] of Object.entries({days:'12',people:'3',limit:'500000',planMonth:'4'}))assert.equal(await f(id).inputValue(),value);
  assert.equal(await page.locator('#studioQuote .studio-quote-price strong').innerText(),total);
  await page.goBack();
  await page.waitForURL(/#\/discover$/);
  assert.ok(await plan.evaluate(e=>e===document.activeElement));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(faults,[]);
  console.log(width+'×'+height+': invalid handoff guarded, saved search labelled, guides and exact new brief passed');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
