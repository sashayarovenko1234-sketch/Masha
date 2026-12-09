const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const {join}=require('node:path');
const {offlineFile}=require('./offline-fixture.cjs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL;
if(!url)throw new Error('Set ATLAS_URL to a hosted build for the download check.');
(async()=>{
 const dir=await fs.mkdtemp(join(os.tmpdir(),'atlas-kit-test-'));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  const expected=await fs.readFile(offlineFile());
  for(const [width,height] of [[1366,768],[390,844]]){
   const context=await browser.newContext({viewport:{width,height},acceptDownloads:true,reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url,{waitUntil:'domcontentloaded'});
   const kit=page.locator('#offlineKit');
   const link=kit.getByRole('link',{name:'Save the atlas for offline use'});
   assert.equal(await link.count(),1);
   assert.match(await kit.innerText(),new RegExp((expected.length/1e6).toFixed(1)+' MB'));
   assert.equal(await page.locator('body').getAttribute('data-atlas-offline-bytes'),String(expected.length));
   assert.match(await kit.innerText(),/Saved trips .* do not sync/);
   if(process.env.ATLAS_SCREENSHOTS)await kit.screenshot({path:'/tmp/atlas-offline-kit-'+width+'.png'});
   const assembled=await page.locator('body').getAttribute('data-atlas-offline-assembled')==='true';
   let download;
   if(assembled){
    await link.press('Enter');
    await page.waitForURL(/\/offline.html$/);
    const start=page.getByRole('button',{name:'Prepare offline atlas'}),save=page.getByRole('link',{name:'Save ATLAS-TRAVEL.html'});
    await start.press('Enter');
    await save.waitFor({state:'visible'});
    assert.ok(await save.evaluate(el=>document.activeElement===el));
    assert.match(await page.locator('#transferStatus').innerText(),/Ready/);
    const downloadPromise=page.waitForEvent('download');
    await save.press('Enter');
    download=await downloadPromise;
    await page.goBack();
   }else{
    const downloadPromise=page.waitForEvent('download');
    await link.press('Enter');
    download=await downloadPromise;
   }
   assert.equal(download.suggestedFilename(),'ATLAS-TRAVEL.html');
   const file=join(dir,'atlas-'+width+'.html');
   await download.saveAs(file);
   assert.deepEqual(await fs.readFile(file),expected);
   await page.evaluate(()=>go('Essentials'));
   assert.ok(await link.isVisible());
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   await context.close();

   const local=await browser.newContext({viewport:{width,height},offline:true,reducedMotion:'reduce'});
   const offline=await local.newPage(),requests=[],localErrors=[];
   offline.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url())});
   offline.on('pageerror',err=>localErrors.push(String(err)));
   await offline.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
   const localKit=offline.locator('#offlineKit');
   assert.match(await localKit.innerText(),/No download needed/);
   assert.equal(await localKit.getByRole('link').count(),0);
   assert.equal(await offline.locator('footer a[download]').count(),0);
   await offline.locator('#homeAtlasEdition').getByRole('button',{name:'Open the Portugal photo edition'}).press('Enter');
   const photo=offline.locator('[data-edition-place="21-5"] img');
   await photo.scrollIntoViewIfNeeded();
   await photo.and(offline.locator('img[src]')).waitFor({state:'attached'});
   assert.ok(await photo.evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
   assert.match(await photo.getAttribute('src'),/^blob:/);
   await offline.evaluate(()=>go('Trip Planner'));
   assert.ok(await offline.locator('#studioQuote .studio-quote-price').isVisible());
   assert.deepEqual(requests,[]);
   assert.deepEqual(localErrors,[]);
   await local.close();
   console.log(width+'×'+height+': exact download, offline file, photos and planner passed');
  }
 }finally{await browser.close();await fs.rm(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exitCode=1});
