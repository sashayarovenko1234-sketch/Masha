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
  await page.goto(url+'#/seasons',{waitUntil:'domcontentloaded'});
  const f=id=>page.locator('#'+id), title=f('seasonResultsTitle'), jump=f('seasonShowResults'),calendar=f('seasonCalendarTitle'),apply=f('seasonSubmit');
  const april=page.locator('[data-season-month="4"]');
  await april.press('Enter');assert.ok(await april.evaluate(e=>document.activeElement===e),'changing month keeps focus on calendar');
  await f('seasonRegion').selectOption('Asia');await f('seasonCat').selectOption('nature');
  assert.match(await jump.innerText(),/View April suggestions/);
  await jump.press('Enter');await visible(title,true);
  await page.getByRole('button',{name:'Back to calendar'}).press('Enter');await visible(calendar,true);
  await page.getByRole('button',{name:'View April suggestions'}).press('Enter');
  await page.getByRole('button',{name:'Add a trip budget'}).press('Enter');await visible(f('seasonLimit'),true);
  await f('seasonDays').fill('8');await f('seasonPeople').fill('3');
  await f('seasonTier').selectOption('economy');await f('seasonLimit').fill('300000');
  await apply.scrollIntoViewIfNeeded();await apply.press('Enter');
  await visible(title,true);await visible(page.locator('.season-result-month'));await visible(page.locator('.season-applied'));
  await visible(page.getByRole('button',{name:'Adjust trip budget'}));
  assert.match(await title.textContent(),/^April · \d+ suggested/);
  assert.match(await page.locator('.season-applied').innerText(),/8 days · 3 travellers · Economy/);
  assert.match(await page.locator('.season-applied').innerText(),/300,000|300 000/);
  assert.match(await page.locator('.season-result-scope').innerText(),/Asia\s+Nature/);
  if(process.env.ATLAS_CAPTURE)await page.screenshot({path:'/tmp/atlas5110-season-'+width+'.png'});
  const plan=page.locator('.season-postcard [data-season-plan]'),id=await plan.getAttribute('data-season-plan');
  const total=Number(await page.locator('.season-postcard [data-season-total]').getAttribute('data-season-total'));
  await plan.press('Enter');await page.waitForURL(new RegExp('#/planner/'+id+'$'));
  for(const [key,val] of Object.entries({focus:'nature',planMonth:'4',days:'8',people:'3',tier:'economy',limit:'300000'}))assert.equal(await f(key).inputValue(),val);
  assert.equal(Number((await page.locator('.plan-budget>strong').textContent()).replace(/\D/g,'')),total);
  await page.goBack();await visible(plan,true);
  await page.getByRole('button',{name:'Adjust trip budget'}).press('Enter');await visible(f('seasonLimit'),true);
  await f('seasonPeople').fill('0');await apply.press('Enter');await visible(f('seasonPeople'),true);
  assert.match(await page.locator('.season-applied').innerText(),/3 travellers/);
  await f('seasonPeople').fill('3');await f('seasonLimit').fill('0');await apply.press('Enter');
  await visible(title,true);assert.match(await page.locator('.season-applied').innerText(),/No cap/);
  await page.reload({waitUntil:'domcontentloaded'});await visible(title,true);
  assert.equal(await f('seasonRegion').inputValue(),'Asia');assert.equal(await f('seasonCat').inputValue(),'nature');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(faults,[]);
  console.log(width+'×'+height+': calendar, apply, visible suggestions, exact planner total, Back, invalid and no cap');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
