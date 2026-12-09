const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const { pathToFileURL }=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844],[375,667]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}), errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/discover');
   await page.locator('#month').selectOption('4');
   await page.locator('#limit').fill('130000');
   for(const e of await page.locator('input[name="interest"]').all())await e.check();
   await page.getByRole('button',{name:'Find destinations',exact:false}).press('Enter');
   const japan=page.locator('.discover-match[data-country-id="0"]');
   assert.match(await japan.locator('.discover-reasons').innerText(),/7 of 7 interests in country/);
   assert.match(await japan.locator('.discover-cost').innerText(),/Single-hub group estimate/);
   const plan=japan.getByRole('button',{name:'Plan this trip'});
   await plan.press('Enter');
   await page.waitForURL(/#\/planner\/0$/);
   const picked=page.locator('[data-planner-interest][aria-pressed="true"]');
   const coverage=page.getByRole('region',{name:'Trip interest coverage'});
   assert.equal(await picked.count(),7);
   assert.match(await coverage.locator('h3').innerText(),/5 of 7 selected interests scheduled/);
   assert.deepEqual(await coverage.locator('.is-unscheduled span').allTextContents(),['Beaches','Nature']);
   assert.match(await page.locator('#studioQuote .studio-quote-price strong').innerText(),/128,700 ₽/);
   assert.equal(await page.locator('#limit').inputValue(),'130000');
   const journal=page.locator('.route-day.is-flexible');
   assert.equal(await journal.count(),4);
   const budgets=await page.evaluate(()=>{
    const c=cBy('0'), a={hub:'Tokyo',days:7,mode:'rail',maxHubs:3,focus:'all',people:2,month:4,anchor:'',peoplePerRoom:2,reservePercent:10,transferAllowance:3000,interests:planInterests};
    const p=AtlasItinerary.planItinerary(plannerTripInput(c,a)); return {total:p.costs.comfort.total,connections:p.route.legs.length};
   });
   assert.deepEqual(budgets,{total:135300,connections:1});
   await page.reload();
   assert.equal(await picked.count(),7);
   const beach=page.locator('[data-planner-interest="beaches"]');
   await beach.press('Enter');
   assert.equal(await picked.count(),6);
   await page.getByRole('button',{name:'Save itinerary',exact:true}).press('Enter');
   await page.getByRole('button',{name:'View saved trips',exact:true}).press('Enter');
   await page.getByRole('button',{name:'Resume trip in Japan'}).press('Enter');
   assert.equal(await picked.count(),6);
   assert.equal(await beach.getAttribute('aria-pressed'),'false');
   await page.goBack();
   await page.goBack();
   await page.goBack();
   assert.equal(await page.locator('input[name="interest"]:checked').count(),7);
   assert.ok(await plan.evaluate(el=>document.activeElement===el));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.deepEqual(errors,[]);
   console.log(width+'px: seven country interests, five route interests, saved toggles, unchanged cap and back focus passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
