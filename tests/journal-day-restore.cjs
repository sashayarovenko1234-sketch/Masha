const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const insideRail=el=>{
 const r=el.getBoundingClientRect(),rail=el.closest('.journal-days').getBoundingClientRect();
 return r.left>=rail.left-1&&r.right<=rail.right+1;
};
const clearFocus=el=>{
 const r=el.getBoundingClientRect();
 const blockers=[...document.querySelectorAll('body > header,#mobileNav')].map(e=>e.getBoundingClientRect()).filter(b=>b.height&&b.right>r.left&&b.left<r.right);
 return document.activeElement===el&&r.top>=-1&&r.bottom<=innerHeight+1&&blockers.every(b=>r.bottom<=b.top+1||r.top>=b.bottom-1);
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[320,640],[390,844],[844,390],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.goto(url+'#/planner/0',{waitUntil:'domcontentloaded'});
  const index=page.getByRole('navigation',{name:'Jump to an itinerary day'});
  const days=page.locator('#days'), picker=index.locator('#journalPickDay');
  const current=index.locator('[aria-current=step]');
  const check=async day=>{
   assert.equal(await current.getAttribute('data-journal-day'),String(day));
   assert.ok(await current.evaluate(insideRail), width+'px: Day '+day+' must be visible within journal rail');
  };
  await days.fill('60');
  await index.locator('[data-journal-day="60"]').click();
  await check(60);
  await page.locator('#journal-day-60 .journal-return').click();
  assert.ok(await current.evaluate(clearFocus));
  await page.reload({waitUntil:'domcontentloaded'});
  await check(60);
  assert.match(await index.locator('#journalCurrentPosition').innerText(),/Day 60 of 60/);
  assert.match(await index.locator('#journalCurrentDetail').innerText(),/Flexible/);
  assert.equal(await picker.inputValue(),'60');
  if(process.env.ATLAS_SCREENSHOTS){await index.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));await page.screenshot({path:'/tmp/atlas-journal-restored-'+width+'.png'});}
  await picker.selectOption('4');
  await check(60);
  await index.getByRole('button',{name:'Go to day',exact:true}).press('Enter');
  await check(4);
  const title=page.locator('#journal-day-title-4');
  assert.ok(await title.evaluate(clearFocus));
  assert.equal(await picker.inputValue(),'4');
  await page.locator('#journal-day-4 .journal-return').press('Enter');
  assert.ok(await current.evaluate(clearFocus));
  const stop=page.locator('#journal-day-4 [data-plan-stop]').first();
  if(await stop.count()){
   await stop.click();
   await page.waitForURL(/#\/place\//);
   await page.goBack();
   await check(4);
   assert.ok(await stop.evaluate(clearFocus));
  }
  await days.fill('60');
  await picker.selectOption('42');
  await index.getByRole('button',{name:'Go to day',exact:true}).press('Enter');
  await days.fill('35');
  await check(35);
  assert.equal(await picker.inputValue(),'35');
  await days.fill('2');
  await check(2);
  assert.equal(await picker.count(),0,'short trips do not need a day picker');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log(width+'×'+height+': stored chip, long trip jump, return, guide Back and shorter itinerary passed');
  await page.close();
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
