const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
async function inView(locator, focus=false){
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
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  await page.goto(url+'#/discover',{waitUntil:'domcontentloaded'});
  const f=id=>page.locator('#'+id), title=f('discoverResultsTitle'),submit=f('discoverSubmit');
  assert.ok(!(await title.evaluate(el=>el===document.activeElement)),'initial render must not jump past the search form');
  await f('month').selectOption('9');await f('days').fill('8');await f('people').fill('3');await f('limit').fill('300000');
  await page.locator('#app input[name="interest"][value="nature"]').check();
  await submit.scrollIntoViewIfNeeded();
  await submit.press('Enter');
  await inView(title,true);await inView(page.locator('.discover-result-cap'));await inView(f('discoverEdit'));
  assert.match(await title.textContent(),/^\d+ matches$/);
  assert.match(await page.locator('.discover-results-head .eyebrow').innerText(),/September · 8 days · 3 travellers/i);
  assert.match(await page.locator('.discover-result-cap').innerText(),/300,000|300 000/);
  if(process.env.ATLAS_CAPTURE)await page.screenshot({path:'/tmp/atlas5109-results-'+width+'.png'});
  await f('discoverSort').selectOption('cost');await inView(f('discoverSort'),true);
  const card=page.locator('.discover-lead'),plan=card.getByRole('button',{name:'Plan this trip'});
  const id=await card.getAttribute('data-country-id'),total=await card.locator('[data-discover-total] strong').innerText();
  await plan.press('Enter');await page.waitForURL(new RegExp('#/planner/'+id+'$'));
  for(const [key,val] of Object.entries({days:'8',people:'3',limit:'300000',planMonth:'9',focus:'nature'}))assert.equal(await f(key).inputValue(),val);
  assert.equal(await page.locator('#studioQuote .studio-quote-price strong').innerText(),total);
  await page.goBack();await inView(plan,true);assert.equal(await f('discoverSort').inputValue(),'cost');
  await f('discoverEdit').press('Enter');await inView(f('limit'),true);
  await f('limit').fill('0');await submit.press('Enter');
  await inView(title,true);await inView(f('discoverEdit'));assert.equal(await title.textContent(),'0 matches');
  assert.match(await page.locator('#matches .discover-empty').innerText(),/lowest estimate is .+ above your group cap/s);
  await page.reload({waitUntil:'domcontentloaded'});await inView(title,true);assert.equal(await title.textContent(),'0 matches');
  await f('discoverEdit').press('Enter');await inView(f('limit'),true);
  await f('people').fill('0');await submit.press('Enter');
  await inView(f('people'),true);assert.equal(await f('people').getAttribute('aria-invalid'),'true');
  assert.equal(await title.textContent(),'0 matches','invalid edits never replace applied results');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(faults,[]);
  console.log(width+'×'+height+': apply, visible result receipt, planner quote, Back, zero cap, reload and invalid brief');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
