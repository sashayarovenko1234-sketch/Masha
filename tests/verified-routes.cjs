const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
const digits=x=>Number(x.replace(/[^0-9]/g,''));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   const ready=page.locator('.ready-routes'),timeline=page.locator('.plan-timeline'),limit=page.locator('#limit'),mode=page.locator('#routeMode');
   await page.goto(url+'#/place/1-0',{waitUntil:'domcontentloaded'});
   await page.locator('#placePlanAction').press('Enter');
   await page.getByRole('button',{name:'7 days',exact:true}).click();
   await page.locator('#planMonth').selectOption('8');
   assert.match(await ready.locator('.ready-route').first().innerText(),/4 days with stops.*3 flexible days/s);
   assert.equal(await timeline.locator('.is-flexible').count(),3);
   assert.equal(await ready.locator('[data-choice^="multi:"]').count(),0);
   await page.goto(url+'#/planner/20');
   await page.getByRole('button',{name:'7 days',exact:true}).click();
   await limit.fill('0');
   const rail=ready.locator('[data-choice^="multi:"]').first();
   assert.match(await rail.innerText(),/Barcelona → Madrid/);
   assert.match(await rail.innerText(),/1 transfer day/);
   const quoted=digits(await rail.locator('.ready-route-total').innerText());
   if(process.env.ATLAS_SCREENSHOTS){
    await ready.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
    await page.screenshot({path:'/tmp/atlas5-verified-routes-'+width+'.png'});
   }
   await rail.getByRole('button',{name:'Use this itinerary',exact:false}).press('Enter');
   assert.equal(await mode.inputValue(),'rail');
   assert.equal(digits(await page.locator('#plan .result strong').innerText()),quoted);
   assert.equal(await timeline.locator('li.route-day').count(),7);
   assert.equal(await timeline.locator('.is-transfer .plan-operator a').getAttribute('href'),'https://www.renfe.com/es/en/inspirate/rutas/barcelona-madrid');
   assert.match(await timeline.locator('.is-transfer').innerText(),/Confirm dates, fares and seats/);
   await page.getByRole('button',{name:'Save itinerary',exact:true}).click();
   await mode.selectOption('multi');
   await page.getByRole('button',{name:'Load saved',exact:true}).click();
   assert.equal(await mode.inputValue(),'rail');
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await mode.inputValue(),'rail');
   await page.locator('#hub').selectOption('Tenerife');
   assert.equal(await ready.locator('[data-choice^="multi:"]').count(),0);
   assert.match(await page.locator('#plan').innerText(),/No verified rail connection/);
   await mode.selectOption('multi');
   assert.match(await timeline.locator('.is-transfer').first().innerText(),/Ground transport not verified/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': flexible days, sourced rail, manual transfer warning, exact option price and saved state');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
