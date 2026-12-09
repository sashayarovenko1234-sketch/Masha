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
   await page.goto(url+'#/compare');
   await page.locator('#compare0').selectOption('0');
   await page.locator('#compare1').selectOption('2');
   await page.locator('#compare2').selectOption('');
   for(const [id,value] of [['compareDays','8'],['comparePeople','3']]){
    const field=page.locator('#'+id); await field.fill(value); await field.press('Tab');
   }
   await page.locator('#compareTier').selectOption('economy');
   await page.locator('#compareMonth').selectOption('April');
   const japan=page.locator('[data-compare-country="0"]');
   const cap=+await japan.locator('[data-compare-total]').getAttribute('data-compare-total');
   assert.ok(cap>0);
   const otherTotal=+await page.locator('[data-compare-country="2"] [data-compare-total]').getAttribute('data-compare-total');
   const ledger=page.getByRole('region',{name:'Estimated expenses by country'});
   const totals=await ledger.evaluate(box=>{
    const expenseRows=[...box.querySelectorAll('tbody tr')].map(tr=>[...tr.querySelectorAll('td')].map(td=>+td.dataset.compareExpense));
    const sums=expenseRows[0].map((_,i)=>Math.round(expenseRows.reduce((total,row)=>total+row[i],0)*100)/100);
    return {sums,foot:[...box.querySelectorAll('[data-compare-ledger-total]')].map(td=>+td.dataset.compareLedgerTotal)};
   });
   assert.deepEqual(totals,{sums:[cap,otherTotal],foot:[cap,otherTotal]});
   const limit=page.locator('#compareLimit');
   await limit.fill(String(cap-1)); await limit.press('Tab');
   assert.match(await japan.locator('.compare-cap-chip').innerText(),/Over budget by 1 ₽/);
   await limit.fill(String(cap)); await limit.press('Tab');
   assert.equal(await japan.locator('.compare-cap-chip').innerText(),'Exactly at your budget');
   assert.match(await page.locator('.compare-cap-overview').innerText(),new RegExp((1+Number(otherTotal<=cap))+' of 2'));
   assert.ok(await japan.locator('.compare-cover img').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   const nav=page.getByRole('navigation',{name:'Comparison sections'});
   await nav.getByRole('button',{name:'Spending'}).press('Enter');
   assert.ok(await page.locator('#compareLedgerTitle').evaluate(el=>el===document.activeElement&&el.getBoundingClientRect().top>=0&&el.getBoundingClientRect().top<innerHeight));
   if(width<=390)assert.ok(await ledger.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Two countries fit in the compact ledger');
   await page.locator('.compare-ledger').getByRole('button',{name:'Back to trip settings'}).press('Enter');
   assert.ok(await page.locator('#compareTitle').evaluate(el=>el===document.activeElement));
   await nav.getByRole('button',{name:'Country details'}).press('Enter');
   assert.ok(await page.locator('#compareDetailsTitle').evaluate(el=>el===document.activeElement));
   assert.match(page.url(),/#\/compare$/);
   const quote=await japan.locator('.compare-price').innerText();
   const action=japan.getByRole('button',{name:'Plan this trip'});
   if(process.env.ATLAS_SCREENSHOTS){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'/tmp/compare-brief-'+width+'.png'});}
   await action.press('Enter');
   await page.waitForURL(/#\/planner\/0$/);
   const present=await page.locator('#studioQuote .studio-quote-price strong').innerText();
   assert.equal(present,quote);
   for(const [id,value] of [['days','8'],['people','3'],['tier','economy'],['planMonth','4'],['limit',String(cap)],['routeMode','single']])assert.equal(await page.locator('#'+id).inputValue(),value);
   await page.reload();
   assert.equal(await page.locator('#studioQuote .studio-quote-price strong').innerText(),quote);
   await page.goBack();
   assert.equal(await limit.inputValue(),String(cap));
   assert.equal(await page.locator('#compare2').inputValue(),'');
   assert.equal(await page.locator('#compareMonth').inputValue(),'April');
   assert.ok(await action.evaluate(el=>document.activeElement===el));
   const guide=japan.getByRole('button',{name:'Open guide'});
   await guide.press('Enter');
   await page.waitForURL(/#\/country\/0$/);
   await page.goBack();
   assert.ok(await guide.evaluate(el=>document.activeElement===el));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.locator('#compare1').selectOption('0');
   assert.equal(await page.locator('.compare-country').count(),1);
   assert.equal(await ledger.locator('[data-compare-ledger-total]').count(),1);
   assert.ok(await page.getByText('Duplicate countries are shown only once.').isVisible());
   assert.deepEqual(errors,[]);
   console.log(width+'px: one shared travel brief, exact cap, planner parity and return focus passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
