const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
const metrics=el=>{
 const r=el.getBoundingClientRect(),bars=[...document.querySelectorAll('body > header,#mobileNav')].map(e=>e.getBoundingClientRect()).filter(b=>b.height&&b.right>r.left&&b.left<r.right);
 return {y:r.top,shown:r.top>=-1&&r.bottom<=innerHeight+1&&bars.every(b=>r.bottom<=b.top+1||r.top>=b.bottom-1),focused:document.activeElement===el};
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[320,640],[390,844],[844,390],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:width===390?'no-preference':'reduce'}),errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const illustration=page.getByRole('button',{name:'Use illustrations',exact:true}),photo=page.getByRole('button',{name:'Enable photographs',exact:true});
  const archive=page.locator('#homeEditionArchive'),coverage=page.locator('#homePhotoCoverage'),brief=page.locator('#homeTripBrief'),credits=page.locator('.home-photo-credits');
  await page.evaluate(dark=>{
   document.documentElement.style.scrollBehavior='auto';
   if(dark)document.documentElement.dataset.theme='dark';
   for(const selector of ['#homeEditionArchive','#homePhotoCoverage','#homeTripBrief','.home-photo-credits'])document.querySelector(selector).open=true;
   document.querySelector('#homeTripForm [name=days]').value='12';
   document.querySelector('#homeQuery').value='Japan';
  },width===1366);
  const gallery=page.locator('#atlasGallery');
  await gallery.locator('[data-gallery-theme="nature"]').press('Enter');
  await gallery.getByRole('button',{name:'Next photograph'}).press('Enter');
  await gallery.getByRole('button',{name:'Photo grid',exact:true}).press('Enter');
  const scene=await gallery.locator('.gallery-copy p').innerText();
  await illustration.evaluate(e=>{scrollBy({top:e.getBoundingClientRect().top-(innerWidth===320?135:225),behavior:'instant'});e.focus({preventScroll:true});});
  const first=await illustration.evaluate(metrics);
  await page.evaluate(()=>document.documentElement.style.removeProperty('scroll-behavior'));
  assert.ok(first.shown,width+'px before switching: '+JSON.stringify(first));
  if(width===390)await illustration.click();else await page.keyboard.press('Enter');
  const second=await photo.evaluate(metrics);
  assert.ok(second.shown&&second.focused,width+'px after switching: '+JSON.stringify(second));
  const control=page.locator('.home-media-control');
  const panel=await control.evaluate(metrics);
  assert.ok(panel.shown,width+'px: mode and action should stay visible together');
  if(first.y>=200)assert.ok(Math.abs(second.y-first.y)<=2,width+'px: control position moved');
  assert.equal(await page.locator('.gallery-photo').count(),0);
  assert.equal(await page.locator('#heroGlobe').count(),1);
  assert.match(await page.locator('.home-media-copy strong').innerText(),/Atlas illustrations/);
  assert.equal(await gallery.locator('[data-gallery-theme="nature"]').getAttribute('aria-pressed'),'true');
  assert.equal(await gallery.locator('.gallery-copy p').innerText(),scene);
  assert.equal(await gallery.locator('.gallery-strip').count(),1);
  if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas-home-mode-illustrations-'+width+'.png'});
  await page.keyboard.press('Enter');
  const third=await illustration.evaluate(metrics);
  assert.ok(third.shown&&third.focused&&Math.abs(third.y-second.y)<=2,width+'px: restore photos keeps control anchored');
  assert.ok((await control.evaluate(metrics)).shown);
  assert.equal(await page.locator('.home-photo-deck img').count(),3);
  assert.equal(await page.locator('.gallery-meta .photo-credit a').count(),2);
  assert.equal(await gallery.getByRole('button',{name:'Photo grid',exact:true}).getAttribute('aria-pressed'),'true');
  for(const panel of [archive,coverage,brief,credits])assert.ok(await panel.evaluate(e=>e.open));
  assert.equal(await page.locator('#homeTripForm [name=days]').inputValue(),'12');
  assert.equal(await page.locator('#homeQuery').inputValue(),'Japan');
  if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas-home-mode-photos-'+width+'.png'});
  if(width===320){
   await illustration.press('Enter');
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await photo.count(),1,'illustration preference survives reload');
   await photo.press('Enter');
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await illustration.count(),1,'photograph preference survives reload');
   await page.evaluate(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='atlas.photos')throw Error('refused test write');return set.call(this,key,value);};});
   await illustration.press('Enter');
   assert.match(await page.locator('#homeMediaWarning').innerText(),/for this visit only/);
   assert.ok((await photo.evaluate(metrics)).focused);
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await illustration.count(),1,'blocked write preserves previous preference');
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log(width+'×'+height+': both modes preserve visible keyboard focus and the photograph attribution');
  await page.close();
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
