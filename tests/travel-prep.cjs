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
   const errors=[], external=[];
   page.on('pageerror',err=>errors.push(String(err)));
   page.on('request',req=>{if(/^https:\/\//.test(req.url()))external.push(req.url())});
   await page.goto(url+'#/place/1-0',{waitUntil:'domcontentloaded'});
   const goPack=page.getByRole('button',{name:'Open packing checklist',exact:true});
   const packTitle=page.locator('#packTitle');
   const sources=page.locator('.atlas-prep-sources');
   const inputs=page.locator('#packing input[type="checkbox"]');
   assert.match(await page.locator('.atlas-field-pack').innerText(),/trousers/i);
   await goPack.press('Enter');
   await page.waitForURL(/#\/essentials\/1$/);
   assert.equal(await page.locator('#prepPlace').inputValue(),'1-0');
   assert.equal(await page.locator('#activity').inputValue(),'nature');
   assert.equal(await packTitle.innerText(),'Cape Tobizina');
   assert.equal(await sources.locator('a').first().getAttribute('href'),'https://wwwnc.cdc.gov/travel/destinations/traveler/none/russia');
   await inputs.first().press('Space');
   assert.match(await page.locator('#packCount').innerText(),/^1 \/ /);
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await inputs.first().isChecked(),true);
   assert.equal(await page.locator('#prepPlace').inputValue(),'1-0');
   await page.getByRole('button',{name:'Reset this list',exact:true}).click();
   assert.equal(await inputs.first().isChecked(),false);
   await inputs.first().check();
   await page.locator('#country').selectOption('17');
   await page.waitForURL(/#\/essentials\/17$/);
   assert.equal(await page.locator('#prepPlace').inputValue(),'');
   assert.equal(await page.getByLabel('Insect repellent',{exact:true}).count(),0);
   await page.locator('#prepPlace').selectOption('17-9');
   assert.equal(await packTitle.innerText(),'Kruger National Park');
   assert.ok(await page.getByLabel('Insect repellent',{exact:true}).isVisible());
   assert.equal(await sources.getByRole('link',{name:/SANParks/}).getAttribute('href'),'https://www.sanparks.org/parks/kruger/useful-information/malaria');
   assert.equal(await sources.getByRole('link',{name:/South African Government/}).getAttribute('href'),'https://www.gov.za/services/temporary-residence/visa');
   assert.equal(await page.evaluate(()=>DATA.every(c=>!!CDC_DESTINATIONS[c.id])),true);
   await page.locator('#month').selectOption('7');
   assert.equal(await page.locator('#prepSeasonTitle').innerText(),'July');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   if(process.env.ATLAS_SCREENSHOTS){
    await page.locator('#prepHero').evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));
    await page.screenshot({path:'/tmp/atlas5-prep-'+width+'.png'});
    await sources.evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));
    await page.screenshot({path:'/tmp/atlas5-prep-sources-'+width+'.png'});
   }
   await page.goto(url+'#/place/17-9');
   await page.locator('#placePlanAction').press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Skukuza');
   await page.locator('#planMonth').selectOption('6');
   await page.locator('#plannerPrep').press('Enter');
   assert.equal(await page.locator('#month').inputValue(),'6');
   assert.equal(await page.locator('#prepPlace').inputValue(),'17-9');
   await page.goBack();
   assert.equal(await page.locator('#planMonth').inputValue(),'6');
   await page.goto(url+'#/planner/20');
   await page.locator('#plannerPrep').press('Enter');
   assert.equal(await page.locator('#activity').inputValue(),'all');
   assert.match(await sources.innerText(),/Spain Ministry of the Interior/);
   assert.equal(await sources.locator('article').count(),2);
   assert.deepEqual(errors,[]);
   assert.deepEqual(external,[]);
   console.log(width+'×'+height+': place and planner handoff, scoped offline checklist, official country and site references');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
