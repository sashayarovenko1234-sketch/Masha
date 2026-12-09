const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL;
if(!url)throw new Error('Set ATLAS_URL to a hosted build for the transfer checks.');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  const page=await browser.newPage({viewport:{width:375,height:667},reducedMotion:'reduce'}),seen=[];
  page.on('request',req=>{if(req.url().includes('/offline-parts/'))seen.push(req.url())});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('body').getAttribute('data-atlas-offline-assembled'),'true');
  assert.deepEqual(seen,[],'normal browsing must not transfer offline parts');
  await page.locator('#offlineKit').getByRole('link',{name:'Save the atlas for offline use'}).press('Enter');
  const start=page.getByRole('button',{name:'Prepare offline atlas'}),cancel=page.getByRole('button',{name:'Cancel',exact:true}),save=page.locator('#transferSave');
  await start.waitFor();
  assert.deepEqual(seen,[],'download page must wait for user request');
  await page.route('**/offline-parts/*.part',async route=>{
   const response=await route.fetch(),body=Buffer.from(await response.body());body[0]^=1;
   await route.fulfill({response,body});
  },{times:1});
  await start.press('Enter');
  await page.getByText('The download could not be verified.',{exact:false}).waitFor();
  assert.equal(await save.isVisible(),false);
  assert.ok(await start.isEnabled());
  await page.route('**/offline-parts/*.part',async route=>{
   await new Promise(resolve=>setTimeout(resolve,300));
   await route.fallback().catch(()=>{});
  });
  await start.press('Enter');
  await cancel.press('Enter');
  await page.getByText('Download cancelled.',{exact:true}).waitFor();
  assert.equal(await save.isVisible(),false);
  await page.unroute('**/offline-parts/*.part');
  await start.press('Enter');
  await save.waitFor({state:'visible'});
  assert.match(await save.getAttribute('href'),/^blob:/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  console.log('Offline pack transfer rejects corruption, cancels and retries without serving incomplete HTML');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
