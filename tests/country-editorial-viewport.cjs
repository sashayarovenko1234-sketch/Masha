const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
async function visible(locator){
 const r=await locator.evaluate(node=>{
  const r=node.getBoundingClientRect(),h=document.querySelector('body > header').getBoundingClientRect(),f=document.querySelector('#mobileNav').getBoundingClientRect();
  const top=h.right>r.left&&h.left<r.right?Math.max(h.bottom,0):0,bottom=f.height?f.top:innerHeight;
  return {r:r.top,rb:r.bottom,top,bottom,focus:document.activeElement===node};
 });
 assert.ok(r.focus&&r.r>=r.top-1&&r.rb<=r.bottom+1,JSON.stringify(r));
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[320,640],[390,844],[844,390],[900,710],[1100,710],[1366,768],[1920,1080]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
   const button=(name)=>page.getByRole('button',{name,exact:true});
   const edition=page.locator('#countryAtlasEdition'),collections=page.locator('#countryInterest');
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/country/21',{waitUntil:'domcontentloaded'});
   await button('Collections ↓').press('Enter');
   await visible(page.locator('#countryInterestTitle'));
   const selected=collections.locator('[data-interest-cat="culture"]');
   await selected.click();
   await visible(selected);
   assert.equal(await selected.getAttribute('aria-pressed'),'true');
   await button('Browse the photo edition').press('Enter');
   await visible(page.locator('#countryAtlasEditionTitle'));
   if(process.env.ATLAS_SCREENSHOTS&&[320,1100].includes(width))await page.screenshot({path:'/tmp/atlas5104-edition-'+width+'.png'});
   const palace=edition.locator('[data-edition-place="21-5"]');
   const photo=palace.getByRole('button',{name:/^View photograph/});
   assert.match(await palace.locator('.photo-credit').textContent(),/Sergey Pesterev/);
   await photo.press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),'21-5');
   await page.keyboard.press('Escape');
   assert.ok(await photo.evaluate(e=>document.activeElement===e));
   const guide=palace.getByRole('button',{name:'Explore Pena Palace',exact:true});
   await guide.press('Enter');await page.waitForURL(/#\/place\/21-5$/);
   await page.goBack();await visible(guide);
   await button('Explore themed collections').click();
   await visible(page.locator('#countryInterestTitle'));
   assert.equal(await selected.getAttribute('aria-pressed'),'true');
   await collections.getByRole('button',{name:'Back to guide sections',exact:true}).click();
   await visible(page.locator('#countrySectionsTitle'));
   await button('Statistics').press('Enter');
   await button('Photo edition ↓').press('Enter');
   await visible(page.locator('#countryAtlasEditionTitle'));
   assert.equal(await button('Overview').getAttribute('aria-pressed'),'true');
   await button('Explore themed collections').press('Enter');
   await visible(page.locator('#countryInterestTitle'));
   const plan=page.locator('#countryInterestPlan');
   await plan.click();
   await page.waitForURL(/#\/planner\/21$/);
   assert.equal(await page.locator('#focus').inputValue(),'culture');
   await page.goBack();await visible(plan);
   assert.equal(await selected.getAttribute('aria-pressed'),'true');
   await page.goto(url+'#/country/1',{waitUntil:'domcontentloaded'});
   await button('Collections ↓').click();
   await visible(page.locator('#countryInterestTitle'));
   assert.equal(await button('Browse the photo edition').count(),0);
   if(width===390){
    await page.evaluate(()=>photoSettings());
    assert.match(await collections.locator('.country-interest-caption').textContent(),/Atlas illustration/);
    await page.goto(url+'#/country/21');
    await button('Photo edition ↓').click();
    assert.equal(await edition.locator('img').count(),0);
    assert.ok(await edition.getByText('Atlas illustration, not a photograph.',{exact:true}).count()>0);
   }
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.close();
   console.log(width+'×'+height+': visible editorial headings, credits, theme and guide/planner return');
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
