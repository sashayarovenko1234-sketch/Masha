const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const getRect=el=>{const r=el.getBoundingClientRect(),h=document.querySelector('body > header').getBoundingClientRect(),f=document.querySelector('#mobileNav').getBoundingClientRect();return {focused:el===document.activeElement,top:r.top,bottom:r.bottom,usableTop:h.right>r.left&&h.left<r.right?Math.max(h.bottom,0):0,usableBottom:f.height?Math.min(innerHeight,f.top):innerHeight}};
async function focused(locator,hint){
 const r=await locator.evaluate(getRect);
 assert.ok(r.focused&&r.top>=r.usableTop&&r.bottom<=r.usableBottom,hint+': '+JSON.stringify(r));
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[900,710],[1100,768],[320,640],[390,844],[844,390],[1366,768],[1920,1080]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}), errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/place/21-0');
   const nav=page.getByRole('navigation',{name:'Field guide contents'});
   if(width===1100)await page.locator('#themeSwitch').click();
   async function jump(id){
    const from=nav.locator('[aria-controls="'+id+'"]');
    if(width===390)await from.click();else await from.press('Enter');
    await focused(page.locator('#'+id),width+' '+id);
   }
   const back=async(section)=>{
    await page.locator(section).getByRole('button',{name:'Back to guide contents'}).press('Enter');
    await focused(page.locator('#fieldContentsTitle'),width+' contents');
   };
   assert.match(await nav.innerText(),/Verified site reference/);
   assert.equal(await nav.locator('[aria-controls="fieldStoryTitle"]').count(),0);
   for(const [id,section] of [['fieldAccessTitle','.atlas-place-access'],['fieldMapTitle','.atlas-field-map'],['fieldNearbyTitle','.atlas-place-companions'],['fieldPackTitle','.atlas-field-pack'],['fieldBudgetTitle','.atlas-field-budget']]){
    await jump(id);
    await back(section);
   }
   await jump('fieldAccessTitle');
   const access=page.locator('.atlas-place-access');
   assert.match(await access.innerText(),/Avenida Brasília/);
   await access.getByRole('button',{name:/See the atlas map/}).press('Enter');
   await focused(page.locator('#fieldMapTitle'),width+' access to map');
   const map=page.locator('.atlas-field-map');
   assert.match(await map.innerText(),/Verified site reference/);
   assert.match(await map.innerText(),/not an entrance/);
   await back('.atlas-field-map');
   if(process.env.ATLAS_SCREENSHOTS&&[320,900,1366].includes(width))await page.screenshot({path:'/tmp/place-contents-'+width+'.png'});
   await jump('fieldNearbyTitle');
   const paired=page.getByRole('button',{name:'Explore Jerónimos Monastery'});
   await paired.press('Enter');
   await page.waitForURL(/#\/place\/21-4$/);
   await page.goBack();
   await focused(paired,width+' place Back');
   await page.goto(url+'#/place/0-8');
   await jump('fieldStoryTitle');
   assert.equal(await page.locator('[data-story-asset]').count(),3);
   await back('.atlas-place-story');
   await jump('fieldStoryTitle');
   const plan=page.getByRole('button',{name:'Plan for November'});
   await plan.press('Enter');
   await page.waitForURL(/#\/planner\/0$/);
   assert.equal(await page.locator('#planMonth').inputValue(),'11');
   assert.equal(await page.locator('#planAnchor').inputValue(),'0-8');
   await page.goBack();
   await focused(plan,width+' story Back');
   if(width===1100){
    await page.evaluate(()=>localStorage.setItem('atlas.photos','off'));
    await page.reload();
    assert.equal(await nav.locator('[aria-controls="fieldStoryTitle"]').count(),0);
   }
   await page.goto(url+'#/place/21-1');
   assert.match(await nav.innerText(),/Approximate area only/);
   await jump('fieldMapTitle');
   assert.match(await map.innerText(),/not a precise site location/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   console.log(width+': access, reference precision, photos, route and visible return passed');
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
