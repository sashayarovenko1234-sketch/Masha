const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,640]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<600,offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  await page.goto(url+'#/country/1',{waitUntil:'domcontentloaded'});
  const tab=name=>page.locator('[data-country-tab="'+name+'"]');
  async function check(name,tap=false){
   const button=tab(name);
   await button.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
   const previousY=await button.evaluate(e=>e.getBoundingClientRect().top);
   if(tap)await button.tap();else await button.press('Enter');
   const next=await button.evaluate(e=>{
    const r=e.getBoundingClientRect(),nav=document.querySelector('#mobileNav');
    const top=innerWidth<=1000?document.querySelector('body > header').getBoundingClientRect().bottom:0;
    const bottom=nav?.getClientRects().length?nav.getBoundingClientRect().top:innerHeight;
    return {y:r.top,scroll:window.scrollY,shown:r.top>=top&&r.bottom<=bottom,focus:document.activeElement===e};
   });
   assert.ok(next.shown&&next.focus,name+' must remain visible and keyboard focused, before='+previousY+', after='+next.y);
   assert.ok(Math.abs(next.y-previousY)<40||next.scroll===0&&next.y<previousY,name+' should keep its position unless the page reaches the top, before='+previousY+', after='+next.y);
   assert.equal(await button.getAttribute('aria-pressed'),'true');
   assert.equal(await button.getAttribute('aria-controls'),'profile');
   assert.equal(await page.locator('[data-country-tab][aria-pressed="true"]').count(),1);
  }
  await check('Places');
  await page.locator('#countryHubFilter').selectOption({label:'Vladivostok'});
  await page.locator('#countryCategoryFilter').selectOption('nature');
  await check('Statistics',width<600);
  assert.match(await page.locator('#profile').innerText(),/Local catalog statistics/);
  await check('Map');
  assert.equal(await page.locator('#countryHubFilter').inputValue(),'Vladivostok');
  assert.equal(await page.locator('#countryCategoryFilter').inputValue(),'nature');
  assert.ok(await page.locator('#map').isVisible());
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await tab('Map').getAttribute('aria-pressed'),'true');
  assert.ok(await tab('Map').evaluate(e=>e===document.activeElement));
  await check('Overview');
  if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas-country-section-'+width+'.png'});
  await check('Seasons');
  assert.match(await page.locator('#profile').innerText(),/Suggested months for Russia/);
  assert.ok(await page.getByRole('navigation',{name:'Country guide sections'}).isVisible());
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(faults,[]);
  console.log(width+'×'+height+': section anchoring, keyboard, filters and reload passed');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
