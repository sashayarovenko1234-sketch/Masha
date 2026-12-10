const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,640]]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  async function check(path,action,dest,verify){
   await page.goto(url+path,{waitUntil:'domcontentloaded'});
   const button=page.locator('#app').getByRole('button',{name:action,exact:true});
   const label=await button.innerText();
   await button.scrollIntoViewIfNeeded();
   await button.press('Enter');
   await page.waitForURL(u=>u.hash.startsWith(dest));
   await verify?.();
   await page.goBack();
   await page.waitForURL(u=>u.hash===path);
   assert.equal(await button.evaluate(e=>document.activeElement===e),true,'Back should return keyboard focus to '+label+' from '+dest);
   assert.equal(await button.evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}),true,label+' should remain in view');
  }
  await check('#/country/21','Plan this trip','#/planner',async()=>assert.equal(await page.locator('#country').inputValue(),'21'));
  await check('#/country/21','Budget','#/budget',async()=>assert.equal(await page.locator('#country').inputValue(),'21'));
  await check('#/place/21-4','Plan the domestic trip','#/planner',async()=>{
   assert.equal(await page.locator('#country').inputValue(),'21');
   assert.equal(await page.locator('#hub').inputValue(),'Lisbon');
   assert.equal(await page.locator('#planAnchor').inputValue(),'21-4');
  });
  await check('#/place/21-4','Open packing checklist','#/essentials');
  await check('#/place/21-4','Open area map','#/country/21',async()=>assert.ok(await page.locator('#map').isVisible()));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  if(process.env.ATLAS_SCREENSHOTS){
   const section=page.locator('.atlas-field-budget');
   await section.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
   await page.screenshot({path:'/tmp/atlas-guide-return-'+width+'.png'});
  }
  console.log(width+'×'+height+': country and place actions return focus and preserve the trip destination');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
