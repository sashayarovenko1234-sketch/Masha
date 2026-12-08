const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   const score=()=>page.locator('.atlas-field-scales');
   await page.goto(url+'#/place/1-0',{waitUntil:'domcontentloaded'});
   assert.equal(await page.locator('#app h1').innerText(),'Cape Tobizina');
   assert.match(await page.locator('.atlas-field-pack').innerText(),/trousers/);
   assert.equal(await page.getByRole('link',{name:/Visit Primorye · Cape Tobizina trail/}).getAttribute('href'),'https://visit-primorye.ru/what-to-do/mys-tobizina');
   assert.equal(await score().locator('.segments').count(),5);
   assert.equal(await score().getByRole('img',{name:'Crowding: 8 out of 10'}).locator('.on').count(),8);
   assert.equal(await score().getByRole('img',{name:'Visit cost: not available'}).locator('.on').count(),0);
   assert.match(await page.locator('.atlas-field-budget').innerText(),/No flights included/);
   assert.ok(await page.locator('section[aria-labelledby="fieldNearbyTitle"] .atlas-city-result').count()>0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   if(process.env.ATLAS_SCREENSHOTS){
    await score().evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await page.screenshot({path:'/tmp/atlas5-field-'+width+'.png'});
   }
   await page.locator('#placePlanAction').press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Vladivostok');
   assert.equal(await page.locator('#focus').inputValue(),'nature');
   assert.ok(await page.getByRole('button',{name:/Cape Tobizina/}).count()>0);
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await page.locator('#hub').inputValue(),'Vladivostok');
   assert.equal(await page.locator('#focus').inputValue(),'nature');
   await page.goto(url+'#/place/20-1');
   assert.equal(await score().getByRole('img',{name:'Tourist demand: 8 out of 10'}).locator('.on').count(),8);
   assert.equal(await score().getByRole('img',{name:'Crowding: not available'}).locator('.on').count(),0);
   await page.goto(url+'#/place/0-5');
   await page.locator('#placePlanAction').click();
   assert.equal(await page.locator('#hub').inputValue(),'Kyoto');
   await page.goto(url+'#/country/20');
   assert.equal(await score().locator('.segments').count(),5);
   assert.ok(await score().getByRole('link',{name:'Yale Environmental Performance Index 2026'}).isVisible());
   assert.deepEqual(errors,[]);
   await page.close();
   console.log(width+'×'+height+': field notes, sources, independent scales, scoped planner and country source OK');
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
