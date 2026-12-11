const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const rect=(locator,partial=false)=>locator.evaluate((node,partial)=>{
 const r=node.getBoundingClientRect(),h=document.querySelector('body > header').getBoundingClientRect(),nav=document.querySelector('#mobileNav').getBoundingClientRect();
 const top=h.right>r.left&&h.left<r.right?Math.max(0,h.bottom):0;
 const bottom=nav.height?Math.min(innerHeight,nav.top):innerHeight;
 return {shown:r.top>=top-1&&(partial?r.top+Math.min(100,r.height)<bottom:r.bottom<=bottom+1),top:r.top,bottom:r.bottom,ceiling:top,floor:bottom,focused:document.activeElement===node};
},partial);
async function visible(page,selector,partial){
 const result=await rect(page.locator(selector),partial);
 assert.ok(result.focused&&result.shown,selector+' '+JSON.stringify(result));
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[320,640],[390,844],[844,390],[900,710],[1100,710],[1366,768],[1920,1080]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   for(const [country,city,category,id,grade] of [
    ['21','Lisbon','culture','21-4','Verified site'],
    ['1','Vladivostok','beaches','1-2','Approximate area only']
   ]){
    await page.goto(url+'#/country/'+country);
    await page.getByRole('button',{name:new RegExp('^'+city+' \\d+ places')}).press('Enter');
    await visible(page,'#countryPlacesTitle');
    await page.locator('#countryCategoryFilter').selectOption(category);
    const photo=page.locator('[data-city-photo="'+id+'"]');
    assert.equal(await photo.locator('img').evaluate(async img=>{await img.decode();return img.complete&&img.naturalWidth>0}),true);
    await page.getByRole('button',{name:'Open city map',exact:true}).press('Enter');
    await visible(page,'#map',true);
    assert.match(await page.locator('.country-map-edition-head').innerText(),new RegExp(city+'\\s+.*'+category,'i'));
    await page.getByRole('button',{name:'Return to place list',exact:true}).click();
    await visible(page,'#countryPlacesTitle');
    assert.equal(await page.locator('.country-map-edition-head').count(),0);
    assert.equal(await page.locator('#countryCategoryFilter').inputValue(),category);
    assert.equal(await page.locator('#countryHubFilter').inputValue(),city);
    await page.locator('[data-city-photo-map="'+id+'"]').press('Enter');
    await visible(page,'#countryMapPreviewTitle');
    assert.equal(await page.locator('[data-map-preview]').getAttribute('data-map-preview'),id);
    assert.equal(await page.locator('.country-map-preview-pill').textContent(),grade);
    assert.equal(await page.locator('[data-map-subject="'+id+'"]').getAttribute('aria-pressed'),'true');
    await page.getByRole('button',{name:'View map above',exact:true}).press('Enter');
    await visible(page,'#map',true);
    await page.locator('#countryMapFeaturedGuide').press('Enter');
    await page.waitForURL(new RegExp('#/place/'+id+'$'));
    await page.goBack();
    assert.equal(await page.locator('[data-map-preview]').getAttribute('data-map-preview'),id);
    await page.locator('#countryMapPlacePlan').press('Enter');
    await page.waitForURL(new RegExp('#/planner/'+country+'$'));
    assert.equal(await page.locator('#hub').inputValue(),city);
    await page.goBack();
    assert.equal(await page.locator('[data-map-preview]').getAttribute('data-map-preview'),id);
    await page.getByRole('button',{name:'Show in list',exact:true}).press('Enter');
    await visible(page,'[data-browse-place="'+id+'"] .catalog-guide-open');
    await page.getByRole('button',{name:'Back to city places',exact:true}).press('Enter');
    await visible(page,'#countryPlacesTitle');
    assert.equal(await page.locator('#countryCategoryFilter').inputValue(),category);
    assert.equal(await photo.count(),1);
   }
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(process.env.ATLAS_SCREENSHOTS&&[320,1100].includes(width)){
    await page.getByRole('button',{name:'Open city map',exact:true}).press('Enter');
    await page.screenshot({path:'/tmp/atlas-city-map-5102-'+width+'.png'});
   }
   await page.close();
   console.log(width+'×'+height+': visible city list, map, preview and preserved guide/plan return');
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
