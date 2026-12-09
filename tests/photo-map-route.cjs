const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
const fixtures=[
 ['1','Vladivostok','1-2','Glass Beach','beaches',false],
 ['21','Lisbon','21-4','Jerónimos Monastery','culture',true],
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',offline:!process.env.ATLAS_URL});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   for(const [country,city,id,name,category,exact] of fixtures){
    await page.goto(url+'#/country/'+country,{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:new RegExp('^'+city+' \\d+ places')}).press('Enter');
    const onMap=page.getByRole('button',{name:'Show on map: '+name});
    assert.equal(await onMap.count(),1);
    await onMap.press('Enter');
    const title=page.locator('#countryMapPreviewTitle'),preview=page.locator('[data-map-preview="'+id+'"]');
    assert.equal(await title.innerText(),name);
    assert.ok(await title.evaluate(e=>document.activeElement===e));
    assert.equal(await preview.locator('img').getAttribute('data-photo-id'),id);
    assert.equal(await preview.locator('.country-map-preview-pill').textContent(),exact?'Verified site':'Approximate area only');
    assert.equal(await page.locator('#countryCategoryFilter').inputValue(),'all');
    assert.equal(await page.locator('[data-map-subject="'+id+'"]').getAttribute('aria-pressed'),'true');
    const plan=preview.getByRole('button',{name:'Plan around '+name});
    await plan.press('Enter');
    for(const [key,value] of [['hub',city],['planAnchor',id],['focus',category],['routeMode','single']]){
     assert.equal(await page.locator('#'+key).inputValue(),value);
    }
    assert.equal(Number((await page.locator('.plan-budget>strong').textContent()).replace(/\D/g,'')),await page.evaluate(()=>estimate(cBy(selected),7,2).total));
    await page.goBack();
    assert.ok(await plan.evaluate(e=>document.activeElement===e));
    assert.equal(await page.locator('[data-map-subject="'+id+'"]').getAttribute('aria-pressed'),'true');
    await page.reload({waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('[data-map-subject="'+id+'"]').getAttribute('aria-pressed'),'true');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   }
   assert.deepEqual(errors,[]);
   await context.close();
  }
 }finally{await browser.close()}
 console.log('City photos select the correct verified or approximate map spot and anchor a single-hub plan');
})().catch(err=>{console.error(err);process.exitCode=1});
