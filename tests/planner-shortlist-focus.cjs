const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const inView=el=>{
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
  const section=page.getByRole('region',{name:'Must-visit places'});
  const rows=section.locator('[data-shortlist-row]');
  const row=id=>section.locator('[data-shortlist-row="'+id+'"]');
  const removal=r=>r.getByRole('button',{name:/^Remove /});
  const add=section.getByRole('button',{name:'Add',exact:true});
  const select=section.locator('#addPlanShortlist');
  const before=await page.locator('#days').inputValue(), people=await page.locator('#people').inputValue();
  const ids=['0-1','0-2','0-3','0-4','0-5','0-6'];
  for(const id of ids){await select.selectOption(id);await add.click();}
  assert.equal(await rows.count(),ids.length);
  const last=row(ids.at(-1)), action=last.locator('[data-must-visit-priority]');
  await action.click();
  assert.equal(await rows.first().getAttribute('data-shortlist-row'),ids.at(-1));
  assert.ok(await action.evaluate(inView),width+'px: promoted row focus must be visible');
  assert.match(await section.locator('#plannerShortlistNotice').innerText(),/moved to first/);
  if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas-planner-shortlist-'+width+'.png'});
  await removal(last).press('Enter');
  assert.equal(await last.count(),0);
  assert.ok(await removal(row(ids[0])).evaluate(inView),'remove should keep focus in the adjacent row');
  assert.match(await section.locator('#plannerShortlistNotice').innerText(),/removed from this trip/);
  await removal(rows.last()).click();
  assert.ok(await removal(row(ids[3])).evaluate(inView),'last-row remove should fall back to previous row');
  if(width===320){
   while(await rows.count())await removal(rows.first()).click();
   assert.ok(await select.evaluate(inView),'final removal should reveal the Add field');
   await select.selectOption('0-6');
   await add.press('Enter');
   assert.ok(await select.evaluate(inView),'Add should retain accessible visible focus');
   for(const id of ['0-0','0-1','0-2','0-3','0-4','0-5','0-7']){await select.selectOption(id);await add.click();}
   assert.equal(await select.count(),0,'Add field is removed at eight places');
   assert.ok(await removal(row('0-7')).evaluate(inView),'the final Add keeps visible focus on the new row');
   assert.match(await section.locator('.planner-shortlist-summary').innerText(),/8\/8 places selected/);
   await page.locator('#days').fill('0');
   assert.match(await section.locator('.planner-shortlist-summary').innerText(),/Schedule paused/);
   assert.equal(await rows.count(),8);
   assert.equal(await section.locator('[data-shortlist-state="pending"]').count(),8);
   await removal(row('0-7')).click();
   assert.ok(await removal(row('0-5')).evaluate(inView));
   await page.locator('#days').fill(before);
   assert.equal(await section.locator('[data-shortlist-state="pending"]').count(),0);
  }
  assert.equal(await page.locator('#days').inputValue(),before);
  assert.equal(await page.locator('#people').inputValue(),people);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log(width+'×'+height+': top-priority move, adjacent/last removal, preserved brief and visible focus passed');
  await page.close();
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
