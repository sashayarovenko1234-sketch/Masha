const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=process.env.ATLAS_URL||pathToFileURL(path.resolve(__dirname,'../public/offline.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1920,1080],[1366,768],[390,844],[375,667]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   const access=page.locator('.atlas-place-access'),companions=page.locator('.atlas-place-companions');
   await page.goto(url+'#/place/21-0',{waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:'01 Getting there'}).press('Enter');
   assert.equal(await page.evaluate(()=>document.activeElement.id),'fieldAccessTitle');
   assert.match(await access.innerText(),/Avenida Brasília/);
   assert.equal(await access.getByRole('link',{name:/tower access/}).getAttribute('href'),'https://www.visitlisboa.com/en/places/torre-de-belem/');
   await access.getByRole('button',{name:/See the atlas map/}).press('Enter');
   assert.equal(await page.evaluate(()=>document.activeElement.id),'fieldMapTitle');
   assert.match(await page.locator('.atlas-field-map').innerText(),/not an entrance/);
   assert.match(await companions.innerText(),/not walking directions/);
   assert.match(await companions.locator('article').first().innerText(),/Also in Belém/);
   const paired=companions.getByRole('button',{name:'Explore Jerónimos Monastery'});
   await paired.scrollIntoViewIfNeeded();
   assert.equal(await companions.locator('article').first().locator('.atlas-photo').getAttribute('data-photo-id'),'21-4');
   await companions.locator('article').first().locator('.atlas-photo').evaluate(e=>e.decode());
   await paired.press('Enter');
   await page.waitForURL(url+'#/place/21-4');
   assert.equal(await page.locator('#app h1').innerText(),'Jerónimos Monastery');
   await page.locator('#placePlanAction').press('Enter');
   assert.equal(await page.locator('#hub').inputValue(),'Lisbon');
   assert.equal(await page.locator('#planAnchor').inputValue(),'21-4');
   await page.goBack();
   assert.equal(await page.evaluate(()=>document.activeElement.id),'placePlanAction');
   await page.goBack();
   assert.equal(await page.evaluate(()=>document.activeElement.dataset.placeFocus),'related-21-4');
   if(process.env.ATLAS_SCREENSHOTS){
    await access.evaluate(e=>e.scrollIntoView({block:'start'}));
    await page.screenshot({path:'/tmp/atlas-dossier-'+width+'.png'});
   }
   await page.goto(url+'#/place/1-3',{waitUntil:'domcontentloaded'});
   assert.match(await access.innerText(),/forecourt reference/);
   assert.equal(await access.getByRole('link',{name:/ticket information/}).getAttribute('href'),'https://primocean.ru/en/tickets/');
   assert.match(await companions.locator('article').first().innerText(),/Also on Russky Island[\s\S]*Cape Tobizina/);
   await page.goto(url+'#/place/21-1',{waitUntil:'domcontentloaded'});
   assert.match(await access.innerText(),/Approximate area only/);
   assert.match(await access.innerText(),/steep and cobbled/);
   await page.goto(url+'#/place/1-2',{waitUntil:'domcontentloaded'});
   assert.match(await access.innerText(),/does not yet have verified arrival directions/);
   assert.equal(await access.getByRole('link').count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.goto(url+'#/place/20-1',{waitUntil:'domcontentloaded'});
   assert.match(await access.innerText(),/Lesseps/);
   assert.equal(await access.getByRole('link',{name:/entrances and transport/}).getAttribute('href'),'https://parkguell.barcelona/en/planning-your-visit/how-to-get-there');
   await page.getByRole('button',{name:'Switch to dark theme'}).click();
   assert.deepEqual(await access.locator('.atlas-place-jump').evaluate(e=>{
    const css=getComputedStyle(e);return [css.color,css.backgroundColor];
   }),['rgb(25, 59, 49)','rgb(255, 244, 223)']);
   await page.evaluate(()=>localStorage.setItem('atlas.photos','off'));
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await companions.locator('.atlas-photo').count(),0);
   assert.equal(await companions.getByText('Atlas illustration',{exact:true}).count(),3);
   await page.goto(url+'#/place/0-6',{waitUntil:'domcontentloaded'});
   assert.match(await access.innerText(),/Saga-Arashiyama Station/);
   assert.deepEqual(errors,[]);
   await page.close();
   console.log(width+'×'+height+': sourced approach, location precision, guide pairing, planner and Back focus passed');
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
