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
   const region=page.locator('#seasonRegion'),interest=page.locator('#seasonCat');
   const april=page.getByRole('button',{name:/^April: [0-9]+ suggestion/});
   await region.selectOption('Asia');
   await interest.selectOption('nature');
   await april.press('Enter');
   assert.equal(await april.getAttribute('aria-pressed'),'true');
   assert.match(await page.locator('#seasonMastheadIndex').textContent(),/04April/);
   const fit=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
   assert.ok(await fit());
   const highlight=page.locator('.season-postcard');
   const leadId=await highlight.getAttribute('data-season-country');
   const lead=highlight.getByRole('button',{name:/^Plan April trip in /});
   assert.ok(await highlight.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   const otherPlan=page.locator('.season-country-list [data-season-plan]').first();
   const otherId=await otherPlan.getAttribute('data-season-plan');
   assert.notEqual(leadId,otherId);
   if(process.env.ATLAS_SCREENSHOTS){
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:'/tmp/season-studio-'+width+'.png'});
    await highlight.screenshot({path:'/tmp/season-highlight-'+width+'.png'});
   }
   for(const [button,id] of [[lead,leadId],[otherPlan,otherId]]){
    await button.press('Enter');
    await page.waitForURL(new RegExp('#/planner/'+id+'$'));
    assert.equal(await page.locator('#country').inputValue(),id);
    assert.equal(await page.locator('#planMonth').inputValue(),'4');
    assert.equal(await page.locator('#focus').inputValue(),'nature');
    await page.reload({waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('#planMonth').inputValue(),'4');
    assert.equal(await page.locator('#focus').inputValue(),'nature');
    await page.goBack();
    assert.equal(await region.inputValue(),'Asia');
    assert.equal(await interest.inputValue(),'nature');
    assert.equal(await april.getAttribute('aria-pressed'),'true');
    assert.equal(await button.evaluate(el=>document.activeElement===el),true);
   }
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await region.inputValue(),'Asia');
   assert.equal(await interest.inputValue(),'nature');
   assert.equal(await april.getAttribute('aria-pressed'),'true');
   assert.deepEqual(errors,[]);
   console.log(width+'px: seasonal month and interest carry into planner; browser back, focus and reload preserve the shortlist');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
