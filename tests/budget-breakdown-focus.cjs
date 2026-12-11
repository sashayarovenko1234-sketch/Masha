const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
async function visible(locator){
 const s=await locator.evaluate(node=>{
  const r=node.getBoundingClientRect(),h=document.querySelector('body > header').getBoundingClientRect(),f=document.querySelector('#mobileNav').getBoundingClientRect();
  const top=h.right>r.left&&h.left<r.right?Math.max(h.bottom,0):0,bottom=f.height?f.top:innerHeight;
  return {r:r.top,rb:r.bottom,top,bottom,focus:document.activeElement===node};
 });
 assert.ok(s.focus&&s.r>=s.top-1&&s.rb<=s.bottom+1,JSON.stringify(s));
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[320,640],[390,844],[844,390],[900,710],[1100,710],[1366,768],[1920,1080]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
   const reserve=page.locator('[data-budget-part="5"]'),title=page.locator('#budgetBreakdownTitle'),quick=page.locator('#budgetBreakdownAction'),ring=page.locator('#cost .budget-donut');
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/budget/21',{waitUntil:'domcontentloaded'});
   for(const [id,value] of [['days','8'],['people','2'],['reserve','0'],['lodging','4000'],['food','875'],['localTransport','0'],['activities','0'],['other','0'],['budgetCap','42000']])await page.locator('#'+id).fill(value);
   assert.equal(await page.locator('#cost > strong').textContent(),'42,000 ₽');
   assert.equal(await page.locator('#cost .budget-cap').getAttribute('data-budget-state'),'exact');
   if(await quick.isVisible()){await quick.press('Enter');await visible(title)}
   const row=page.locator('[data-budget-part="0"]');
   await row.press('Enter');await visible(row);
   assert.equal(await row.getAttribute('aria-pressed'),'true');
   assert.match(await row.textContent(),/28,000 ₽67% of total/);
   assert.match(await ring.getAttribute('aria-label'),/^Accommodation: 67%/);
   await page.reload({waitUntil:'domcontentloaded'});await visible(row);
   assert.equal(await row.getAttribute('aria-pressed'),'true');
   if(process.env.ATLAS_SCREENSHOTS&&[320,1100].includes(width))await page.screenshot({path:'/tmp/atlas5106-cost-'+width+'.png'});
   await row.press('Space');await visible(row);
   assert.equal(await row.getAttribute('aria-pressed'),'false');
   await page.reload({waitUntil:'domcontentloaded'});await visible(row);
   assert.equal(await row.getAttribute('aria-pressed'),'false');
   await page.getByRole('button',{name:'Back to budget inputs',exact:true}).click();
   await visible(page.locator('#budgetTripTitle'));
   await page.locator('#budgetPlanAction').press('Enter');
   await page.waitForURL(/#\/planner\/21$/);
   await page.goBack();await visible(page.locator('#budgetPlanAction'));
   assert.equal(await page.locator('#budgetCap').inputValue(),'42000');
   await page.locator('#people').fill('0');
   assert.equal(await title.count(),0);
   assert.equal(await page.locator('#budgetPlanAction').count(),0);
   await page.locator('#people').fill('2');
   await page.locator('#lodging').fill('0');await page.locator('#food').fill('0');
   assert.match(await page.locator('.budget-breakdown-note').textContent(),/No expenses entered/);
   assert.equal(await page.locator('#cost > strong').textContent(),'0 ₽');
   await reserve.press('Enter');await visible(reserve);
   assert.match(await ring.getAttribute('aria-label'),/^Reserve: 0%/);
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.close();
   console.log(width+'×'+height+': exact share, reload focus, trip inputs, planner return and zero costs');
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
