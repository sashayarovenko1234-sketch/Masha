const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url = process.env.ATLAS_URL || pathToFileURL(path.resolve(__dirname, '../public/offline.html')).href;
const digits = s=>Number(s.replace(/[^0-9]/g,''));
(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 try {
  for (const [width,height] of [[1366,768],[1920,1080],[390,844]]) {
   const page = await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors = [];
   page.on('pageerror', e => errors.push(e.message));
   await page.goto(url+'#/planner/0',{waitUntil:'domcontentloaded'});
   const ledger=page.locator('.plan-budget'), rows=ledger.locator('[data-plan-expense]'), tier=t=>ledger.locator('[data-plan-tier="'+t+'"]');
   const total=async()=>digits(await ledger.locator('strong').innerText());
   const amounts=()=>rows.evaluateAll(els=>els.map(e=>Number(e.dataset.amount)));
   const equalPrice=async()=>{
    assert.equal((await amounts()).reduce((a,b)=>a+b,0),await total());
    assert.equal(digits(await page.locator('.studio-quote-price strong').innerText()),await total());
   };
   await page.getByRole('button',{name:'7 days',exact:true}).click();
   await page.locator('#routeMode').selectOption('rail');
   await page.locator('#people').fill('3');
   await page.locator('#transfer').fill('2800');
   await page.locator('#reserve').fill('0');
   const desktopRail=await page.locator('#plan .route-track').innerText();
   assert.match(desktopRail,/Tokyo\s*→\s*Kyoto/);
   assert.equal((await amounts())[4],8400);
   assert.equal((await amounts())[6],0);
   await equalPrice();
   await page.locator('#studioQuote').getByRole('button',{name:'See budget breakdown'}).press('Enter');
   assert.ok(await ledger.locator('h3').evaluate(e=>e===document.activeElement));
   await page.locator('#limit').fill(String(await total()));
   assert.match(await ledger.innerText(),/Exactly at your budget/);
   const quoted=digits(await tier('economy').locator('b').innerText());
   await tier('economy').press('Enter');
   assert.equal(await tier('economy').getAttribute('aria-pressed'),'true');
   assert.ok(await tier('economy').evaluate(e=>e===document.activeElement));
   assert.equal(await total(),quoted);
   await equalPrice();
   assert.equal(await page.locator('#plan .route-track').innerText(),desktopRail);
   assert.equal(await page.locator('#routeMode').inputValue(),'rail');
   assert.equal((await amounts())[4],8400);
   assert.match(await ledger.innerText(),/No airfare/);
   assert.equal(await ledger.locator('.plan-budget-edit').evaluate(e=>getComputedStyle(e).color),'rgb(255, 244, 223)');
   await page.evaluate(()=>document.documentElement.dataset.theme='dark');
   assert.equal(await tier('economy').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(232, 194, 148)');
   assert.equal(await ledger.locator('.plan-budget-edit').evaluate(e=>getComputedStyle(e).color),'rgb(255, 244, 223)');
   await page.evaluate(()=>document.documentElement.dataset.theme='light');
   if(process.env.ATLAS_SCREENSHOTS){
    await ledger.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await ledger.screenshot({path:'/tmp/atlas-ledger-'+width+'.png'});
   }
   await ledger.getByRole('button',{name:/Edit trip brief/}).press('Enter');
   assert.ok(await page.locator('#plannerInputTitle').evaluate(e=>e===document.activeElement));
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await page.locator('#tier').inputValue(),'economy');
   await equalPrice();
   await page.locator('#routeMode').selectOption('single');
   assert.equal((await amounts())[4],0);
   await equalPrice();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': expenses sum to estimate; allowance counted once; style switches preserve route and reload');
   await page.close();
  }
 } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
