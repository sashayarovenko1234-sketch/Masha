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
   await page.goto(url+'#/planner/0');
   const plannerQuote=page.locator('#studioQuote .studio-quote-price strong');
   await page.locator('#hub').selectOption({label:'Tokyo'});
   await page.locator('#days').fill('8');
   await page.locator('#people').fill('3');
   await page.locator('#planMonth').selectOption('4');
   await page.locator('#tier').selectOption('economy');
   await page.locator('#focus').selectOption('culture');
   await page.locator('#limit').fill('160000');
   const quote=await plannerQuote.innerText();
   const save=page.getByRole('button',{name:'Save itinerary',exact:true});
   const shelfLink=page.getByRole('button',{name:'View saved trips',exact:true});
   assert.equal(await shelfLink.isVisible(),false);
   await save.press('Enter');
   assert.match(await page.locator('#planSaveStatus').innerText(),/saved on this device/);
   await shelfLink.press('Enter');
   await page.waitForURL(/#\/collection$/);
   const shelf=page.getByRole('region',{name:'Your planned trips'});
   const tokyo=shelf.locator('[data-collection-trip="0"]');
   assert.match(await tokyo.innerText(),/Tokyo/);
   assert.match(await tokyo.innerText(),/April · 8 days · 3 travellers/);
   assert.match(await tokyo.innerText(),/Group estimate when saved · no airfare/);
   assert.equal(await tokyo.locator('.collection-trip-quote strong').innerText(),quote);
   const img=tokyo.locator('.atlas-photo');
   await img.scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>document.querySelector('[data-collection-trip="0"] img')?.naturalWidth>0);
   const title=await img.getAttribute('alt');
   assert.ok(title&&title.length>5);
   await page.reload();
   await page.evaluate(()=>{
    localStorage.setItem('atlas.savedPlan.2',JSON.stringify({country:'2',fields:{days:'5',people:'2',hub:'Bangkok',planMonth:'11',tier:'comfort'}}));
    localStorage.setItem('atlas.savedPlan.1',JSON.stringify({country:'0',fields:{days:'5',people:'2'}}));
   });
   await page.reload();
   const legacy=shelf.locator('[data-collection-trip="2"]');
   assert.match(await legacy.innerText(),/November · 5 days · 2 travellers/);
   assert.equal(await legacy.locator('.collection-trip-quote').count(),0);
   assert.equal(await shelf.locator('[data-collection-trip="1"]').count(),0);
   const resume=tokyo.getByRole('button',{name:'Resume trip in Japan'});
   await resume.press('Enter');
   await page.waitForURL(/#\/planner\/0$/);
   for(const [id,value] of [['hub','Tokyo'],['days','8'],['people','3'],['planMonth','4'],['tier','economy'],['focus','culture'],['limit','160000']])assert.equal(await page.locator('#'+id).inputValue(),value);
   assert.equal(await plannerQuote.innerText(),quote);
   await page.goBack();
   assert.ok(await resume.evaluate(el=>document.activeElement===el));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.deepEqual(errors,[]);
   if(process.env.ATLAS_SCREENSHOTS){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'/tmp/saved-trips-'+width+'.png'});}
   console.log(width+'px: save, photo shelf, legacy data, exact restored quote and back focus passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
