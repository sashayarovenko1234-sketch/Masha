const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(url+'#/compare');
   await page.locator('#compare0').selectOption('0');
   await page.locator('#compare1').selectOption('2');
   await page.locator('#compare2').selectOption('');
   const input=page.locator('#compareLimit'),month=page.locator('#compareMonth'),match=page.locator('.compare-match');
   const setLimit=async n=>{await input.fill(n===null?'':String(n));await input.press('Tab');};
   const c0=page.locator('[data-compare-country="0"]'),c2=page.locator('[data-compare-country="2"]');
   const states=()=>match.getAttribute('data-compare-fit');
   const data=await page.evaluate(()=>{
    const rows=comparisonData(['0','2'],+$('#compareDays').value,+$('#comparePeople').value,$('#compareTier').value).sort((a,b)=>a.cost.total-b.cost.total);
    const first=rows[0],last=rows[1],fitsOnlyExpensive=last.c.months.find(m=>!first.c.months.includes(m));
    if(!fitsOnlyExpensive)throw new Error('need the season conflict fixture');
    return {cheap:first.c.id,tight:first.cost.total,expensive:last.c.id,expensiveTotal:last.cost.total,conflict:fitsOnlyExpensive,none:MONTHS.findIndex((_,i)=>rows.every(r=>!r.c.months.includes(i+1)))+1};
   });
   await month.selectOption({index:data.conflict-1});
   assert.equal(await match.getAttribute('data-compare-match'),data.expensive);
   assert.equal(await states(),'match');
   assert.match(await match.innerText(),/No group cap set/);
   await setLimit(data.tight);
   assert.equal(await match.getAttribute('data-compare-match'),data.expensive);
   assert.equal(await states(),'above-cap');
   assert.match(await match.innerText(),/Suggested, but above your cap/);
   assert.match(await match.innerText(),/Over budget by/);
   assert.equal(await page.locator('.compare-match-badge').count(),0);
   const activeMonth=page.locator('[data-compare-month="'+data.conflict+'"]');
   assert.match(await activeMonth.getAttribute('aria-label'),/1 suggested country, 0 within budget/);
   assert.match(await page.locator('.compare-season-status').innerText(),/0 also fit your budget/);
   await setLimit(data.expensiveTotal);
   assert.equal(await states(),'match');
   assert.match(await match.innerText(),/Exactly at your budget/);
   assert.equal(await page.locator('.compare-match-badge').count(),1);
   const image=match.locator('img');
   assert.ok(await image.evaluate(async el=>{await el.decode();return el.naturalWidth>0}));
   const action=match.getByRole('button',{name:'Plan this trip'});
   if(process.env.ATLAS_SCREENSHOTS)await match.screenshot({path:'/tmp/atlas-564-match-'+width+'.png'});
   const quote=await match.locator('.compare-match-name b').innerText();
   await action.press('Enter');
   await page.waitForURL(new RegExp('#/planner/'+data.expensive+'$'));
   assert.equal(await page.locator('#studioQuote .studio-quote-price strong').innerText(),quote);
   assert.equal(await page.locator('#planMonth').inputValue(),String(data.conflict));
   assert.equal(await page.locator('#limit').inputValue(),String(data.expensiveTotal));
   await page.goBack();
   assert.equal(await input.inputValue(),String(data.expensiveTotal));
   await action.waitFor({state:'visible'});
   assert.ok(await action.evaluate(el=>document.activeElement===el));
   await match.getByRole('button',{name:'Explore other months'}).press('Enter');
   assert.ok(await page.locator('#compareSeasonTitle').evaluate(el=>document.activeElement===el));
   if(data.none){
    await page.locator('[data-compare-month="'+data.none+'"]').press('Enter');
    assert.equal(await states(),'other-month');
    assert.match(await match.innerText(),/Try a different month/);
    await setLimit(1);
    assert.equal(await states(),'both');
    assert.match(await match.innerText(),/all are over your cap/);
   }
   assert.equal(await page.locator('.compare-country').count(),2);
   assert.ok(await c0.isVisible()&&await c2.isVisible());
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.deepEqual(errors,[]);
   console.log(width+'px: photo match, cap boundary, season conflict, planner parity and return focus passed');
   await context.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
