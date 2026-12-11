const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {readFile}=require('node:fs/promises');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const visible=el=>{
 const r=el.getBoundingClientRect();
 const blockers=[...document.querySelectorAll('body > header,#mobileNav')].map(e=>e.getBoundingClientRect()).filter(b=>b.height&&b.right>r.left&&b.left<r.right);
 return r.width>0&&r.height>0&&r.top>=-1&&r.bottom<=innerHeight+1&&blockers.every(b=>r.bottom<=b.top+1||r.top>=b.bottom-1);
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[320,640],[390,844],[600,500],[844,390],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.goto(url+'#/essentials/0',{waitUntil:'domcontentloaded'});
  const check=page.locator('#packing input[type="checkbox"]').first();
  const reset=page.locator('#resetPackedAction'),undo=page.locator('#undoPackedAction'),note=page.locator('#packResetStatus');
  await check.check();
  await reset.evaluate(el=>{
   const footer=document.querySelector('#mobileNav').getBoundingClientRect(),r=el.getBoundingClientRect();
   scrollBy(0,r.bottom-(footer.height?footer.top:innerHeight)+7);
  });
  assert.ok(await reset.evaluate(visible));
  await reset.click();
  assert.ok(await undo.evaluate(visible),width+'px: Undo must not be hidden behind mobile navigation');
  assert.ok(await undo.evaluate(e=>document.activeElement===e));
  assert.equal(await check.isChecked(),false);
  assert.match(await note.innerText(),/Cleared 1 checkmark/);
  assert.ok(await note.evaluate(visible));
  if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas-packing-recovery-'+width+'.png'});
  await page.keyboard.press('Enter');
  assert.equal(await check.isChecked(),true);
  assert.equal(await undo.isVisible(),false);
  assert.match(await note.innerText(),/Restored 1 checkmark/);
  assert.ok(await reset.evaluate(visible));
  assert.ok(await reset.evaluate(e=>document.activeElement===e));
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await check.isChecked(),true);
  if(width===320){
   await page.evaluate(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key.startsWith('atlas.packed.v2:'))throw Error('refused test write');return set.call(this,key,value);};});
   await reset.press('Enter');
   assert.ok(await undo.evaluate(visible));
   assert.match(await note.innerText(),/not saved in this browser/i);
   const downloadPromise=page.waitForEvent('download');
   await page.getByRole('button',{name:'Download packing list',exact:true}).click();
   const text=await readFile(await (await downloadPromise).path(),'utf8');
   assert.match(text,/ATLAS TRAVEL \| Packing list/);
   assert.doesNotMatch(text,/\[x\]/);
   await undo.press('Enter');
   assert.equal(await check.isChecked(),true);
   assert.match(await note.innerText(),/Restored 1 checkmark.*not saved in this browser/i);
   await reset.press('Enter');
   await check.check();
   assert.equal(await undo.isVisible(),false,'fresh edits invalidate pending undo');
   assert.equal((await note.innerText()).trim(),'');
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log(width+'×'+height+': visible reset/undo and feedback, storage/reload and preserved checklist passed');
  await page.close();
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
