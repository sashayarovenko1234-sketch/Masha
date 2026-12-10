const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[390,844],[320,568],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  await page.goto(url+'#/country/1',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Vladivostok 7 places/}).press('Enter');
  await page.locator('#countryViewMap').press('Enter');
  const picker=page.locator('[data-map-subject="1-2"]'),title=page.locator('#countryMapPreviewTitle'),preview=page.locator('#countryMapPreview');
  await picker.evaluate(el=>el.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));
  await picker.press('Enter');
  assert.match(await title.innerText(),/Glass Beach/);
  if(width<=770){
   assert.ok(await title.evaluate(e=>document.activeElement===e&&e.getBoundingClientRect().top>=85&&e.getBoundingClientRect().bottom<innerHeight-65),'selecting a map place must expose the updated preview on a phone');
   assert.ok(await preview.locator('.country-map-preview-image').evaluate(e=>{
    const rect=e.getBoundingClientRect();return rect.top>=85&&rect.bottom<innerHeight-65;
   }),'selected photograph must also be on screen');
   await preview.getByRole('button',{name:'Choose another place'}).press('Enter');
   assert.ok(await picker.evaluate(e=>document.activeElement===e));
   await picker.press('Enter');
  }else{
   assert.ok(await picker.evaluate(e=>document.activeElement===e),'desktop remains in the adjacent picker');
  }
  assert.equal(await picker.getAttribute('aria-controls'),'countryMapPreview');
  assert.equal(await picker.getAttribute('aria-pressed'),'true');
  await preview.getByRole('button',{name:'Plan around Glass Beach'}).press('Enter');
  await page.waitForURL(/#\/planner\/1$/);
  for(const [id,value] of [['hub','Vladivostok'],['planAnchor','1-2'],['focus','beaches']])assert.equal(await page.locator('#'+id).inputValue(),value);
  await page.goBack();
  assert.ok(await page.locator('#countryMapPlacePlan').evaluate(el=>el===document.activeElement));
  assert.equal(await picker.getAttribute('aria-pressed'),'true');
  await page.goto(url+'#/country/20');
  await page.getByRole('button',{name:/^Barcelona 4 places/}).press('Enter');
  await page.locator('#countryViewMap').press('Enter');
  await page.locator('#countryCategoryFilter').selectOption('nightlife');
  assert.equal(await preview.locator('[data-map-preview]').count(),0);
  const clear=preview.getByRole('button',{name:'Show all categories'});
  await clear.press('Enter');
  assert.equal(await page.locator('#countryCategoryFilter').inputValue(),'all');
  assert.equal(await page.locator('[data-map-subject]').count(),4);
  assert.ok(await page.locator('#countryCategoryFilter').evaluate(e=>e===document.activeElement));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(faults,[]);
  await page.close();
  console.log(width+'×'+height+': map selection visibility, nearby controls, clear filter and planner Back verified');
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
