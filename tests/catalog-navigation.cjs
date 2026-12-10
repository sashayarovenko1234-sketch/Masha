const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,568]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  await page.goto(url+'#/explore',{waitUntil:'domcontentloaded'});
  const more=page.locator('#catalogMore button'), cards=page.locator('#results .catalog-guide-open');
  const first=cards.first();
  await first.press('Enter');
  await page.waitForURL(/#\/country\//);
  await page.goBack();
  assert.ok(await first.evaluate(el=>el===document.activeElement),'Back must restore focus to the country result');
  await more.press('Enter');
  assert.equal(await cards.count(),40);
  assert.ok(await cards.nth(24).evaluate(el=>el===document.activeElement),'Show more must move focus to first added result');
  await cards.nth(30).press('Enter');
  await page.waitForURL(/#\/country\//);
  await page.goBack();
  assert.equal(await cards.count(),40);
  assert.ok(await cards.nth(30).evaluate(el=>el===document.activeElement),'pagination and focus restored together');
  const q=page.locator('#q'), filters=page.locator('#catalogFilterToggle');
  if(width<=900){
   assert.ok(await q.evaluate(el=>el.getBoundingClientRect().top+scrollY<550),'search starts on the first mobile screen');
   assert.equal(await filters.getAttribute('aria-expanded'),'false');
   await filters.press('Enter');
   assert.equal(await filters.getAttribute('aria-expanded'),'true');
  }
  await page.locator('#catalogType').selectOption('places');
  await page.locator('#catalogMedia').selectOption('photos');
  await page.locator('#listView').press('Enter');
  await q.fill('jeronimos');
  let guide=page.getByRole('button',{name:'Explore Jerónimos Monastery',exact:true});
  assert.equal(await guide.count(),1,'search matches accents from a plain keyboard');
  await guide.press('Enter');
  await page.waitForURL(/#\/place\/21-4$/);
  await page.goBack();
  assert.ok(await guide.evaluate(el=>el===document.activeElement));
  assert.equal(await q.inputValue(),'jeronimos');
  assert.equal(await page.locator('#catalogMedia').inputValue(),'photos');
  assert.equal(await page.locator('#listView').getAttribute('aria-pressed'),'true');
  if(width<=900)assert.equal(await filters.getAttribute('aria-expanded'),'true');
  await page.getByRole('button',{name:'Reset filters',exact:true}).press('Enter');
  assert.ok(await q.evaluate(el=>el===document.activeElement));
  assert.equal(await q.inputValue(),'');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(faults,[]);
  await page.close();
  console.log(width+'×'+height+': catalog return, load-more focus, search and filter controls verified');
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
