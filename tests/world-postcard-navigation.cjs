const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
async function focused(locator,hint){
 const r=await locator.evaluate(el=>{
  const r=el.getBoundingClientRect(),h=document.querySelector('body > header').getBoundingClientRect(),f=document.querySelector('#mobileNav').getBoundingClientRect();
  return {focus:el===document.activeElement,top:r.top,bottom:r.bottom,usableTop:h.right>r.left&&h.left<r.right?Math.max(h.bottom,0):0,usableBottom:f.height?Math.min(innerHeight,f.top):innerHeight};
 });
 assert.ok(r.focus&&r.top>=r.usableTop&&r.bottom<=r.usableBottom,hint+': '+JSON.stringify(r));
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1100,710],[1050,760],[1051,760],[320,640],[390,844],[844,390],[1366,768],[1920,1080]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}), errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/map');
   const region=page.locator('#mapRegion'),search=page.locator('#mapQuery');
   const title=page.locator('#worldPostcardTitle');
   assert.equal(await title.count(),0);
   await region.selectOption('Oceania');
   const edit=page.getByRole('button',{name:'View postcard for New Zealand',exact:true});
   await edit.press('Enter');
   await focused(title,width+' editorial');
   assert.equal(await title.innerText(),'New Zealand');
   assert.match(await page.locator('.world-postcard-heading').innerText(),/Approximate gateway/);
   const preview=page.locator('.world-postcard');
   const mapJump=page.getByRole('button',{name:'View postcard ↓',exact:true});
   const back=preview.getByRole('button',{name:'Back to map ↑',exact:true});
   await back.press('Enter');
   await focused(mapJump,width+' return to map');
   if(width===390)await mapJump.click();else await mapJump.press('Enter');
   await focused(title,width+' map toolbar');
   await preview.getByRole('button',{name:'Find in directory ↑',exact:true}).press('Enter');
   const selected=page.getByRole('button',{name:'Focus map on New Zealand',exact:true});
   await focused(selected,width+' return to directory');
   const directory=page.getByRole('button',{name:'Open New Zealand postcard',exact:true});
   await directory.press('Enter');
   await focused(title,width+' directory postcard');
   await preview.locator('.atlas-photo').evaluate(e=>e.decode());
   assert.match(await preview.locator('.photo-credit a').first().getAttribute('href'),/^https:\/\/commons.wikimedia.org\/wiki\/File:/);
   assert.match(await preview.locator('.world-postcard-facts').innerText(),/Flights excluded/);
   if(process.env.ATLAS_SCREENSHOTS&&[320,1100,1366].includes(width))await page.screenshot({path:'/tmp/world-postcard-'+width+'.png'});
   const view=preview.getByRole('button',{name:/View photograph/});
   await view.press('Enter');
   assert.equal(await page.getByRole('dialog',{name:'Photograph viewer'}).count(),1);
   await page.keyboard.press('Escape');
   assert.ok(await view.evaluate(el=>el===document.activeElement));
   await page.locator('#worldFlat').press('Enter');
   await search.fill('New Zealand');
   assert.equal(await selected.getAttribute('aria-pressed'),'true');
   await mapJump.press('Enter');
   await focused(title,width+' filtered flat map');
   const plan=preview.getByRole('button',{name:'Build itinerary',exact:true});
   await plan.press('Enter');
   await page.waitForURL(/#\/planner\/32$/);
   await page.goBack();
   await focused(plan,width+' itinerary Back');
   assert.equal(await search.inputValue(),'New Zealand');
   assert.equal(await region.inputValue(),'Oceania');
   assert.equal(await page.locator('#worldFlat').getAttribute('aria-pressed'),'true');
   if(width===1100){
    await page.evaluate(()=>localStorage.setItem('atlas.photos','off'));
    await page.reload();
    await mapJump.press('Enter');
    await focused(title,width+' illustration mode');
    assert.equal(await preview.locator('img').count(),0);
    assert.match(await preview.locator('figcaption').innerText(),/not a photograph/);
   }
   await region.selectOption('Europe');
   assert.equal(await title.count(),0);
   assert.equal(await mapJump.isVisible(),false);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow');
   console.log(width+': all three postcard entries, credit, returns and filters passed');
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
