const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const { pathToFileURL }=require('node:url');
const path=require('node:path');
const sources=[
 ['17-1','Krigore','4.0','African_penguin_colony_at_Boulders_Beach.jpg'],
 ['17-9','LBM1948','4.0','Kruger_N.P._04.jpg'],
 ['29-3','Mteixeira62','3.0','Ipanema_e_o_Morro_Dois_Irm%C3%A3os.JPG'],
 ['30-1','Maksym Kozlenko','3.0','Bondi_Beach_from_above.jpg']
];
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
const hosted=url.startsWith('http')&&!url.includes('/offline.html');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   for(const [id,author,license,file] of sources){
    await page.goto(url+'#/place/'+id,{waitUntil:'domcontentloaded'});
    const hero=page.locator('.place-art .atlas-photo');
    assert.equal(await hero.getAttribute('data-photo-id'),id);
    assert.ok(await hero.evaluate(async img=>{await img.decode();return img.naturalWidth})===(hosted&&id.startsWith('17-')&&width!==1920?960:1400));
    await page.getByRole('button',{name:'View full photograph',exact:true}).press('Enter');
    const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
    const credits=viewer.locator('.photo-credit');
    assert.match(await credits.innerText(),new RegExp(author));
    assert.deepEqual(await credits.locator('a').evaluateAll(a=>a.map(e=>e.getAttribute('href'))),[
     'https://commons.wikimedia.org/wiki/File:'+file,'https://creativecommons.org/licenses/by-sa/'+license+'/'
    ]);
    const image=viewer.locator('.viewer-photo');
    assert.ok(await image.evaluate(async img=>{await img.decode();return img.naturalWidth===1400}));
    await page.keyboard.press('Escape');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   }
   assert.deepEqual(errors,[]);
   console.log(width+'px: responsive covers, full-size viewer images, photographers and licenses passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
