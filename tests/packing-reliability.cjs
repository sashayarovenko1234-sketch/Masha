const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[390,844],[320,568],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce',acceptDownloads:true});
  await page.addInitScript(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key.startsWith('atlas.packed.v2:'))throw new DOMException('Storage blocked for checklist test','QuotaExceededError');return original.call(this,key,value);};});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  await page.goto(url+'#/essentials/1',{waitUntil:'domcontentloaded'});
  const check=page.locator('#packing input[type="checkbox"]').first();
  const status=page.locator('#packStatus');
  await check.check();
  assert.match(await status.textContent(),/not saved in this browser/i,'a rejected save must not claim persistence');
  const promise=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download packing list',exact:true}).press('Enter');
  const download=await promise;
  const exported=await fs.readFile(await download.path(),'utf8');
  assert.ok(exported.includes('[x] '+await check.inputValue()));
  const topJump=page.getByRole('button',{name:'Open packing list',exact:true});
  await topJump.press('Enter');
  const title=page.locator('#packTitle');
  assert.ok(await title.evaluate(e=>document.activeElement===e&&e.getBoundingClientRect().top>=85&&e.getBoundingClientRect().top<innerHeight-65));
  assert.match(await page.locator('#prepQuickCount').textContent(),/^1 \/ .* packed$/);
  const reset=page.getByRole('button',{name:'Reset this list',exact:true});
  await reset.press('Enter');
  assert.equal(await check.isChecked(),false);
  const undo=page.getByRole('button',{name:'Undo reset',exact:true});
  assert.ok(await undo.evaluate(e=>document.activeElement===e));
  await undo.press('Enter');
  assert.equal(await check.isChecked(),true);
  assert.ok(await reset.evaluate(e=>document.activeElement===e));
  assert.match(await status.textContent(),/not saved in this browser/i);
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await check.isChecked(),false,'the test browser deliberately denies checklist persistence');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(faults,[]);
  await page.close();
  console.log(width+'×'+height+': honest storage status, export, checklist jump and undo verified');
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
