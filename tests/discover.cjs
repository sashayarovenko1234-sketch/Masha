const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const url = process.env.ATLAS_URL || require('./offline-fixture.cjs').offlineURL();

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844],[375,667]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('https://**',route=>route.request().url().startsWith(url)?route.continue():route.abort());
   await page.goto(url,{waitUntil:'domcontentloaded'});
   await page.evaluate(()=>go('Discover'));
   await page.locator('#month').selectOption('4');
   await page.getByRole('button',{name:'Find destinations',exact:false}).click();
   const matches=page.locator('#matches');
   const expected=await page.evaluate(()=>{
    const tier='comfort';
    const countries=DATA.map(c=>({...c,budgetTiers:{[tier]:tierRates(c,tier)},seasons:MONTHS.map((_,i)=>({suitability:c.months.includes(i+1)?9:5})),categories:[...new Set(c.places.map(p=>p.category))]}));
    return recommendDestinations(countries,{month:4,days:7,people:2,budget:120000,tier,interests:[]}).matches.map(({id,score,cost})=>({id,score,total:rub(cost.total),place:atlasPhoto(cBy(id)).place}));
   });
   assert.ok(expected.length>3);
   const full=matches.locator('.discover-match');
   assert.deepEqual(await full.evaluateAll(cards=>cards.map(card=>({id:card.dataset.countryId,score:Number(card.querySelector('.discover-kicker strong').textContent.split('%')[0]),total:card.querySelector('.discover-cost strong').textContent,place:card.querySelector('img').dataset.photoId}))),expected);
   const lead=matches.locator('.discover-lead');
   const bounds=await lead.evaluate(el=>{
    const a=el.querySelector('.discover-cover').getBoundingClientRect();
    const b=el.querySelector('.discover-copy').getBoundingClientRect();
    return {image:a.width,after:b.left>=a.right-.5,below:b.top>=a.bottom-.5};
   });
   assert.ok(bounds.image>260&&(width<=610?bounds.below:bounds.after));
   const media=lead.getByRole('button',{name:'View photograph:',exact:false});
   await media.scrollIntoViewIfNeeded();
   assert.ok(await media.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   const last=full.last().locator('img');
   if(url.startsWith('http')&&!url.includes('offline.html')){
    assert.equal(await last.getAttribute('src'),null);
    assert.ok((await last.getAttribute('data-deferred-src')).includes('/media/thumbs/'));
   }
   if(process.env.ATLAS_SCREENSHOTS) await lead.screenshot({path:'/tmp/a345/discover-'+width+'.png'});
   await media.press('Enter');
   const viewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await viewer.locator('.viewer-photo').getAttribute('data-photo-id'),expected[0].place);
   await page.keyboard.press('Escape');
   assert.equal(await media.evaluate(el=>document.activeElement===el),true);
   const guide=lead.getByRole('button',{name:'View country',exact:true});
   const name=await lead.locator('h3').innerText();
   // An unapplied edit is kept separate from the last submitted shortlist.
   await page.locator('#month').selectOption('9');
   await page.locator('#people').fill('4');
   await page.locator('#limit').fill('88000');
   await page.locator('input[name="interest"][value="nature"]').check();
   await guide.press('Enter');
   assert.equal(await page.locator('#app h1').innerText(),name);
   await page.goBack();
   const checkRestored=async()=>{
    assert.equal(await page.locator('#month').inputValue(),'9');
    assert.equal(await page.locator('#people').inputValue(),'4');
    assert.equal(await page.locator('#limit').inputValue(),'88000');
    assert.equal(await page.locator('input[name="interest"][value="nature"]').isChecked(),true);
    assert.deepEqual(await full.evaluateAll(cards=>cards.map(card=>card.dataset.countryId)),expected.map(x=>x.id));
    assert.match(await matches.locator('.discover-results-head .eyebrow').innerText(),/April.*2 travellers/i);
    assert.match(await page.locator('#discoverDraftBrief').innerText(),/Changes not applied/);
    assert.ok(await page.locator('#discoverDraftResults').isVisible());
   };
   await checkRestored();
   assert.equal(await guide.evaluate(el=>document.activeElement===el),true);
   await page.reload({waitUntil:'domcontentloaded'});
   await checkRestored();
   await page.getByRole('button',{name:'Find destinations',exact:false}).click();
   assert.match(await matches.locator('.discover-results-head .eyebrow').innerText(),/September.*4 travellers/i);
   await page.locator('#limit').fill('240000');
   await page.getByRole('button',{name:'Find destinations',exact:false}).click();
   assert.ok(await full.count()>0);
   assert.equal(await page.locator('#discoverDraftBrief').innerText(),'');
   assert.equal(await page.locator('#discoverDraftResults').isVisible(),false);
   const sorting=page.locator('#discoverSort');
   await sorting.selectOption('season');
   const seasonStatuses=await full.evaluateAll(cards=>cards.map(card=>card.querySelector('.discover-reasons li').classList.contains('is-positive')));
   assert.deepEqual(seasonStatuses,[...seasonStatuses].sort((a,b)=>Number(b)-Number(a)));
   await sorting.selectOption('cost');
   const totals=await full.evaluateAll(cards=>cards.map(card=>+card.querySelector('[data-discover-total]').dataset.discoverTotal));
   assert.deepEqual(totals,[...totals].sort((a,b)=>a-b));
   assert.match(await lead.locator('.discover-kicker').innerText(),/Lowest estimate/i);
   assert.ok(await sorting.evaluate(el=>document.activeElement===el));
   const chosen=full.first(),id=await chosen.getAttribute('data-country-id');
   const plan=chosen.getByRole('button',{name:'Plan last search'});
   const briefTotal=await chosen.locator('.discover-cost strong').innerText();
   assert.match(await chosen.locator('.discover-reasons').innerText(),/September/);
   assert.match(await chosen.locator('.discover-reasons').innerText(),/group limit/);
   // For valid unapplied edits, the explicitly labelled previous search can still be planned.
   await page.locator('#days').fill('5');
   assert.match(await page.locator('#discoverDraftResults').innerText(),/uses those settings, not your edits/);
   await plan.press('Enter');
   await page.waitForURL(new RegExp('#/planner/'+id+'$'));
   assert.equal(await page.locator('#days').inputValue(),'7');
   assert.equal(await page.locator('#people').inputValue(),'4');
   assert.equal(await page.locator('#planMonth').inputValue(),'9');
   assert.equal(await page.locator('#limit').inputValue(),'240000');
   assert.equal(await page.locator('#studioQuote .studio-quote-price strong').innerText(),briefTotal);
   await page.goBack();
   assert.equal(await page.locator('#days').inputValue(),'5');
   assert.ok(await plan.evaluate(el=>document.activeElement===el));
   assert.equal(await sorting.inputValue(),'cost');
   assert.ok(await page.locator('#discoverDraftResults').isVisible());
   await page.reload();
   assert.equal(await sorting.inputValue(),'cost');
   assert.equal(await page.locator('#days').inputValue(),'5');
   await page.locator('#limit').fill('0');
   await page.getByRole('button',{name:'Find destinations',exact:false}).click();
   assert.equal(await full.count(),0);
   assert.match(await matches.innerText(),/No matches under this limit/);
   assert.match(await matches.innerText(),/lowest estimate is .+ above your group cap/s);
   await matches.getByRole('button',{name:'Edit trip brief'}).press('Enter');
   assert.ok(await page.locator('#limit').evaluate(el=>el===document.activeElement));
   assert.deepEqual(errors,[]);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   console.log(width+'×'+height+': recommendation order, budget, photography, guide and empty state OK');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
