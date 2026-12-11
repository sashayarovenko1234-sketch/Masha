const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[320,640],[390,844],[844,390],[1179,800],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  const f=id=>page.locator('#'+id),rail=f('nav'),trigger=f('atlasSectionToggle'),dialog=f('atlasSectionMenu');
  await page.goto(url+'#/budget/21',{waitUntil:'domcontentloaded'});
  const current=rail.locator('[aria-current="page"]');
  assert.equal((await current.innerText()).trim(),'Budget');
  assert.ok(await current.evaluate(e=>{
   const a=e.getBoundingClientRect(),r=e.closest('nav').getBoundingClientRect();
   return a.left>=r.left-1&&a.right<=r.right+1&&a.top>=r.top-1&&a.bottom<=r.bottom+1;
  }),'an active deep link should be visible in the rail');
  assert.equal(await page.evaluate(()=>scrollY),0);
  if(width<1180){
   assert.ok(await trigger.isVisible());
   await trigger.press('Enter');
   assert.equal(await trigger.getAttribute('aria-expanded'),'true');
   assert.ok(await dialog.isVisible());
   assert.equal((await dialog.locator('[aria-current="page"]').innerText()).trim(),'Budget');
   assert.deepEqual(await dialog.locator('.atlas-section-group h3').allTextContents(),['Explore','Plan your trip','Personal']);
   assert.equal(await dialog.locator('#atlasSectionItems button').count(),10);
   assert.ok(await f('atlasSectionClose').evaluate(e=>e===document.activeElement));
   await page.keyboard.press('Tab');
   assert.ok(await dialog.evaluate(e=>e.contains(document.activeElement)));
   assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth));
   if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas587-menu-'+width+'.png'});
   await page.keyboard.press('Escape');
   assert.equal(await dialog.isVisible(),false);
   assert.ok(await trigger.evaluate(e=>e===document.activeElement));
   await trigger.press('Enter');
   await dialog.getByRole('button',{name:'Compare',exact:true}).press('Enter');
   await page.waitForURL(/#\/compare$/);
   assert.equal(await dialog.isVisible(),false);
   assert.equal(await trigger.getAttribute('aria-expanded'),'false');
   assert.ok(await f('app').evaluate(e=>e===document.activeElement));
   assert.equal((await current.innerText()).trim(),'Compare');
   await page.goBack();
   await page.waitForURL(/#\/budget\/21$/);
   assert.equal((await current.innerText()).trim(),'Budget');
   await trigger.press('Enter');
   await page.setViewportSize({width:1180,height:800});
   assert.equal(await trigger.isVisible(),false);
   assert.equal(await dialog.isVisible(),false);
   assert.ok(await current.evaluate(e=>e===document.activeElement));
  }else{
   assert.equal(await trigger.isVisible(),false);
   assert.equal(await dialog.isVisible(),false);
   assert.ok(await rail.getByRole('button',{name:'Compare',exact:true}).isVisible());
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(faults,[]);
  console.log(width+'×'+height+': active rail, menu layout, keyboard/focus, navigation and breakpoint passed');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
