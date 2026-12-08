const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async()=>{
 const base = process.env.ATLAS_URL;
 assert.ok(base,'Set ATLAS_URL to a hosted build');
 const before=process.env.ATLAS_BEFORE;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 const measure = async (target,width,height,verify)=>{
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  try {
   await page.goto(target+'#/explore',{waitUntil:'networkidle'});
   const results=page.locator('#results');
   assert.equal(await results.locator('.tile').count(),24);
   const img=results.locator('.atlas-photo').last();
   const bytes=await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('/media/thumbs/')).reduce((n,e)=>n+e.encodedBodySize,0));
   if(verify){
    assert.ok((await img.getAttribute('data-deferred-src'))?.includes('/media/thumbs/'),'the last card keeps its request deferred at the top');
    assert.equal(await img.getAttribute('src'),null);
    const farThumb=await img.getAttribute('data-deferred-src');
    await img.locator('..').scrollIntoViewIfNeeded();
    assert.ok(await results.locator('img[src="'+farThumb+'"]').evaluate(async el=>{await el.decode();return el.naturalWidth===520}));
    await page.locator('#listView').click();
    assert.ok(await results.evaluate(el=>el.classList.contains('list')));
    const first=results.locator('.atlas-photo').first();
    await first.locator('..').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('#results .atlas-photo')?.naturalWidth===520);
    assert.deepEqual(errors,[]);
   }
   return bytes;
  } finally {await page.close();}
 };
 try {
  for(const [w,h] of [[1366,768],[1920,1080],[390,844]]){
   const old=before===undefined?null:await measure(before,w,h,false);
   const current=await measure(base,w,h,true);
   if(old!==null)assert.ok(current<old,'initial catalog loads fewer image bytes');
   console.log(w+'×'+h+': '+(old===null?'':old+' → ')+current+' initial thumbnail bytes');
  }
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
