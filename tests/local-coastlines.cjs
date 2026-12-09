const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[390,844]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',err=>errors.push(String(err)));
   const canvas=page.locator('#map');
   for(const [country,city] of [['1','Vladivostok'],['21','Lisbon'],['20','Barcelona'],['0','Kyoto']]){
    await page.goto(url+'#/country/'+country,{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:new RegExp('^'+city+' [0-9]+ places')}).press('Enter');
    await page.locator('#countryViewMap').press('Enter');
    await canvas.scrollIntoViewIfNeeded();
    const expect=city==='Kyoto'?'grid':'coastline';
    await page.waitForFunction(mode=>document.getElementById('map').dataset.localBasemap===mode,expect);
    assert.equal(await page.locator('.country-map-main a[href*="naturalearthdata.com"]').count(),city==='Kyoto'?0:1);
    if(city==='Vladivostok'){
     const [land,water]=await canvas.evaluate(e=>{
      const c=cBy(selected),d=countryMapData(c,places.filter(p=>p.countryId===c.id&&p.city===city)),box=e.getBoundingClientRect();
      return [[131.867,43.04],[131.987,43.032]].map(([lon,lat])=>{
       const [x,y]=mapProject(lon,lat,d.focus.lon,d.focus.lat,d.focus.zoom,box.width,box.height);
       return [...e.getContext('2d').getImageData(Math.round(x*e.width/box.width),Math.round(y*e.height/box.height),1,1).data].slice(0,3);
      });
     });
     assert.deepEqual(land,[230,226,198]);
     assert.notDeepEqual(water,land);
     if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas-coast-'+width+'.png'});
     for(let i=0;i<62;i++)await canvas.press('ArrowRight');
     await page.waitForFunction(()=>document.getElementById('map').dataset.localBasemap==='grid');
     await canvas.press('Home');
     await page.waitForFunction(()=>document.getElementById('map').dataset.localBasemap==='coastline');
    }
   }
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': 3 sourced land layers, palette, pan/reset fallback and non-coastal map passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
