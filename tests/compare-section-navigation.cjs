const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
async function visibleFocus(page,id,width){
 const actual=await page.locator('#'+id).evaluate(el=>{
  const r=el.getBoundingClientRect(),h=document.querySelector('body > header').getBoundingClientRect(),f=document.querySelector('#mobileNav').getBoundingClientRect();
  const top=h.right>r.left&&h.left<r.right?Math.max(h.bottom,0):0;
  const bottom=f.height?Math.min(innerHeight,f.top):innerHeight;
  return {focused:el===document.activeElement,visible:r.top>=top&&r.bottom<=bottom,top:r.top,bar:top,bottom:r.bottom,limit:bottom};
 });
 assert.ok(actual.focused&&actual.visible,width+'px '+id+': '+JSON.stringify(actual));
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[900,710],[1100,768],[320,640],[390,844],[844,390],[1366,768],[1920,1080]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}), errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/compare');
   if(width===1100)await page.locator('#themeSwitch').click();
   const nav=page.getByRole('navigation',{name:'Comparison sections'});
   await nav.getByRole('button',{name:'Spending'}).press('Enter');
   await visibleFocus(page,'compareLedgerTitle',width);
   for(const [name,id] of [['Season calendar','compareSeasonTitle'],['Country details','compareDetailsTitle'],['Destinations','compareShortlistTitle'],['Recommendation','compareMatchTitle'],['Trip settings','compareTitle']]){
    const button=nav.getByRole('button',{name,exact:true});
    if(width===390)await button.click();else await button.press('Enter');
    await visibleFocus(page,id,width);
   }
   await page.locator('#compareSeeMatch').press('Enter');
   await visibleFocus(page,'compareMatchTitle',width);
   await page.locator('.compare-match').getByRole('button',{name:'Back to trip brief'}).press('Enter');
   await visibleFocus(page,'compareSeeMatch',width);
   await page.locator('#compareSeeMatch').press('Enter');
   await page.getByRole('button',{name:'Explore other months'}).press('Enter');
   await visibleFocus(page,'compareSeasonTitle',width);
   await page.locator('[data-compare-month="7"]').press('Enter');
   const july=page.locator('[data-compare-month="7"]');
   assert.equal(await july.getAttribute('aria-pressed'),'true');
   assert.equal(await july.evaluate(el=>el===document.activeElement),true);
   await page.locator('.compare-season-panel').getByRole('button',{name:'Back to sections'}).press('Enter');
   await visibleFocus(page,'compareSectionTitle',width);
   if(process.env.ATLAS_SCREENSHOTS&&[320,900,1366].includes(width))await page.screenshot({path:'/tmp/compare-sections-'+width+'.png'});
   await page.locator('.compare-ledger').getByRole('button',{name:'Back to trip settings'}).press('Enter');
   await visibleFocus(page,'compareTitle',width);
   await page.locator('#compare2').selectOption('');
   await page.locator('#compareMonth').selectOption('April');
   const people=page.locator('#comparePeople');
   await people.fill('0');
   assert.equal(await nav.getByRole('button',{name:'Spending'}).count(),0);
   assert.equal(await nav.getByRole('button',{name:'Recommendation'}).count(),0);
   assert.equal(await nav.getByRole('button',{name:'Country details'}).count(),0);
   assert.equal(await page.locator('[data-compare-ledger-total]').count(),0);
   await nav.getByRole('button',{name:'Destinations'}).press('Enter');
   await visibleFocus(page,'compareReferenceTitle',width);
   await nav.getByRole('button',{name:'Season calendar'}).press('Enter');
   await visibleFocus(page,'compareSeasonTitle',width);
   assert.match(await page.locator('.compare-season-status').innerText(),/April/);
   await page.locator('#compareSeeMatch').press('Enter');
   await visibleFocus(page,'comparePeople',width);
   assert.equal(await people.inputValue(),'0');
   await people.fill('3');
   await nav.getByRole('button',{name:'Spending'}).press('Enter');
   await visibleFocus(page,'compareLedgerTitle',width);
   assert.equal(await page.locator('[data-compare-ledger-total]').count(),2);
   assert.equal(await page.locator('#compare2').inputValue(),'');
   assert.equal(await page.locator('#compareMonth').inputValue(),'April');
   assert.match(page.url(),/#\/compare$/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal document overflow');
   assert.deepEqual(errors,[]);
   console.log(width+'px: section jumps, return paths and paused estimates passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
