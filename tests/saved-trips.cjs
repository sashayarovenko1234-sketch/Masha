const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const {readFile}=require('node:fs/promises');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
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
   // Bangkok received city images after this migration test was written.
   assert.ok(await legacy.getByText('Base city photograph',{exact:false}).isVisible());
   assert.equal(await legacy.locator('img').getAttribute('data-photo-id'),await page.evaluate(()=>ATLAS_PHOTOS.find(x=>x.country==='2'&&placeBy(x.place)?.city==='Bangkok')?.place));
   const uncovered=await page.evaluate(()=>{
    for(const c of DATA)for(const p of c.places){
     if(!ATLAS_PHOTOS.some(x=>x.country===c.id&&placeBy(x.place)?.city===p.city))return [c.id,p.city];
    }
    return null;
   });
   if(uncovered){
    await page.evaluate(([country,hub])=>localStorage.setItem('atlas.savedPlan.'+country,JSON.stringify({country,fields:{hub,days:'5',people:'2'}})),uncovered);
    await page.reload();
    assert.ok(await shelf.locator('[data-collection-trip="'+uncovered[0]+'"]').getByText('Country photo',{exact:true}).isVisible());
   }
   const exportAction=tokyo.getByRole('button',{name:'Download trip in Japan'});
   const downloaded=page.waitForEvent('download');
   await exportAction.press('Enter');
   const exportText=await readFile(await (await downloaded).path(),'utf8');
   assert.match(exportText,/ATLAS TRAVEL \| Japan\nTokyo/);
   assert.match(exportText,/8 days \/ 3 travellers/);
   assert.ok(exportText.includes('Domestic estimate: '+quote));
   const prepare=tokyo.getByRole('button',{name:'Prepare trip in Japan'});
   await prepare.press('Enter');
   await page.waitForURL(/#\/essentials\/0$/);
   assert.match(await page.locator('#app').innerText(),/April/);
   assert.ok(await page.evaluate(()=>prepContext.itinerary&&prepContext.stops.length>0&&prepContext.stops.every(x=>placeBy(x.id).city==='Tokyo')));
   await page.goBack();
   assert.ok(await prepare.evaluate(el=>document.activeElement===el));
   const resume=tokyo.getByRole('button',{name:'Resume trip in Japan'});
   await resume.press('Enter');
   await page.waitForURL(/#\/planner\/0$/);
   for(const [id,value] of [['hub','Tokyo'],['days','8'],['people','3'],['planMonth','4'],['tier','economy'],['focus','culture'],['limit','160000']])assert.equal(await page.locator('#'+id).inputValue(),value);
   assert.equal(await plannerQuote.innerText(),quote);
   await page.goBack();
   assert.ok(await resume.evaluate(el=>document.activeElement===el));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   const remove=tokyo.getByRole('button',{name:'Remove trip in Japan'});
   await remove.press('Enter');
   const undo=page.getByRole('button',{name:'Undo removal'});
   assert.equal(await tokyo.count(),0);
   assert.equal(await legacy.count(),1);
   assert.ok(await undo.evaluate(el=>document.activeElement===el));
   await undo.press('Enter');
   assert.equal(await tokyo.count(),1);
   assert.ok(await resume.evaluate(el=>document.activeElement===el));
   const count=await page.evaluate(()=>JSON.parse(localStorage.getItem('atlas.savedPlan.0')).fields.days);
   assert.equal(count,'8');
   assert.deepEqual(errors,[]);
   if(process.env.ATLAS_SCREENSHOTS){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'/tmp/saved-trips-'+width+'.png'});}
   console.log(width+'px: save, photo shelf, legacy data, exact restored quote and back focus passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
