const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL;
assert.ok(url?.startsWith('http'),'The two-tab regression needs a hosted, same-origin build');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 const setup=async(context,month,stop)=>{
  const page=await context.newPage();
  await page.goto(url+'#/essentials/0',{waitUntil:'domcontentloaded'});
  await page.locator('#month').selectOption(month);
  await page.locator('#prepPlace').selectOption(stop);
  return page;
 };
 const boxes=page=>page.locator('#packing input[type="checkbox"]');
 const status=page=>page.locator('#packStatus');
 const listMark=(page,index=0)=>boxes(page).nth(index);
 const waitCheck=(page,index,value)=>page.waitForFunction(([i,v])=>document.querySelectorAll('#packing input[type="checkbox"]')[i]?.checked===v,[index,value]);
 const reload=page=>page.reload({waitUntil:'domcontentloaded'});
 const reset=page=>page.locator('#resetPackedAction');
 const undo=page=>page.locator('#undoPackedAction');
 try{
 for(const [width,height] of [[320,640],[390,844],[844,390],[1366,768],[1920,1080]]){
  const options={viewport:{width,height},reducedMotion:'reduce'};
  const context=await browser.newContext(options),errors=[];
  const observed=async(...args)=>{const page=await setup(context,...args);page.on('pageerror',err=>errors.push(String(err)));return page;};
  const a=await observed('4','0-1'),b=await observed('10','0-6');
  await listMark(a).check();
  await listMark(b).check();
  await reload(a);await reload(b);
  assert.ok(await listMark(a).isChecked(),width+'px: another stop silently erased a saved checkmark');
  assert.ok(await listMark(b).isChecked());
  await reset(a).click();
  assert.equal(await listMark(a).isChecked(),false);
  await listMark(b,1).check();
  await reload(a);await reload(b);
  assert.equal(await listMark(a).isChecked(),false,width+'px: a different stop resurrected a reset');
  assert.ok(await listMark(b,1).isChecked());
  const c=await observed('4','0-1');
  await Promise.all([listMark(a).check(),listMark(c,1).check()]);
  await waitCheck(a,1,true);await waitCheck(c,0,true);
  await listMark(c,1).uncheck();await waitCheck(a,1,false);
  await listMark(c,1).check();await waitCheck(a,1,true);
  assert.match(await a.locator('#packSyncStatus').innerText(),/Updated from another tab/i);
  await reset(a).click();
  await waitCheck(c,0,false);await waitCheck(c,1,false);
  await listMark(c,2).check();
  await waitCheck(a,2,true);
  assert.ok(await undo(a).isVisible());
  if(process.env.ATLAS_SCREENSHOTS){
   await a.screenshot({path:'/tmp/atlas597-synced-'+width+'.png'});
  }
  await undo(a).click();
  for(const i of [0,1,2])await waitCheck(c,i,true);
  await reload(a);await reload(c);
  assert.deepEqual(await boxes(a).evaluateAll(all=>all.slice(0,3).map(e=>e.checked)),[true,true,true]);
  assert.deepEqual(await boxes(c).evaluateAll(all=>all.slice(0,3).map(e=>e.checked)),[true,true,true]);
  assert.ok(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  await context.close();

  if(width===320){
   const old=await browser.newContext(options),legacy=await setup(old,'4','0-1');
   const [first,second]=await boxes(legacy).evaluateAll(es=>es.slice(0,2).map(e=>e.value));
   await legacy.evaluate(value=>localStorage.setItem('atlas.prepared.v1',JSON.stringify({'0:0-1:4':[value]})),first);
   await reload(legacy);
   assert.ok(await listMark(legacy).isChecked(),'old checkmarks survive upgrade');
   await legacy.evaluate(()=>{
    const write=Storage.prototype.setItem;
    window.refusePackWrites=true;
    Storage.prototype.setItem=function(key,value){if(window.refusePackWrites&&key.startsWith('atlas.packed.v2:'))throw Error('Storage refused');return write.call(this,key,value);};
   });
   await listMark(legacy,1).check();
   await listMark(legacy,0).uncheck();
   assert.match(await status(legacy).innerText(),/Not saved in this browser/i);
   assert.equal(await listMark(legacy,0).isChecked(),false);
   assert.ok(await listMark(legacy,1).isChecked());
   const exportPromise=legacy.waitForEvent('download');
   await legacy.getByRole('button',{name:'Download packing list',exact:true}).click();
   const txt=await require('node:fs/promises').readFile(await (await exportPromise).path(),'utf8');
   assert.ok(txt.includes('[ ] '+first)&&txt.includes('[x] '+second));
   await legacy.evaluate(()=>{window.refusePackWrites=false;});
   await legacy.getByRole('button',{name:'Retry saving',exact:true}).click();
   assert.doesNotMatch(await status(legacy).innerText(),/Not saved/);
   await reload(legacy);
   assert.equal(await listMark(legacy).isChecked(),false,'a cleared legacy mark must stay cleared');
   assert.ok(await listMark(legacy,1).isChecked());
   assert.equal(await legacy.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('atlas.prepared.v1'))).length),1,'legacy saved map was not rewritten');
   await legacy.evaluate(()=>localStorage.setItem('atlas.prepared.v1','{invalid old data'));
   await reload(legacy);
   assert.ok(await listMark(legacy,1).isChecked(),'unreadable legacy JSON must not suppress a valid saved mark');
   assert.doesNotMatch(await status(legacy).innerText(),/Not saved/);
   await old.close();
  }
  console.log(width+'×'+height+': independent stops, concurrent checkmarks, reset and merged Undo persist across tabs');
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
