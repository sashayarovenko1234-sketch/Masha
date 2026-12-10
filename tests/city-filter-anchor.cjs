const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.ATLAS_URL||require('./offline-fixture.cjs').offlineURL();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844],[320,568]]){
   const page=await browser.newPage({viewport:{width,height},offline:!process.env.ATLAS_URL,reducedMotion:'reduce'}),errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   await page.goto(url+'#/country/1');
   await page.getByRole('button',{name:/^Vladivostok 7 places/}).press('Enter');
   const city=page.locator('#countryHubFilter'),category=page.locator('#countryCategoryFilter'),summary=page.locator('.atlas-city-filter-summary [role=status]');
   const filterTitle=page.locator('#countryFilterTitle'),resultsTitle=page.locator('#countryResultsTitle');
   const positions=el=>el.evaluate(e=>{
    const r=e.getBoundingClientRect(),nav=document.querySelector('#mobileNav');
    return {top:Math.round(r.top),bottom:Math.round(r.bottom),head:innerWidth<=1000?Math.round(document.querySelector('body > header').getBoundingClientRect().bottom):0,foot:nav.getClientRects().length?Math.round(nav.getBoundingClientRect().top):innerHeight,focused:document.activeElement===e};
   });
   const visible=async el=>{
    const p=await positions(el);
    assert.ok(p.focused&&p.top>=p.head&&p.bottom<=p.foot,JSON.stringify(p));
    return p;
   };
   const adjust=async(el,value)=>{
    await el.evaluate(e=>{e.focus();e.scrollIntoView({block:'start',behavior:'instant'});window.scrollBy(0,-135);});
    const old=await visible(el);
    await el.selectOption(value);
    const fresh=await visible(el);
    const atEdge=await page.evaluate(()=>window.scrollY<2||Math.abs(document.documentElement.scrollHeight-innerHeight-window.scrollY)<2);
    assert.ok(atEdge||Math.abs(fresh.top-old.top)<=4,JSON.stringify({old,fresh,width,value}));
   };
   assert.match(await summary.textContent(),/7 matching places · Vladivostok/);
   await adjust(city,'all');
   assert.match(await summary.textContent(),/10 matching places · All cities/);
   await adjust(city,'Vladivostok');
   await adjust(category,'nature');
   assert.match(await summary.textContent(),/1 matching place · Vladivostok/);
   const jump=page.getByRole('button',{name:'Jump to results'});
   await jump.press('Enter');
   await visible(resultsTitle);
   const guide=page.getByRole('button',{name:'Explore Cape Tobizina'});
   await guide.press('Enter');
   await page.waitForURL(/#\/place\/1-0$/);
   await page.goBack();
   assert.ok(await guide.evaluate(el=>document.activeElement===el));
   assert.equal(await category.inputValue(),'nature');
   await page.getByRole('button',{name:'Back to filters'}).press('Enter');
   await visible(filterTitle);
   await adjust(category,'food');
   const ids=()=>page.locator('#countryPlacesResults [data-browse-place]').evaluateAll(items=>items.map(x=>x.dataset.browsePlace));
   const list=await ids();assert.deepEqual(list,['1-6']);
   await page.locator('#countryViewMap').press('Enter');
   assert.equal(await page.locator('#countryViewMap').getAttribute('aria-pressed'),'true');
   assert.deepEqual(await ids(),list);
   await page.getByRole('button',{name:'Jump to map'}).press('Enter');
   const canvas=await positions(page.locator('#map'));
   assert.ok(canvas.focused&&canvas.top>=canvas.head);
   await page.locator('#countryViewList').press('Enter');
   await adjust(city,'Moscow');
   assert.equal((await ids()).length,0);
   await page.getByRole('button',{name:'Clear category filter'}).press('Enter');
   await visible(category);
   assert.equal(await category.inputValue(),'all');
   assert.deepEqual(await ids(),['1-7']);
   await adjust(city,'Vladivostok');
   assert.equal((await ids()).length,7);
   assert.ok(await page.locator('.atlas-city-photo-desk h3').isVisible());
   if(process.env.ATLAS_SCREENSHOTS){
    await page.locator('.atlas-city-controls').evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await page.screenshot({path:'/tmp/atlas575-'+width+'.png'});
   }
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   console.log(width+'px: filter anchor, results/map jumps, empty recovery and Back passed');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
