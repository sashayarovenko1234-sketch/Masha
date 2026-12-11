const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const inView=el=>{
 const r=el.getBoundingClientRect();
 const blockers=[...document.querySelectorAll('body > header,#mobileNav')].map(e=>e.getBoundingClientRect()).filter(b=>b.height&&b.right>r.left&&b.left<r.right);
 const rail=el.closest('#mapCountries')?.getBoundingClientRect();
 return r.top>=-1&&r.bottom<=innerHeight+1&&(!rail||(r.top>=rail.top-1&&r.bottom<=rail.bottom+1))&&blockers.every(b=>r.bottom<=b.top+1||r.top>=b.bottom-1);
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[320,640],[390,844],[844,390],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.goto(url+'#/map',{waitUntil:'domcontentloaded'});
  await page.locator('#mapQuery').fill('Japan');
  const japan=page.getByRole('button',{name:'Focus map on Japan',exact:true});
  await japan.click();
  const link=page.getByRole('button',{name:'Open Japan postcard',exact:true});
  assert.equal(await link.count(),1,width+'px: selected directory entry must expose its postcard action');
  assert.equal(await japan.getAttribute('aria-pressed'),'true');
  assert.ok(await japan.evaluate(e=>document.activeElement===e));
  assert.ok(await japan.evaluate(inView));
  assert.ok(await link.evaluate(inView),'postcard action is immediately visible after selection');
  assert.equal(await link.getAttribute('aria-controls'),'mapFocusInfo');
  await page.keyboard.press('Tab');
  assert.ok(await link.evaluate(el=>document.activeElement===el));
  if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas-world-directory-'+width+'.png'});
  await page.keyboard.press('Enter');
  const title=page.locator('#worldPostcardTitle');
  assert.equal(await title.innerText(),'Japan');
  assert.ok(await title.evaluate(e=>e===document.activeElement));
  assert.ok(await title.evaluate(inView),'postcard title stays within usable view');
  const photo=page.locator('.world-postcard .atlas-photo');
  assert.ok(await photo.evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
  const guide=page.getByRole('button',{name:'Open country guide',exact:true});
  await guide.click();
  await page.waitForURL(/#\/country\/0$/);
  await page.goBack();
  assert.ok(await guide.evaluate(e=>e===document.activeElement));
  assert.equal(await page.locator('#mapQuery').inputValue(),'Japan');
  assert.equal(await japan.getAttribute('aria-pressed'),'true');
  assert.equal(await link.count(),1);
  await page.locator('#mapQuery').fill('');
  const vietnam=page.getByRole('button',{name:'Focus map on Vietnam',exact:true});
  await vietnam.click();
  const later=page.getByRole('button',{name:'Open Vietnam postcard',exact:true});
  assert.equal(await link.count(),0);
  assert.ok(await vietnam.evaluate(inView));
  assert.ok(await later.evaluate(inView),'action must stay visible inside a scrolled multi-country directory');
  const country=page.locator('#worldPostcardTitle');
  assert.equal(await country.innerText(),'Vietnam');
  await page.locator('#mapRegion').selectOption('Oceania');
  assert.equal(await later.count(),0);
  assert.equal(await country.count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log(width+'×'+height+': reachable postcard in directory and deep scroll, actual photo, focus, guide/Back and filter passed');
  await page.close();
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
