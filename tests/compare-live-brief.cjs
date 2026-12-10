const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,568]]){
   const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'}),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/compare');
   await page.locator('#compare0').selectOption({label:'Japan'});
   await page.locator('#compare1').selectOption({label:'Thailand'});
   await page.locator('#compare2').selectOption('');
   await page.locator('#compareMonth').selectOption({label:'April'});
   const days=page.locator('#compareDays'),people=page.locator('#comparePeople'),limit=page.locator('#compareLimit');
   const preview=page.locator('#compareLiveSummary'),match=page.locator('.compare-match'),quote=match.locator('.compare-match-name b');
   const current=await quote.textContent();
   await days.fill('16');
   assert.notEqual(await quote.textContent(),current,'price must change even before blur');
   assert.match(await preview.textContent(),/April/);
   assert.ok((await preview.textContent()).includes(await quote.textContent()));
   assert.equal(await days.evaluate(e=>document.activeElement===e),true);
   const one=await quote.textContent();
   await people.fill('3');
   assert.notEqual(await quote.textContent(),one);
   await limit.fill('1');
   assert.match(await preview.textContent(),/No match for both settings/);
   assert.match(await match.getAttribute('data-compare-fit'),/^(above-cap|both)$/);
   const proposal=await quote.textContent();
   const action=match.locator('button[data-compare-action]');
   const id=await match.getAttribute('data-compare-match');
   await action.click();
   assert.match(page.url(),new RegExp('#/planner/'+id+'$'),'first click immediately after editing must open the planner');
   assert.equal(await page.locator('#studioQuote .studio-quote-price strong').textContent(),proposal);
   for(const [field,value] of [['days','16'],['people','3'],['limit','1'],['planMonth','4']]){
    assert.equal(await page.locator('#'+field).inputValue(),value);
   }
   await page.goBack();
   assert.equal(await limit.inputValue(),'1');
   assert.equal(await action.evaluate(e=>document.activeElement===e),true);
   assert.ok((await preview.textContent()).includes(proposal));
   const jump=page.getByRole('button',{name:'See recommendation',exact:true});
   const matchHead=page.locator('#compareMatchTitle');
   await jump.press('Enter');
   assert.ok(await matchHead.evaluate(e=>e===document.activeElement));
   if(width<1000)assert.ok(await matchHead.evaluate(e=>e.getBoundingClientRect().top>=document.querySelector('header').getBoundingClientRect().bottom-1),'header must not cover the recommendation heading');
   await match.getByRole('button',{name:'Back to trip brief'}).press('Enter');
   assert.ok(await jump.evaluate(e=>e===document.activeElement));
   assert.notEqual(await jump.getAttribute('tabindex'),'-1');
   if(width<1000)assert.ok(await jump.evaluate(e=>e.getBoundingClientRect().top>=document.querySelector('header').getBoundingClientRect().bottom-1),'header must not cover the return target');
   await limit.fill('');
   assert.match(await preview.textContent(),/suggested this month/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(process.env.ATLAS_SCREENSHOTS){
    await page.locator('.compare-live-preview').scrollIntoViewIfNeeded();
    await page.screenshot({path:'/tmp/atlas574-'+width+'.png'});
   }
   assert.deepEqual(errors,[]);
   console.log(width+'px: live quote, first-click planner handoff, Back and preview jumps passed');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
