const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 const url=(process.env.ATLAS_URL || pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href)+'#/seasons';
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',error=>errors.push(String(error)));
   await page.goto(url,{waitUntil:'domcontentloaded'});
   await page.locator('#seasonRegion').selectOption('Asia');
   await page.locator('#seasonCat').selectOption('nature');
   const april=page.getByRole('button',{name:/^April: [0-9]+ suggestion/});
   await april.press('Enter');
   const summary=page.locator('#seasonTripPanel summary'),status=page.locator('.season-results-title'),form=page.locator('#seasonTripForm');
   await summary.press('Enter');
   await form.locator('#seasonDays').fill('8');
   await form.locator('#seasonPeople').fill('3');
   await form.locator('#seasonTier').selectOption('economy');
   const expected=await page.evaluate(()=>{
    const all=DATA.filter(c=>c.region==='Asia'&&c.places.some(p=>p.category==='nature')).map(c=>({id:c.id,months:c.months,total:estimate(c,8,3,'economy').total}));
    const sorted=all.filter(x=>x.months.includes(4)).sort((a,b)=>a.total-b.total);
    const cap=sorted[2].total;
    return {cap,remaining:sorted.filter(x=>x.total<=cap),counts:MONTHS.map((_,i)=>all.filter(x=>x.months.includes(i+1)&&x.total<=cap).length),excluded:sorted.filter(x=>x.total>cap).length};
   });
   assert.ok(expected.excluded>0);
   await form.locator('#seasonLimit').fill(String(expected.cap));
   const apply=form.getByRole('button',{name:'Apply trip budget'});
   await apply.press('Enter');
   const readCosts=()=>page.locator('[data-season-total]').evaluateAll(els=>els.map(e=>Number(e.dataset.seasonTotal)));
   assert.deepEqual(await readCosts(),expected.remaining.map(x=>x.total));
   assert.deepEqual(await page.locator('[data-season-count]').evaluateAll(els=>els.map(e=>Number(e.dataset.seasonCount))),expected.counts);
   assert.match(await status.textContent(),new RegExp('April · '+expected.remaining.length));
   assert.match(await page.locator('.season-applied').textContent(),/8 days · 3 travellers · Economy.*no flights/s);
   assert.match(await page.locator('.season-applied').textContent(),new RegExp(expected.excluded+' countr'));
   if(process.env.ATLAS_SCREENSHOTS){
    await form.scrollIntoViewIfNeeded();
    await page.screenshot({path:'/tmp/season-budget-'+width+'.png'});
   }
   const lead=page.locator('.season-postcard [data-season-plan]');
   const id=await lead.getAttribute('data-season-plan');
   await lead.press('Enter');
   await page.waitForURL(new RegExp('#/planner/'+id+'$'));
   for(const [key,value] of [['planMonth','4'],['focus','nature'],['days','8'],['people','3'],['tier','economy'],['limit',String(expected.cap)]]) assert.equal(await page.locator('#'+key).inputValue(),value);
   assert.equal(await page.locator('#routeMode').inputValue(),'single');
   const displayed=await page.locator('.plan-budget>strong').textContent();
   assert.equal(Number(displayed.replace(/\D/g,'')),expected.remaining.find(x=>x.id===id).total);
   await page.goBack();
   assert.equal(await lead.evaluate(el=>document.activeElement===el),true);
   assert.deepEqual(await readCosts(),expected.remaining.map(x=>x.total));
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await form.locator('#seasonLimit').inputValue(),String(expected.cap));
   await form.locator('#seasonLimit').fill('1');
   await apply.press('Enter');
   assert.match(await status.textContent(),/April · 0 suggested/);
   assert.match(await page.locator('.empty').textContent(),/above your budget cap/);
   assert.equal((await readCosts()).length,0);
   await page.getByRole('button',{name:'Edit budget cap'}).press('Enter');
   assert.equal(await page.evaluate(()=>document.activeElement.id),'seasonLimit');
   await form.getByRole('button',{name:'Remove trip budget'}).press('Enter');
   assert.match(await summary.textContent(),/Narrow the calendar/);
   assert.equal(await page.locator('.season-applied').count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.deepEqual(errors,[]);
   console.log(width+'px: domestic budget cap, monthly counts, exact planner estimate, focus and reload passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
