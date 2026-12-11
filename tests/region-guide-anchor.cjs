const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const frame=el=>{
 const r=el.getBoundingClientRect();
 const bars=[document.querySelector('body > header'),document.querySelector('#mobileNav')].map(e=>e.getBoundingClientRect()).filter(b=>b.height&&b.right>r.left&&b.left<r.right);
 return {y:r.top,bottom:r.bottom,visible:r.height>0&&r.top>=-1&&r.bottom<=innerHeight+1&&bars.every(b=>r.bottom<=b.top+1||r.top>=b.bottom-1),focused:document.activeElement===el};
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[900,710],[320,640],[390,844],[844,390],[1100,710],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:width===390?'no-preference':'reduce'}),errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.goto(url+'#/seasons',{waitUntil:'domcontentloaded'});
  if(width===1366)await page.locator('#themeSwitch').click();
  await page.locator('#seasonRegion').selectOption('Asia');
  await page.locator('#seasonCat').selectOption('nature');
  await page.locator('[data-season-month="4"]').press('Enter');
  await page.locator('#seasonTripPanel summary').press('Enter');
  for(const [id,value] of [['seasonDays','8'],['seasonPeople','3'],['seasonLimit','180000']])await page.locator('#'+id).fill(value);
  await page.locator('#seasonTier').selectOption('economy');
  await page.locator('#seasonSubmit').press('Enter');
  const entry=page.getByRole('button',{name:'Regional field guide: Japan',exact:true});
  if(width===390)await entry.click();else await entry.press('Enter');
  await page.waitForURL(/#\/country\/0$/);
  const title=page.locator('#regionalSeasonTitle'),board=page.locator('#regionalSeasons'),picker=board.locator('#regionalSeasonMonth');
  const area=await title.evaluate(frame);
  assert.ok(area.visible&&area.focused,width+'px after opening seasonal guide: '+JSON.stringify(area));
  assert.ok((await picker.evaluate(frame)).visible,width+'px must expose the month control');
  assert.match(await board.innerText(),/8 days · 3 travellers · Economy.*no flights/);
  assert.equal(await picker.inputValue(),'4');
  assert.match(await board.locator('[data-regional-month-name]').innerText(),/April/);
  const cards=board.locator('[data-regional-place]');
  assert.deepEqual(await cards.evaluateAll(els=>els.map(e=>e.dataset.regionalPlace)),['0-8','0-6']);
  if(process.env.ATLAS_SCREENSHOTS){
   const image=cards.first().locator('img[src]').first();
   if(width!==844){
    await image.waitFor({state:'attached'});
    await image.evaluate(e=>e.decode());
   }
   await page.screenshot({path:'/tmp/atlas596-regional-'+width+'.png'});
  }
  await picker.focus();
  await picker.selectOption('11');
  assert.ok(await picker.evaluate(e=>e===document.activeElement));
  assert.match(await board.locator('[data-regional-month-name]').innerText(),/November/);
  await board.locator('[data-regional-action="plan-0-8"]').press('Enter');
  await page.waitForURL(/#\/planner\/0$/);
  for(const [id,value] of Object.entries({hub:'Fujikawaguchiko',planAnchor:'0-8',planMonth:'11',focus:'photo-spots',days:'8',people:'3',tier:'economy',limit:'180000'}))assert.equal(await page.locator('#'+id).inputValue(),value);
  await page.goBack();
  assert.ok(await board.locator('[data-regional-action="plan-0-8"]').evaluate(e=>e===document.activeElement));
  assert.equal(await picker.inputValue(),'11');
  await page.goBack();
  assert.ok(await entry.evaluate(e=>e===document.activeElement));
  assert.equal(await page.locator('#seasonPeople').inputValue(),'3');
  assert.equal(await page.locator('[data-season-month="4"]').getAttribute('aria-pressed'),'true');
  if(width===900){
   await page.goto(url+'#/country/0',{waitUntil:'domcontentloaded'});
   const direct=page.locator('button[onclick="jumpRegionalGuide()"]');
   assert.equal(await direct.count(),1);
   await direct.press('Enter');
   assert.ok((await title.evaluate(frame)).visible&&(await title.evaluate(frame)).focused);
   assert.ok((await picker.evaluate(frame)).visible);
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log(width+'×'+height+': visible seasonal guide/controls, applied brief, exact planner and Back preserved');
  await page.close();
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
