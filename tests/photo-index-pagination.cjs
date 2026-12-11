const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const inFrame=el=>{
 const r=el.getBoundingClientRect();
 const bars=[document.querySelector('body > header'),document.querySelector('#mobileNav')].map(e=>e.getBoundingClientRect()).filter(b=>b.height&&b.right>r.left&&b.left<r.right);
 return {y:r.top,bottom:r.bottom,visible:r.height>0&&r.top>=-1&&r.bottom<=innerHeight+1&&bars.every(b=>r.bottom<=b.top+1||r.top>=b.bottom-1),focused:document.activeElement===el};
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[320,640],[390,844],[844,390],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:width===390?'no-preference':'reduce'}),errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.goto(url,{waitUntil:'domcontentloaded'});
  if(width===1366)await page.locator('#themeSwitch').click();
  const index=page.locator('#homePhotoCoverage'),title=index.locator('#photoCoverageShelfTitle'),summary=index.locator('summary');
  const results=index.locator('#photoCoverageResults'),range=index.locator('.photo-shelf-status');
  const byPage=(move)=>index.locator('[data-photo-shelf-page='+move+']');
  const top=(move)=>index.locator('[data-photo-shelf-top-page='+move+']');
  const card=(index=0)=>results.locator('[data-coverage-country]').nth(index);
  await summary.click();
  const first=await card().getAttribute('data-coverage-country');
  assert.match(await range.innerText(),/Countries 1–6 of 40/);
  assert.equal(await byPage('previous').isDisabled(),true);
  await byPage('next').click();
  const area=await title.evaluate(inFrame);
  assert.ok(area.visible&&area.focused,width+'px after page change: '+JSON.stringify(area));
  assert.equal(await title.getAttribute('aria-describedby'),'photoCoverageRange');
  assert.ok((await index.locator('.photo-shelf-resultsbar').evaluate(inFrame)).visible);
  assert.match(await range.innerText(),/Countries 7–12 of 40/);
  assert.notEqual(await card().getAttribute('data-coverage-country'),first);
  await page.keyboard.press('Tab');
  assert.ok(await top('previous').evaluate(e=>e===document.activeElement));
  await page.keyboard.press('Enter');
  assert.match(await range.innerText(),/Countries 1–6 of 40/);
  assert.equal(await top('previous').isDisabled(),true);
  assert.equal(await card().getAttribute('data-coverage-country'),first);
  await top('next').click();
  assert.ok((await title.evaluate(inFrame)).visible);
  if(process.env.ATLAS_SCREENSHOTS){
   const thumbnail=card().locator('img[src]');
   await thumbnail.waitFor({state:'attached'});
   await thumbnail.evaluate(img=>img.decode());
   await page.screenshot({path:'/tmp/atlas595-photo-results-'+width+'.png'});
  }
  const second=await card().getAttribute('data-coverage-country');
  await card().click();
  assert.ok(page.url().endsWith('#/country/'+second));
  await page.goBack();
  assert.ok(await card().evaluate(e=>document.activeElement===e));
  assert.match(await range.innerText(),/Countries 7–12 of 40/);
  if(width===320){
   for(let p=3;p<=7;p++)await top('next').press('Enter');
   assert.match(await range.innerText(),/Countries 37–40 of 40/);
   assert.equal(await top('next').isDisabled(),true);
   assert.equal(await byPage('next').isDisabled(),true);
   assert.equal(await results.locator('[data-coverage-country]').count(),4);
   assert.equal(await results.locator('.photo-shelf-credit a').count(),8);
  }
  const query=index.getByRole('searchbox',{name:'Country, city or place'});
  await query.fill('Louvre Abu Dhabi');
  assert.equal(await results.locator('[data-coverage-country]').count(),1);
  assert.equal(await index.locator('[data-coverage-match="14-8"]').count(),1);
  assert.equal(await top('next').count(),0);
  assert.match(await title.innerText(),/Matching countries/);
  assert.match(await range.innerText(),/1 country/);
  await query.fill('no fictitious results zzz');
  assert.equal(await results.locator('[data-coverage-country]').count(),0);
  assert.match(await range.innerText(),/No countries match these filters/);
  await index.getByRole('button',{name:'Clear filters',exact:true}).click();
  assert.ok((await query.evaluate(inFrame)).visible&&(await query.evaluate(inFrame)).focused);
  assert.match(await range.innerText(),/Countries 1–6 of 40/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log(width+'×'+height+': visible result focus, top and bottom pagination, search, guide and Back passed');
  await page.close();
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
