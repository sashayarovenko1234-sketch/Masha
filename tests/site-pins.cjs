const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height,deviceScaleFactor] of [[1366,768,1],[1920,1080,1],[390,844,2]]){
   const page=await browser.newPage({viewport:{width,height},deviceScaleFactor,reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   const pins=page.locator('[data-site-pin]'),canvas=page.locator('#map'),cat=page.locator('#countryCategoryFilter'),hub=page.locator('#countryHubFilter');
   const ids=()=>page.locator('#countryPlacesResults [data-browse-place]').evaluateAll(x=>x.map(e=>e.dataset.browsePlace));
   const clickPin=async id=>{
    await canvas.scrollIntoViewIfNeeded();
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const pos=await canvas.evaluate((el,pinId)=>{
     const scoped=places.filter(p=>p.countryId===selected&&(city==='all'||p.city===city)&&(cat==='all'||p.category===cat));
     const data=countryMapData(cBy(selected),scoped);
     const p=data.points.find(p=>p.id===pinId&&p.pinKind==='site');
     if(!p)throw Error('Missing exact map point '+pinId);
     const box=el.getBoundingClientRect();
     const [x,y]=mapProject(p.lon,p.lat,data.focus.lon,data.focus.lat,data.focus.zoom,box.width,box.height);
     return {x,y};
    },id);
    await canvas.click({position:pos});
    assert.equal(await page.locator('#countryMapPreview [data-map-preview]').getAttribute('data-map-preview'),id);
    await page.locator('#countryMapFeaturedGuide').press('Enter');
    await page.waitForURL(new RegExp('#/place/'+id+'$'),{timeout:3500});
   };
   await page.goto(url+'#/country/1',{waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:/^Vladivostok 7 places/}).press('Enter');
   const all=await ids();assert.equal(all.length,7);
   await page.locator('#countryViewMap').press('Enter');
   assert.deepEqual(await ids(),all);
   assert.deepEqual(await pins.evaluateAll(x=>x.map(e=>e.dataset.sitePin)),['1-0','1-1','1-3']);
   assert.match(await page.locator('.country-map-pin-index').innerText(),/4 places have no verified point/);
   assert.equal(await canvas.evaluate(el=>{
    const d=countryMapData(cBy(selected),places.filter(p=>p.countryId===selected&&p.city===city));
    const box=el.getBoundingClientRect();
    return d.points.every(p=>{const [x,y]=mapProject(p.lon,p.lat,d.focus.lon,d.focus.lat,d.focus.zoom,box.width,box.height);return x>10&&y>10&&x<box.width-10&&y<box.height-10});
   }),true,'all initial pins fit a wide, shallow map');
   assert.equal(await page.evaluate(()=>placeBy('1-0').lat),43.12);
   if(process.env.ATLAS_SCREENSHOTS){
    await canvas.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await page.screenshot({path:'/tmp/atlas5-sitepins-'+width+'.png'});
   }
   await clickPin('1-1');
   assert.match(await page.locator('.atlas-field-map .fine').innerText(),/Lighthouse landmark.*Russian Geographical Society/);
   await page.goBack();
   assert.equal(await page.locator('#countryMapFeaturedGuide').evaluate(e=>document.activeElement===e),true);
   assert.equal(await page.locator('#countryMapPreview [data-map-preview]').getAttribute('data-map-preview'),'1-1');
   assert.deepEqual(await ids(),all);
   await cat.selectOption('nature');
   assert.deepEqual(await ids(),['1-0']);
   assert.deepEqual(await pins.evaluateAll(x=>x.map(e=>e.dataset.sitePin)),['1-0']);
   await pins.first().press('Enter');
   await page.waitForURL(/#\/place\/1-0$/);
   assert.match(await page.locator('.atlas-field-map .fine').innerText(),/not the trailhead/);
   await page.goBack();
   assert.equal(await pins.first().evaluate(e=>e===document.activeElement),true);
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await hub.inputValue(),'Vladivostok');
   assert.equal(await cat.inputValue(),'nature');
   await page.goto(url+'#/country/20');
   await page.getByRole('button',{name:/^Barcelona 4 places/}).press('Enter');
   await page.locator('#countryViewMap').press('Enter');
   assert.deepEqual(await pins.evaluateAll(x=>x.map(e=>e.dataset.sitePin)),['20-0','20-1','20-2','20-3']);
   await cat.selectOption('food');
   assert.deepEqual(await ids(),['20-3']);
   await clickPin('20-3');
   await page.goBack();
   assert.deepEqual(await ids(),['20-3']);
   await cat.selectOption('nightlife');
   assert.deepEqual(await ids(),[]);
   assert.equal(await pins.count(),0);
   assert.match(await page.locator('.country-map-main .notice').innerText(),/no map pins/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': place pin pointer and keyboard, source labels, shared filters, map focus and area fallback');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
