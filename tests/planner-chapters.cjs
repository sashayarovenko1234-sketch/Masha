const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const value=x=>+x.replace(/[^0-9]/g,'');
async function visible(page,selector){
 const metrics=await page.locator(selector).evaluate(node=>{
  const r=node.getBoundingClientRect(),h=document.querySelector('body > header').getBoundingClientRect(),f=document.querySelector('#mobileNav').getBoundingClientRect();
  const top=h.right>r.left&&h.left<r.right?Math.max(h.bottom,0):0,bottom=f.height?f.top:innerHeight;
  return {r:r.top,rb:r.bottom,top,bottom,focus:document.activeElement===node};
 });
 assert.ok(metrics.focus&&metrics.r>=metrics.top-1&&metrics.rb<=metrics.bottom+1,selector+' '+JSON.stringify(metrics));
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[320,640],[390,844],[844,390],[900,710],[1100,710],[1366,768],[1920,1080]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
   const button=(name)=>page.getByRole('button',{name,exact:true});
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/planner/0',{waitUntil:'domcontentloaded'});
   await button('3 days').click();await page.locator('#planMonth').selectOption('5');
   const choice=page.locator('.ready-route[data-choice="single:economy"]'),total=value(await choice.locator('.ready-route-total').textContent());
   await page.locator('#limit').fill(String(total));
   await button('Compare itineraries').press('Enter');
   await visible(page,'#readyRoutesTitle');
   assert.match(await page.locator('.ready-routes-scope').textContent(),/3 days · 2 travellers/);
   assert.match(await page.locator('#readyRouteStatus').textContent(),/No airfare/);
   if(process.env.ATLAS_SCREENSHOTS&&[320,1100].includes(width))await page.screenshot({path:'/tmp/atlas5103-options-'+width+'.png'});
   await choice.getByRole('button',{name:'Use this itinerary',exact:true}).press('Enter');
   await visible(page,'#plannerDayPlanTitle');
   assert.match(await page.locator('#plannerDayPlanTitle').textContent(),/Japan · 3 days/);
   assert.equal(await page.locator('.plan-timeline > li').count(),3);
   await button('Trip costs').press('Enter');
   await visible(page,'#planBudgetTitle');
   assert.equal(value(await page.locator('.plan-budget>strong').textContent()),total);
   assert.match(await page.locator('.plan-budget-fit').textContent(),/Exactly at your budget/);
   await button('Back to day plan').click();
   await visible(page,'#plannerDayPlanTitle');
   await button('Back to route options').press('Enter');
   await visible(page,'#readyRoutesTitle');
   assert.equal(await choice.getAttribute('aria-current'),'true');
   assert.match(await choice.locator('.ready-route-current').textContent(),/In your plan/);
   await button('Back to trip brief').click();
   await visible(page,'#plannerInputTitle');
   for(const [id,expected] of [['days','3'],['people','2'],['planMonth','5'],['limit',String(total)],['tier','economy']])assert.equal(await page.locator('#'+id).inputValue(),expected);
   await button('See budget breakdown').press('Enter');
   await visible(page,'#planBudgetTitle');
   await button('Edit trip brief ↑').press('Enter');
   await visible(page,'#plannerInputTitle');
   await page.locator('#people').fill('0');
   assert.equal(await button('Compare itineraries').count(),0);
   assert.match(await page.locator('#studioQuoteTitle').textContent(),/paused/i);
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.close();
   console.log(width+'×'+height+': chapter headings visible, selected option and unchanged budget');
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
