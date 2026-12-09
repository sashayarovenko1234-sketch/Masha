const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const photos=[
 ['1-4','Historic Millionka district, Vladivostok','Dmitry Kiselev'],
 ['1-5','Sportivnaya Harbour, Vladivostok','Artem Svetlov'],
 ['1-7','Red Square, Moscow','Юрий Д.К.'],
 ['1-8','Winter Palace, State Hermitage Museum, Saint Petersburg','Ninara'],
 ['1-9','Shamanka Rock on Olkhon Island, Lake Baikal','Vyacheslav Argenberg']
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[390,844]]){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',offline:!process.env.ATLAS_URL});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   for(const [id,title,author] of photos){
    await page.goto(url+'#/place/'+id,{waitUntil:'domcontentloaded'});
    const img=page.locator('.place-art img');
    assert.equal(await img.getAttribute('data-photo-id'),id);
    assert.equal(await img.getAttribute('alt'),title);
    assert.ok(await img.evaluate(async e=>{await e.decode();return e.naturalWidth>=960}));
    const links=page.locator('.guide-photo-rail .photo-credit a');
    assert.ok((await links.first().innerText()).includes(author));
    assert.match(await links.first().getAttribute('href'),/^https:\/\/commons\.wikimedia\.org/);
    assert.match(await links.last().getAttribute('href'),/^https:\/\/creativecommons\.org/);
   }
   await page.goto(url+'#/place/1-6',{waitUntil:'domcontentloaded'});
   assert.equal(await page.locator('.place-art img').count(),0);
   assert.match(await page.locator('.atlas-field-illustration').innerText(),/not a photograph/);
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await context.close();
  }
 }finally{await browser.close()}
 console.log('Five exact Russian place photographs, credits and the honest market fallback verified');
})().catch(err=>{console.error(err);process.exitCode=1});
