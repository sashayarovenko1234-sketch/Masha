const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
async function visible(locator,focused=true){
 const s=await locator.evaluate(node=>{
  const r=node.getBoundingClientRect(),h=document.querySelector('body > header').getBoundingClientRect(),f=document.querySelector('#mobileNav').getBoundingClientRect();
  const top=h.right>r.left&&h.left<r.right?Math.max(h.bottom,0):0,bottom=f.height?f.top:innerHeight;
  return {r:r.top,rb:r.bottom,top,bottom,focus:document.activeElement===node};
 });
 assert.ok((!focused||s.focus)&&s.r>=s.top-1&&s.rb<=s.bottom+1,JSON.stringify(s));
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[320,640],[390,844],[844,390],[900,710],[1100,710],[1366,768],[1920,1080]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
   const button=(name)=>page.getByRole('button',{name,exact:true});
   const brief=page.locator('#homeTripBrief'),form=brief.locator('form'),summary=brief.locator('summary'),field=id=>form.locator('[name="'+id+'"]');
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url,{waitUntil:'domcontentloaded'});
   await page.locator('[data-home-chapter="coast"]').press('Enter');
   const launch=button('Find trips by season and budget');
   await launch.press('Enter');
   await visible(summary);await visible(field('month'),false);
   assert.equal(await brief.locator('#homeTripInterest').textContent(),'Beaches');
   assert.match(await form.locator('.fine').textContent(),/inside the destination.*Airfare/);
   if(process.env.ATLAS_SCREENSHOTS&&[320,1100].includes(width))await page.screenshot({path:'/tmp/atlas5105-brief-'+width+'.png'});
   await field('month').selectOption('9');
   await field('days').fill('12');
   await field('people').fill('0');
   await field('limit').fill('98500');
   await field('tier').selectOption('economy');
   const go=brief.getByRole('button',{name:'Find destinations',exact:true});
   await go.press('Enter');
   await visible(field('people'));
   assert.equal(await field('people').getAttribute('aria-invalid'),'true');
   assert.match(await form.locator('#homeTripStatus').textContent(),/travellers.*1 to 20/);
   assert.doesNotMatch(page.url(),/#\/discover$/);
   await button('Back to travel themes').click();
   await visible(launch);
   assert.equal(await brief.getAttribute('open'),null);
   await launch.click();await visible(summary);
   assert.equal(await field('people').inputValue(),'0');
   assert.equal(await field('days').inputValue(),'12');
   await field('people').fill('3');
   assert.equal(await field('people').getAttribute('aria-invalid'),null);
   await go.press('Enter');await page.waitForURL(/#\/discover$/);
   for(const [id,expected] of [['month','9'],['days','12'],['people','3'],['limit','98500'],['tier','economy']])assert.equal(await page.locator('#'+id).inputValue(),expected);
   assert.ok(await page.locator('#app input[name="interest"][value="beaches"]').isChecked());
   await page.goBack();await visible(go);
   assert.equal(await brief.locator('#homeTripInterest').textContent(),'Beaches');
   assert.equal(await field('limit').inputValue(),'98500');
   assert.equal(await field('people').inputValue(),'3');
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.close();
   console.log(width+'×'+height+': brief and first field visible, draft and Discover return preserved');
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
