const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
const cases=[
 ['0',['0-8','0-6'],'4',/Cherry blossom by the lake/,'Fujikawaguchiko','photo-spots'],
 ['21',['21-8','21-9'],'7',/A summer beach day/,'Lagos','beaches'],
 ['17',['17-9','17-1'],'8',/Kruger’s dry season/,'Skukuza','nature'],
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[1366,768],[390,844],[375,667]]){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',offline:!process.env.ATLAS_URL});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   const book=page.locator('#regionalSeasons'),picker=book.locator('#regionalSeasonMonth');
   const openCountry=async id=>{
    await page.goto(url+'#/country/'+id,{waitUntil:'domcontentloaded'});
    await page.locator('[data-country-tab=Seasons]').press('Enter');
   };
   for(const [id,ids,month,headline,hub,category] of cases){
    await openCountry(id);
    const cards=book.locator('[data-regional-place]');
    assert.deepEqual(await cards.evaluateAll(elements=>elements.map(e=>e.dataset.regionalPlace)),ids);
    await picker.focus();
    await picker.selectOption(month);
    assert.ok(await picker.evaluate(e=>e===document.activeElement));
    const card=cards.first(),guide=card.locator('[data-regional-action^=guide-]');
    assert.match(await card.locator('h4').innerText(),headline);
    assert.match(await card.locator('.regional-season-source a').getAttribute('href'),/^https:\/\//);
    assert.equal(await book.locator('img').count(),2);
    for(const photoId of ids){
     const pic=book.locator('img[data-photo-id="'+photoId+'"]');
     await pic.scrollIntoViewIfNeeded();
     await book.locator('img[data-photo-id="'+photoId+'"][src]').waitFor({state:'attached'});
     assert.ok(await pic.evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
    }
    const firstPhoto=card.locator('[data-regional-action^=photo-]');
    await firstPhoto.press('Enter');
    assert.equal(await page.locator('dialog[open] img').getAttribute('data-photo-id'),ids[0]);
    await page.keyboard.press('Escape');
    assert.ok(await firstPhoto.evaluate(e=>e===document.activeElement));
    await guide.press('Enter');
    await page.waitForURL(new RegExp('#/place/'+ids[0]+'$'));
    await page.goBack();
    assert.ok(await guide.evaluate(e=>e===document.activeElement));
    assert.equal(await picker.inputValue(),month);
    await page.reload({waitUntil:'domcontentloaded'});
    assert.equal(await picker.inputValue(),month);
    const plan=card.locator('[data-regional-action^=plan-]');
    await plan.press('Enter');
    assert.equal(await page.locator('#hub').inputValue(),hub);
    assert.equal(await page.locator('#planMonth').inputValue(),month);
    assert.equal(await page.locator('#planAnchor').inputValue(),ids[0]);
    assert.equal(await page.locator('#focus').inputValue(),category);
    await page.goBack();
    assert.ok(await plan.evaluate(e=>e===document.activeElement));
    assert.equal(await picker.inputValue(),month);
    if(process.env.ATLAS_SCREENSHOTS&&id==='21')await book.screenshot({path:'/tmp/atlas-region-'+width+'.png'});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   }
   await openCountry('1');
   assert.equal(await book.count(),0);
   assert.match(await page.locator('#profile').innerText(),/do not have a sourced regional field guide/);
   assert.deepEqual(errors,[]);
   await context.close();
  }
 }finally{await browser.close()}
 console.log('Regional seasons: paired source-backed guides, month/history, exact photos and route anchor at four widths');
})().catch(err=>{console.error(err);process.exitCode=1});
