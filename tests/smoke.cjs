const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   if(!process.env.LIVE_PHOTOS)await page.route('https://**',route=>route.request().url().startsWith(process.env.ATLAS_URL||'file:')?route.continue():route.abort());
   const url=process.env.ATLAS_URL || pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
   await page.goto(url,{waitUntil:'domcontentloaded'});
   assert.equal((await page.locator('h1').innerText()).replace(/\s+/g,' '),'The world is closer than you think.');
   assert.equal(await page.evaluate(()=>DATA.length),40);
   assert.equal(await page.evaluate(()=>places.length),400);
   const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page overflows horizontally');
   await fit();
   if(width===1366){
    const deck=page.locator('#atlasGallery');
    const next=deck.getByRole('button',{name:'Next photograph'});
    await next.focus();
    const count=await deck.locator('.gallery-thumb').count();
    assert.equal(count,15);
    for(let i=0;i<count;i++){
     const photo=deck.locator('.gallery-photo');
     assert.ok(await photo.evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
     const src=await photo.getAttribute('src');
     assert.match(src,/^(data:image\/webp;base64,|\.\.?\/(?:public\/)?media\/atlas-)/);
     await next.press('Enter');
     assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Next photograph');
    }
    await page.evaluate(()=>go('Home'));
   }
   await page.locator('#homeQuery').fill('Japan');
   await page.locator('#homeQuery').press('Enter');
   await page.locator('#region').selectOption('Asia');
   await page.locator('#catalogMedia').selectOption('photos');
   assert.equal(await page.locator('#results .tile').count(),1);
   assert.ok(await page.locator('#results .tile .atlas-photo').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   const preview=await page.locator('#results .tile .atlas-photo').getAttribute('src');
   assert.match(preview,/^(data:image\/webp;base64,|\.\.?\/(?:public\/)?media\/thumbs\/atlas-)/);
   if(url.startsWith('http')&&!url.includes('offline.html')){
    const download=page.getByRole('link',{name:'Download offline edition'});
    assert.equal(await download.getAttribute('download'),'ATLAS-TRAVEL.html');
    assert.equal(await download.getAttribute('href'),'./offline.html');
   }
   await page.locator('#sort').selectOption('budget');
   await page.locator('#results [aria-label="Explore Japan"]').click();
   await page.waitForURL(/#\/country\/0$/);
   assert.match(await page.locator('h1').innerText(),/Japan/);
   await page.reload({waitUntil:'domcontentloaded'});
   assert.match(await page.locator('h1').innerText(),/Japan/);
   await page.goBack();
   assert.equal(await page.locator('#q').inputValue(),'Japan');
   assert.equal(await page.locator('#region').inputValue(),'Asia');
   assert.equal(await page.locator('#catalogMedia').inputValue(),'photos');
   assert.equal(await page.locator('#sort').inputValue(),'budget');
   await page.goForward();
   assert.match(await page.locator('h1').innerText(),/Japan/);
   assert.ok(await page.locator('.profile-art .atlas-photo').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   await page.evaluate(()=>openPlace('0-8'));
   assert.ok(await page.locator('.place-art .atlas-photo').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   await fit();
   if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas-guide-'+width+'.png'});
   await page.goBack();
   await page.evaluate(()=>openPlace('0-0'));
   assert.equal(await page.locator('.place-art .atlas-photo').count(),0);
   assert.match(await page.locator('h1').innerText(),/Senso-ji/);
   assert.equal(new URL(page.url()).hash,'#/place/0-0');
   await page.reload({waitUntil:'domcontentloaded'});
   assert.match(await page.locator('h1').innerText(),/Senso-ji/);
   await page.goBack();
   assert.match(await page.locator('h1').innerText(),/Japan/);
   await page.evaluate(()=>go('Budget'));
   for(const [id,value] of Object.entries({days:'8',people:'2',room:'2',reserve:'0',lodging:'4000',food:'875',localTransport:'0',activities:'0',other:'0',budgetCap:'43000'}))await page.locator('#'+id).fill(value);
   assert.match(await page.locator('#cost').innerText(),/42,000 ₽/);
   assert.match(await page.locator('#cost').innerText(),/21,000 ₽/);
   assert.match(await page.locator('#cost').innerText(),/2,625 ₽/);
   assert.match(await page.locator('.budget-cap').innerText(),/1,000 ₽/);
   await page.evaluate(()=>{go('Home');go('Budget')});
   assert.equal(await page.locator('#food').inputValue(),'875');
   await page.reload({waitUntil:'domcontentloaded'});
   await page.evaluate(()=>go('Budget'));
   assert.equal(await page.locator('#lodging').inputValue(),'4000');
   assert.match(await page.locator('#cost').innerText(),/42,000 ₽/);
   await fit();
   await page.evaluate(()=>go('Trip Planner'));
   const routeCountry=await page.evaluate(()=>DATA.find(c=>new Set(c.places.map(p=>p.city)).size >= 3).id);
   await page.locator('#country').selectOption(routeCountry);
   await page.locator('#routeMode').selectOption('multi');
   assert.equal(await page.locator('#plan .route-day').count(),7);
   assert.ok(await page.locator('#plan .route-day h3').filter({hasText:'Transfer day'}).count() >= 1);
   await page.locator('#routeMode').selectOption('single');
   assert.equal(await page.locator('#plan .route-day h3').filter({hasText:'Transfer day'}).count(),0);
   await fit();
   await page.evaluate(()=>go('Compare'));
   assert.equal(await page.locator('.compare-country').count(),3);
   await fit();
   await page.evaluate(()=>go('World Map'));
   const canvas=page.locator('#map');
   await canvas.focus();
   await canvas.press('ArrowRight');
   await page.getByRole('button',{name:'Flat map',exact:true}).click();
   await page.locator('#mapQuery').fill('Japan');
   await page.getByRole('button',{name:'Focus map on Japan',exact:true}).click();
   assert.match(await page.locator('#mapFocusInfo').innerText(),/Japan/);
   await fit();
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': catalog, budget, planner, comparison, map and viewport OK');
   if(process.env.ATLAS_SCREENSHOTS){await page.evaluate(()=>go('Home'));await page.screenshot({path:'/tmp/atlas-home-'+width+'.png'});}
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
