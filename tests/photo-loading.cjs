const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const { pathToFileURL }=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
const hosted=url.startsWith('http')&&!url.includes('/offline.html');
const firstScreen=['/media/atlas-25-5.webp','/media/thumbs/atlas-0-5.webp','/media/thumbs/atlas-22-3.webp'].sort();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 try{
  for(const [width,height,deviceScaleFactor] of [[1366,768,1],[1920,1080,1],[390,844,3],[375,667,2]]){
   const page=await browser.newPage({viewport:{width,height},deviceScaleFactor,reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url,{waitUntil:'load'});
   const deck=page.getByRole('region',{name:'Featured destinations'});
   for(const img of await deck.locator('img').all())assert.ok(await img.evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
   const requests=()=>page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.initiatorType==='img').map(r=>({path:new URL(r.name).pathname,bytes:r.encodedBodySize})));
   const spotlight=page.locator('.gallery-photo'),editorial=page.locator('#homeEditorial img').last();
   if(hosted){
    const first=await requests();
    assert.deepEqual(first.map(x=>x.path).sort(),firstScreen);
    assert.ok(first.reduce((n,x)=>n+x.bytes,0)<=161000,'Only first-screen bytes should load');
    assert.equal(await spotlight.getAttribute('src'),null);
    assert.equal(await editorial.getAttribute('src'),null);
   }
   await spotlight.scrollIntoViewIfNeeded();
   await page.locator('.gallery-photo.is-ready').waitFor({state:'attached'});
   assert.ok(await spotlight.evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
   await editorial.scrollIntoViewIfNeeded();
   await page.locator('#homeEditorial img[src]').last().waitFor({state:'attached'});
   assert.ok(await editorial.evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
   if(hosted)assert.ok((await requests()).some(x=>x.path==='/media/atlas-0-8.webp'));
   await page.goto(url+'#/place/17-9',{waitUntil:'load'});
   const lead=page.locator('.place-art .atlas-photo'),rail=page.locator('.guide-photo-thumb .atlas-photo');
   const compact=hosted&&(width===375||width===1366);
   for(const img of [lead,rail])assert.equal(await img.evaluate(async e=>{await e.decode();return e.naturalWidth}),compact?960:1400);
   assert.equal(await lead.evaluate(e=>e.currentSrc),await rail.evaluate(e=>e.currentSrc));
   assert.ok(await lead.evaluate(e=>{const b=e.getBoundingClientRect();return b.width*devicePixelRatio<=e.naturalWidth&&b.height*devicePixelRatio<=e.naturalHeight}),'Cover retains enough pixels for its visible box');
   if(hosted){
    const assets=(await requests()).filter(x=>x.path.includes('atlas-17-9.webp')&&x.bytes>0);
    if(compact)assert.ok(assets[0]?.bytes<190000);
    assert.deepEqual(assets.map(x=>x.path),[compact?'/media/covers/atlas-17-9.webp':'/media/atlas-17-9.webp']);
   }
   assert.deepEqual(errors,[]);
   console.log(width+'px: cold first-screen photo requests, deferred sections and shared guide image verified');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
