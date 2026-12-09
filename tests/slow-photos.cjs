const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const url=process.env.ATLAS_URL;
if(!url||!url.startsWith('http')||url.includes('/offline.html')) throw new Error('Set ATLAS_URL to a hosted build');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  const page=await browser.newPage({viewport:{width:375,height:667},deviceScaleFactor:2,reducedMotion:'reduce'});
  const session=await page.context().newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.setCacheDisabled',{cacheDisabled:true});
  await session.send('Network.emulateNetworkConditions',{offline:false,latency:120,downloadThroughput:150000,uploadThroughput:65000,connectionType:'cellular3g'});
  const errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.goto(url,{waitUntil:'load'});
  const featured=page.getByRole('region',{name:'Featured destinations'});
  for(const image of await featured.locator('img').all()) await image.evaluate(img=>img.decode());
  assert.equal(await page.locator('.gallery-photo').getAttribute('src'),null);
  const bytes=()=>page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.initiatorType==='img').reduce((sum,r)=>sum+r.encodedBodySize,0));
  const initially=await bytes();
  assert.ok(initially<=161000);
  await page.locator('.gallery-photo').scrollIntoViewIfNeeded();
  await page.locator('.gallery-photo.is-ready').waitFor();
  assert.ok(await bytes()>initially);

  const fullCover=await page.request.get(new URL('./media/atlas-17-9.webp',url).href);
  assert.ok(fullCover.ok());
  await page.goto(url+'?slow-guide=1#/place/17-9',{waitUntil:'load'});
  const lead=page.locator('.place-art .atlas-photo');
  assert.equal(await lead.evaluate(async img=>{await img.decode();return img.naturalWidth}),960);
  const compactBytes=await bytes();
  assert.ok(compactBytes<190000);
  const open=page.getByRole('button',{name:'View full photograph',exact:true});
  await open.press('Enter');
  const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
  assert.equal(await viewer.locator('.viewer-photo').evaluate(async img=>{await img.decode();return img.naturalWidth}),1400);
  await page.keyboard.press('Escape');
  await expectFocus(open);
  assert.deepEqual(errors,[]);
  console.log('Cold 120 ms / 1.2 Mb/s test: '+initially+' B above fold, '+compactBytes+' B compact cover vs '+(await fullCover.body()).length+' B original; original opens on demand');

  const failure=await browser.newPage({viewport:{width:375,height:667},deviceScaleFactor:2,reducedMotion:'reduce'});
  await failure.route('**/media/covers/atlas-17-9.webp',route=>route.fulfill({status:404}));
  await failure.goto(url+'#/place/17-9',{waitUntil:'load'});
  const restored=failure.locator('.place-art .atlas-photo');
  await failure.waitForFunction(()=>document.querySelector('.place-art .atlas-photo')?.naturalWidth===1400);
  assert.match(await restored.evaluate(img=>img.currentSrc),/\/media\/atlas-17-9\.webp$/);
  console.log('Missing compact asset automatically restores the original cover');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
async function expectFocus(el){assert.ok(await el.evaluate(node=>document.activeElement===node))}
