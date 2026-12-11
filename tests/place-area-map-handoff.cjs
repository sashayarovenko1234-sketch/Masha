const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,640]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  async function check(id,pin,city){
   await page.goto(url+'#/place/'+id,{waitUntil:'domcontentloaded'});
   const original=await page.locator('#app h1').innerText();
   const trigger=page.getByRole('button',{name:'Open area map',exact:true});
   const title=page.locator('#countryMapPreviewTitle');
   const preview=page.locator('[data-map-preview="'+id+'"]');
   await trigger.press('Enter');
   await page.waitForURL(u=>u.hash==='#/country/'+id.split('-')[0]);
   assert.equal(await title.innerText(),original,'area map must show the place that launched it');
   assert.equal(await page.locator('#countryHubFilter').inputValue(),city);
   assert.equal(await page.locator('#countryCategoryFilter').inputValue(),'all');
   assert.equal(await page.locator('[data-map-subject="'+id+'"]').getAttribute('aria-pressed'),'true');
   assert.equal(await preview.locator('.country-map-preview-pill').textContent(),pin?'Verified site':'Approximate area only');
   assert.equal(await page.locator('[data-site-pin="'+id+'"]').count(),pin?1:0);
   if(!pin)assert.match(await preview.textContent(),/exact position is not verified/);
   assert.ok(await title.evaluate(e=>{
    const r=e.getBoundingClientRect(),nav=document.querySelector('#mobileNav'),narrow=innerWidth<=1000;
    const top=narrow?document.querySelector('body > header').getBoundingClientRect().bottom:0;
    const bottom=nav?.getClientRects().length?nav.getBoundingClientRect().top:innerHeight;
    return document.activeElement===e&&r.top>=top&&r.bottom<=bottom;
   }), 'selected place heading should be visible and keyboard focused');
   assert.ok(await preview.locator('img').evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
   const mapJump=preview.getByRole('button',{name:'View map above',exact:true});
   if(process.env.ATLAS_SCREENSHOTS&&id==='1-3')await page.screenshot({path:'/tmp/atlas-place-area-map-'+width+'.png'});
   await mapJump.press('Enter');
   assert.equal(await page.evaluate(()=>document.activeElement.id),'map');
   assert.equal(await title.innerText(),original);
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await title.innerText(),original);
   await page.goBack();
   assert.ok(await trigger.evaluate(e=>document.activeElement===e));
   assert.equal(new URL(page.url()).hash,'#/place/'+id);
  }
  await check('21-4',true,'Lisbon');
  await check('1-2',false,'Vladivostok');
  await check('1-3',true,'Vladivostok');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(faults,[]);
  console.log(width+'×'+height+': correct city and place, precision, visible focus, reload and Back passed');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
