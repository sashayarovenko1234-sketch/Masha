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
   page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(url+'#/planner/0',{waitUntil:'domcontentloaded'});
   const grid=page.locator('.ready-routes-grid'),status=page.locator('#readyRouteStatus'),budget=page.locator('#limit');
   const setCap=async n=>{await budget.fill(String(n));await budget.dispatchEvent('change');};
   await page.getByRole('button',{name:'3 days',exact:true}).click();
   await page.locator('#planMonth').selectOption('1');
   assert.match(await page.locator('.ready-season').innerText(),/January.*Outside the broad suggested months/);
   await page.locator('#planMonth').selectOption('5');
   assert.match(await page.locator('.ready-season').innerText(),/May.*Suggested in the country guide/);
   const economy=digits(await grid.locator('[data-choice="single:economy"] .ready-route-total').innerText());
   await setCap(economy);
   const first=grid.locator('.ready-route').first();
   assert.equal(await first.getAttribute('data-choice'),'single:economy');
   assert.equal(await first.getAttribute('data-fit'),'yes');
   assert.match(await first.innerText(),/Exactly at your budget/);
   assert.match(await status.innerText(),/No airfare/);
   await first.getByRole('button',{name:/Use this itinerary/}).press('Enter');
   assert.equal(await page.locator('#tier').inputValue(),'economy');
   assert.equal(digits(await page.locator('#plan .result strong').innerText()),economy);
   assert.equal(await page.locator('.plan-timeline > li').count(),3);
   await page.getByRole('button',{name:'Save itinerary',exact:true}).click();
   assert.match(await page.locator('#planSaveStatus').innerText(),/saved on this device/);
   await setCap(economy-1);
   assert.match(await status.innerText(),/No suggested option fits/);
   assert.equal(await first.getAttribute('data-fit'),'no');
   await page.getByRole('button',{name:'Load saved',exact:true}).click();
   assert.equal(await budget.inputValue(),String(economy));
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await budget.inputValue(),String(economy));
   assert.equal(await page.locator('#planMonth').inputValue(),'5');
   await setCap(0);
   assert.match(await page.locator('#plan .result').innerText(),/No budget cap/);
   assert.equal(await first.getAttribute('data-fit'),'uncapped');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   if(process.env.ATLAS_SCREENSHOTS){
    await page.locator('.ready-routes').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
    await grid.locator('img').first().evaluate(async el=>await el.decode());
    await page.screenshot({path:'/tmp/atlas5-routes-'+width+'.png'});
   }
   await page.goto(url+'#/place/1-0');
   await page.locator('#placePlanAction').press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Vladivostok');
   assert.equal(await page.locator('.plan-day-stop').first().innerText().then(s=>s.split('\n')[0]),'Cape Tobizina');
   assert.ok(!(await grid.locator('[data-choice^="multi:"]').count()),'no unverified long hops in presets');
   assert.deepEqual(errors,[]);
   await page.close();
   console.log(width+'×'+height+': ready routes, monthly guide, capped and uncapped budgets, save/load, place handoff');
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
