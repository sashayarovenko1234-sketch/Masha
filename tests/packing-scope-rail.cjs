const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const inRail=el=>{
 const rail=el.closest('.atlas-prep-route-stops'),r=el.getBoundingClientRect(),b=rail.getBoundingClientRect();
 return r.top>=b.top-1&&r.bottom<=b.bottom+1;
};
const clearFocus=el=>{
 const r=el.getBoundingClientRect();
 const blockers=[...document.querySelectorAll('body > header,#mobileNav')].map(e=>e.getBoundingClientRect()).filter(b=>b.height&&b.right>r.left&&b.left<r.right);
 return document.activeElement===el&&r.top>=-1&&r.bottom<=innerHeight+1&&blockers.every(b=>r.bottom<=b.top+1||r.top>=b.bottom-1);
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[600,500],[320,640],[390,844],[844,390],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.goto(url+'#/planner/0',{waitUntil:'domcontentloaded'});
  await page.locator('#days').fill('30');
  await page.locator('#routeMode').selectOption('multi');
  await page.locator('#maxHubs').selectOption('4');
  await page.locator('#plannerPrep').click();
  await page.waitForURL(/#\/essentials\/0$/);
  const scope=page.getByRole('group',{name:'Packing scope'});
  const all=scope.locator('[data-prep-route=""]'),last=scope.locator('[data-prep-route]').last();
  assert.ok(await scope.locator('[data-prep-route]').count()>=10);
  const id=await last.getAttribute('data-prep-route'),name=await last.locator('span').innerText();
  await last.scrollIntoViewIfNeeded();
  await last.click();
  assert.ok(await last.evaluate(inRail),width+'px: selected last stop must not be clipped inside rebuilt picker');
  assert.ok(await last.evaluate(clearFocus));
  assert.equal(await last.getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#prepPlace').inputValue(),id);
  assert.equal(await page.locator('.atlas-prep-hero-image .atlas-photo').getAttribute('data-photo-id'),id);
  const summary=page.locator('#prepScopeSummary');
  assert.equal(await summary.locator('strong').innerText(),name);
  assert.match(await summary.locator('small').innerText(),/Day \d+/);
  if(process.env.ATLAS_SCREENSHOTS){await summary.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));await page.screenshot({path:'/tmp/atlas-packing-scope-'+width+'.png'});}
  await summary.getByRole('button',{name:'Open selected checklist',exact:true}).click();
  const heading=page.locator('#packTitle'),check=page.locator('#packing input[type="checkbox"]').first();
  assert.equal(await heading.innerText(),name);
  assert.ok(await heading.evaluate(clearFocus));
  await check.check();
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await last.getAttribute('aria-pressed'),'true');
  assert.ok(await last.evaluate(inRail),'reload should restore active stop within inner rail');
  assert.ok(await check.isChecked());
  const otherMonth=await page.locator('#month').inputValue()==='2'?'3':'2'; await page.locator('#month').selectOption(otherMonth);
  assert.equal(await last.getAttribute('aria-pressed'),'true');
  assert.ok(await last.evaluate(inRail),'month change should reveal the same stop');
  assert.match(await summary.locator('small').innerText(),/February|March/);
  assert.equal(await check.isChecked(),false);
  await all.click();
  assert.equal(await all.getAttribute('aria-pressed'),'true');
  assert.ok(await all.evaluate(inRail));
  assert.ok(await all.evaluate(clearFocus));
  assert.equal(await heading.innerText(),'Whole itinerary');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log(width+'×'+height+': scoped photo/checklist, visible stop, reload, month isolation and whole route passed');
  await page.close();
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
