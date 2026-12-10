const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const records=[
 ['1','Vladivostok','beaches','1-2','Dimasigida12',1400,false],
 ['1','Vladivostok','sightseeing','1-3','travelling_eidolon',1400,true],
 ['21','Lisbon','photo-spots','21-1','Sonse',1400,false],
 ['21','Lisbon','culture','21-4','Vitor Oliveira',1280,true]
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844],[375,667]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}), errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   for(const [country,city,category,id,author,nw,pinned] of records){
    await page.goto(url+'#/country/'+country);
    await page.getByRole('button',{name:new RegExp('^'+city+' \\d+ places')}).press('Enter');
    await page.locator('#countryCategoryFilter').selectOption(category);
    const photo=page.locator('[data-city-photo="'+id+'"]');
    assert.equal(await photo.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth}),nw);
    assert.match(await page.locator('.atlas-city-proof').innerText(),new RegExp((pinned?1:0)+' verified pin'));
    await photo.press('Enter');
    await page.waitForURL(new RegExp('#/place/'+id+'$'));
    assert.equal(await page.locator('.place-art img').getAttribute('data-photo-id'),id);
    assert.match(await page.locator('.guide-photo-rail .photo-credit').innerText(),new RegExp(author));
    await page.goBack();
    assert.ok(await photo.evaluate(el=>document.activeElement===el));
    await page.locator('#countryViewMap').press('Enter');
    const pins=page.locator('[data-site-pin]');
    assert.equal(await pins.count(),pinned?1:0);
    if(pinned){
     await pins.first().press('Enter');
     await page.waitForURL(new RegExp('#/place/'+id+'$'));
     assert.match(await page.locator('.atlas-field-map .fine').innerText(),id==='1-3'?/not the admission gate/:/not a ticket entrance/);
     await page.goBack();
    }
   }
   for(const [country,city,expected,lead] of [
    ['1','Vladivostok',['1-0','1-1','1-2','1-3','1-4','1-5'],'1-0'],
    ['21','Lisbon',['21-1','21-0','21-2','21-3','21-4'],'21-1']
   ]){
    await page.goto(url+'#/country/'+country);
    await page.getByRole('button',{name:new RegExp('^'+city+' \\d+ places')}).press('Enter');
    const card=page.locator('.atlas-city-edition');
    assert.equal(await card.locator('[data-city-photo]').getAttribute('data-city-photo'),lead);
    assert.deepEqual(await page.locator('.atlas-city-edition [data-city-photo], .atlas-city-photo-desk [data-city-photo]').evaluateAll(els=>els.map(e=>e.dataset.cityPhoto)),expected);
    assert.ok(await page.locator('.atlas-city-photo-desk').evaluate(el=>document.querySelector('#countryPlacesResults').compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING),'contact sheet follows the results');
    assert.match(await card.locator('.atlas-city-proof').innerText(),new RegExp(expected.length+' real photographs'));
    if(process.env.ATLAS_SCREENSHOTS)await page.locator('.atlas-city-spread').screenshot({path:'/tmp/atlas-city-spread-'+country+'-'+width+'.png'});
    await page.getByRole('button',{name:'Open city map',exact:true}).press('Enter');
    assert.ok(await page.locator('#map').evaluate(e=>e===document.activeElement));
    assert.equal(await page.locator('#countryHubFilter').inputValue(),city);
    const pins=page.locator('[data-site-pin]');
    assert.equal(await pins.count(),3);
    await page.getByRole('button',{name:'Back to city places',exact:true}).press('Enter');
    assert.ok(await page.locator('#countryPlacesTitle').evaluate(e=>e===document.activeElement));
   }
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   console.log(width+'px: sourced Lisbon and Vladivostok photography, credits and verified map scope');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
