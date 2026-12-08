const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url = process.env.ATLAS_URL || pathToFileURL(path.resolve(__dirname, '../public/offline.html')).href;
const digits = s=>s.replace(/[^0-9]/g,'');
(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 try {
  for (const [width,height] of [[1366,768],[1920,1080],[390,844]]) {
   const page = await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors = [];
   page.on('pageerror', e => errors.push(e.message));
   await page.goto(url+'#/planner/0',{waitUntil:'domcontentloaded'});
   const quote = page.locator('#studioQuote'), total=quote.locator('.studio-quote-price strong'),cap=quote.locator('.budget-cap');
   const result = () => page.locator('#plan .result strong').innerText();
   const same = async()=>assert.equal(digits(await total.innerText()),digits(await result()),'quote and route use the same total');
   await page.locator('#hub').selectOption('Kyoto');
   await page.locator('#planMonth').selectOption('11');
   await page.locator('#focus').selectOption('nature');
   await page.getByRole('button',{name:'3 days',exact:true}).press('Enter');
   assert.equal(await page.getByRole('button',{name:'3 days',exact:true}).getAttribute('aria-pressed'),'true');
   assert.match(await quote.innerText(),/Kyoto\s+Start city\s+November\s+3 days · 2 travellers/);
   assert.match(await quote.innerText(),/Nature · Domestic travel in Japan/);
   assert.match(await quote.innerText(),/no airfare/);
   await same();
   const value=digits(await total.innerText());
   await page.locator('#limit').fill(value);
   assert.equal(await cap.getAttribute('data-budget-state'),'exact');
   await page.locator('#limit').fill('1');
   assert.equal(await cap.getAttribute('data-budget-state'),'over');
   assert.equal(await cap.getByRole('meter').getAttribute('aria-valuenow'),'1');
   await page.locator('#limit').fill('0');
   assert.match(await quote.innerText(),/No budget cap set/);
   await page.locator('#people').fill('3');
   await same();
   if(process.env.ATLAS_SCREENSHOTS){
    await page.locator('#plannerInputTitle').evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));
    if(width<700)await quote.scrollIntoViewIfNeeded();
    await page.screenshot({path:'/tmp/atlas-studio-'+width+'.png'});
   }
   await quote.getByRole('button',{name:'Compare itineraries'}).press('Enter');
   assert.equal(await page.locator('#readyRoutesTitle').evaluate(e=>e===document.activeElement),true);
   await page.locator('.ready-route').first().getByRole('button',{name:/this itinerary/}).press('Enter');
   await same();
   await page.getByRole('button',{name:'Save itinerary',exact:true}).click();
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await page.locator('#hub').inputValue(),'Kyoto');
   assert.equal(await page.locator('#focus').inputValue(),'nature');
   await same();
   await quote.getByRole('button',{name:'View your day plan'}).press('Enter');
   assert.equal(await page.locator('#plan h2').evaluate(e=>e===document.activeElement),true);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': itinerary brief, shared price, exact/over/uncapped limits, jump focus and reload');
   await page.close();
  }
 } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
