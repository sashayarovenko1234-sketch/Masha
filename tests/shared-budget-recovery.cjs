const assert=require('node:assert/strict');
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
  const f=id=>page.locator('#'+id),partial=async(id)=>{await f(id).fill('');await f(id).pressSequentially('-');assert.ok(await f(id).evaluate(e=>e.validity.badInput));};
  const invalid=async id=>{assert.equal(await f(id).getAttribute('aria-invalid'),'true');assert.match(await f(id+'-error').textContent(),/Re-enter/);};
  await page.goto(url+'#/compare',{waitUntil:'domcontentloaded'});
  const live=f('compareLiveSummary'),compareClear=f('compareCapRecovery').getByRole('button'),comparePreview=f('compareSeeMatch');
  await f('compareDays').fill('9');await f('comparePeople').fill('3');await f('compareLimit').fill('240000');
  await partial('compareLimit');
  await page.reload({waitUntil:'domcontentloaded'});
  await invalid('compareLimit');await visible(f('compareLimit'),true);
  assert.match(await live.innerText(),/Estimates paused/);
  assert.equal(await page.locator('[data-compare-total],[data-compare-action^="plan-"],[data-compare-action^="match-plan-"]').count(),0);
  assert.ok(await page.locator('.compare-season-panel').isVisible());
  assert.ok(await page.locator('.compare-reference [data-compare-country] .compare-photo-button').count());
  await page.locator('.compare-reference [data-compare-action^="guide-"]').first().press('Enter');
  await page.waitForURL(/#\/country\//);await page.goBack();
  await invalid('compareLimit');assert.match(await live.innerText(),/Estimates paused/);
  await comparePreview.press('Enter');await visible(f('compareLimit'),true);
  if(process.env.ATLAS_CAPTURE){await compareClear.scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/atlas5113-compare-'+width+'.png'});}
  await compareClear.press('Enter');await visible(comparePreview,true);
  assert.match(await page.locator('.compare-cap-overview').innerText(),/No group budget cap/);
  const route=page.locator('[data-compare-match] [data-compare-action^="match-plan-"]');
  await route.press('Enter');await page.waitForURL(/#\/planner\//);
  for(const [id,value] of Object.entries({days:'9',people:'3',limit:'0'}))assert.equal(await f(id).inputValue(),value);
  await page.goBack();
  assert.equal(await f('compareLimit').inputValue(),'');
  await partial('compareLimit');await f('comparePeople').fill('0');await page.reload();
  await compareClear.press('Enter');await visible(f('comparePeople'),true);
  assert.match(await live.innerText(),/Estimates paused/);assert.equal(await f('compareLimit').getAttribute('aria-invalid'),null);
  await f('comparePeople').fill('3');assert.ok(await route.count());
  await page.goto(url+'#/seasons',{waitUntil:'domcontentloaded'});
  await page.locator('[data-season-month="4"]').press('Enter');
  await f('seasonTripPanel').locator('summary').press('Enter');
  await f('seasonDays').fill('8');await f('seasonPeople').fill('3');await f('seasonLimit').fill('500000');
  await f('seasonSubmit').press('Enter');
  const lead=page.locator('.season-postcard [data-season-plan]'),guide=page.locator('.season-postcard [data-season-action="highlight-guide"]');
  const applied=await page.locator('.season-applied').innerText();
  assert.match(applied,/500,000|500\s000/);
  await partial('seasonLimit');await page.reload({waitUntil:'domcontentloaded'});
  await invalid('seasonLimit');await visible(f('seasonLimit'),true);
  assert.equal(await page.locator('.season-applied').innerText(),applied);
  await guide.press('Enter');await page.waitForURL(/#\/country\//);await page.goBack();
  await invalid('seasonLimit');await visible(guide,true);
  await lead.press('Enter');await visible(f('seasonLimit'),true);assert.match(page.url(),/#\/seasons$/);
  const seasonClear=f('seasonCapRecovery').getByRole('button');
  if(process.env.ATLAS_CAPTURE){await seasonClear.scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/atlas5113-seasons-'+width+'.png'});}
  await seasonClear.press('Enter');await visible(f('seasonSubmit'),true);
  assert.equal(await f('seasonLimit').getAttribute('aria-invalid'),null);
  assert.equal(await page.locator('.season-applied').innerText(),applied,'clearing draft must not change the already applied budget');
  await f('seasonSubmit').press('Enter');assert.match(await page.locator('.season-applied').innerText(),/No cap/);
  await lead.press('Enter');await page.waitForURL(/#\/planner\//);
  for(const [id,value] of Object.entries({days:'8',people:'3',limit:'0',planMonth:'4'}))assert.equal(await f(id).inputValue(),value);
  await page.goBack();await partial('seasonLimit');await page.reload();await invalid('seasonLimit');
  await f('seasonDiscardDraft').press('Enter');assert.equal(await f('seasonLimit').getAttribute('aria-invalid'),null);assert.match(await page.locator('.season-applied').innerText(),/No cap/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(faults,[]);await page.close();
  console.log(width+'×'+height+': Compare and Seasons keep unfinished cap paused on reload/Back, guides usable, explicit clear and exact planner');
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
