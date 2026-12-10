const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
 for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,568],[844,390]]){
  const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'});
  const faults=[];page.on('pageerror',err=>faults.push(String(err)));
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const deck=page.locator('#atlasGallery'),modal=page.locator('#photoViewer');
  const activate=id=>deck.locator('.gallery-thumb[data-photo-id="'+id+'"]').press('Enter');
  const expand=deck.getByRole('button',{name:'View full photograph',exact:true});
  const save=modal.locator('#viewerSaveStop'),plan=modal.locator('#viewerPlanStops');
  await activate('0-5');
  await expand.press('Enter');
  assert.equal(await save.getAttribute('aria-pressed'),'false');
  assert.equal(await plan.isVisible(),false);
  await save.press('Enter');
  assert.equal(await save.getAttribute('aria-pressed'),'true');
  assert.match(await modal.locator('#viewerStopStatus').textContent(),/added to the Japan shortlist/);
  assert.equal(await plan.textContent(),'Plan (1)');
  assert.ok(await save.evaluate(el=>el===document.activeElement));
  await modal.locator('img').evaluate(img=>img.decode());
  assert.ok(await modal.evaluate(el=>[...el.querySelectorAll('button:not([hidden])')].every(b=>{
   const r=b.getBoundingClientRect();return r.height>=44&&r.left>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5;
  })&&el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
  if(process.env.ATLAS_SCREENSHOTS)await modal.screenshot({path:'/tmp/atlas567-'+width+'.png'});
  await page.keyboard.press('Escape');
  assert.ok(await expand.evaluate(el=>el===document.activeElement));
  const tray=deck.getByRole('region',{name:'Plan from the photo atlas'});
  assert.equal(await tray.locator('[data-shortlist-id="0-5"]').getAttribute('aria-pressed'),'true');
  await activate('0-8');
  await expand.press('Enter');
  await save.press('Enter');
  assert.equal(await plan.textContent(),'Plan (2)');
  await plan.press('Enter');
  await page.waitForURL(/#\/planner\/0$/);
  assert.deepEqual(await page.locator('[data-shortlist-row]').evaluateAll(els=>els.map(e=>e.dataset.shortlistRow)),['0-5','0-8']);
  await page.goBack();
  assert.ok(await expand.evaluate(el=>el===document.activeElement));
  await deck.getByRole('button',{name:'Photo grid',exact:true}).press('Enter');
  const other=deck.locator('.gallery-grid-card[data-photo-id="19-0"]');
  await other.press('Enter');
  assert.equal(await plan.isVisible(),false,'Japan stops do not appear in another country');
  await save.press('Enter');
  assert.equal(await plan.textContent(),'Plan (1)');
  await save.press('Enter');
  assert.equal(await plan.isVisible(),false);
  await page.keyboard.press('Escape');
  assert.ok(await other.evaluate(el=>el===document.activeElement));
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('atlas.tripShortlist'))),['0-5','0-8']);
  await page.reload({waitUntil:'domcontentloaded'});
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('atlas.tripShortlist'))),['0-5','0-8']);
  assert.deepEqual(faults,[]);
  await page.close();
  console.log(width+'×'+height+': photo-to-shortlist, country scoping, persistence and return focus');
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
