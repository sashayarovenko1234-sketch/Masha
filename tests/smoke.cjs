const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const expectedPhotoCount=395;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 try{
  for(const [width,height] of [[1366,768],[1920,1080],[390,844]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   if(!process.env.LIVE_PHOTOS)await page.route('https://**',route=>route.request().url().startsWith(process.env.ATLAS_URL||'file:')?route.continue():route.abort());
   const url=process.env.ATLAS_URL || require('./offline-fixture.cjs').offlineURL();
   await page.goto(url,{waitUntil:'domcontentloaded'});
   assert.equal((await page.locator('h1').innerText()).replace(/\s+/g,' '),'The world is closer than you think.');
   assert.equal(await page.evaluate(()=>DATA.length),40);
   assert.deepEqual(await page.evaluate(()=>[...new Set(ATLAS_PHOTOS.map(p=>p.country))].sort()),
    await page.evaluate(()=>DATA.map(c=>c.id).sort()),'every country has a real cover photograph');
   assert.equal(await page.evaluate(()=>places.length),400);
   const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page overflows horizontally');
   await fit();
   if(url.startsWith('http')&&!url.includes('offline.html')){
    const rail=page.locator('.gallery-strip');
    const last=rail.locator('.gallery-thumb').last();
    const lastPreview=last.locator('img');
    assert.equal(await lastPreview.getAttribute('src'),null,'far-off gallery card must not download on landing');
    assert.ok((await lastPreview.getAttribute('data-deferred-src')).includes('/media/thumbs/'));
    await last.scrollIntoViewIfNeeded();
    assert.ok(await last.locator('img[src]').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
    // A rendered postcard must still appear immediately when revisiting its rail position.
    await last.press('Enter');
    assert.equal(await last.getAttribute('aria-pressed'),'true');
    assert.ok(await last.locator('img[src]').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
    await page.reload({waitUntil:'domcontentloaded'});
   }
   const svgControl=async (button,min=0)=>{
    assert.ok(await button.isVisible());
    const icon=button.locator('svg.atlas-action-icon[aria-hidden="true"]');
    assert.equal(await icon.count(),1);
    const dimensions=await icon.boundingBox();
    assert.ok(dimensions.width>=12&&dimensions.height>=12,'action icon must render');
    const box=await button.boundingBox();
    assert.ok(box.width>=min&&box.height>=min,'photo controls must be at least 44 CSS px');
   };
   const galleryControls=page.locator('#atlasGallery');
   const expand=galleryControls.getByRole('button',{name:'View full photograph',exact:true});
   const explore=galleryControls.getByRole('button',{name:'Explore this place',exact:true});
   await svgControl(expand,44);
   await svgControl(explore,44);
   await svgControl(galleryControls.getByRole('button',{name:'Next photograph',exact:true}),44);
   await expand.focus();
   await page.keyboard.press('Shift+Tab');
   await page.keyboard.press('Tab');
   assert.equal(await expand.evaluate(el=>document.activeElement===el&&getComputedStyle(el).outlineStyle==='solid'),true);
   await expand.press('Enter');
   const photoDialog=page.getByRole('dialog',{name:'Photograph viewer'});
   await svgControl(photoDialog.getByRole('button',{name:'Close photograph',exact:true}),44);
   await svgControl(photoDialog.getByRole('button',{name:'Previous photograph',exact:true}),44);
   const framing=await photoDialog.evaluate(dialog=>{
    const img=dialog.querySelector('.viewer-photo'),stage=dialog.querySelector('.viewer-image');
    const actions=dialog.querySelector('.viewer-actions'),caption=dialog.querySelector('.viewer-caption');
    const box=dialog.getBoundingClientRect(),r=stage.getBoundingClientRect();
    const nav=actions.getBoundingClientRect(),label=caption.getBoundingClientRect();
    return {fitting:getComputedStyle(img).objectFit,stageHeight:r.height,stageWidth:r.width,top:box.top,
     captionAfterPhoto:label.top>=r.bottom-.5,navAfterCaption:nav.top>=label.bottom-.5,
     visible:nav.bottom<=innerHeight+1&&dialog.scrollHeight<=dialog.clientHeight+1};
   });
   assert.equal(framing.fitting,'contain');
   assert.ok(framing.top>=0&&framing.captionAfterPhoto&&framing.navAfterCaption&&framing.visible,'whole frame, caption and controls must fit without scrolling');
   if(width>=1000){
    assert.ok(framing.stageWidth>1150);
    assert.ok(framing.stageHeight>Math.min(height*.6,620)+25,'desktop stage must be taller than the former frame');
   }

   await page.keyboard.press('Escape');
   assert.equal(await expand.evaluate(el=>document.activeElement===el),true);
   if(width===1366){
    const deck=page.locator('#atlasGallery');
    const next=deck.getByRole('button',{name:'Next photograph'});
    await next.focus();
    const count=await deck.locator('.gallery-thumb').count();
    assert.equal(count,expectedPhotoCount);
    for(let i=0;i<count;i++){
     const photo=deck.locator('.gallery-photo');
     await deck.locator('.gallery-photo[src]').waitFor({state:'attached'});
     assert.ok(await photo.evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
     const src=await photo.getAttribute('src');
     assert.match(src,/^(blob:|data:image\/webp;base64,|\.\.?\/(?:public\/)?media\/atlas-)/);
     await next.press('Enter');
     assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Next photograph');
    }
    await deck.getByRole('button',{name:'View full photograph'}).click();
    const modal=page.getByRole('dialog',{name:'Photograph viewer'});
    const caption=await modal.locator('h2').innerText();
    await modal.getByRole('button',{name:'Next photograph'}).click();
    assert.notEqual(await modal.locator('h2').innerText(),caption);
    await page.keyboard.press('Escape');
    assert.equal(await modal.count(),0);
    assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'View full photograph');
    await page.evaluate(()=>go('Home'));
   }
   const deck=page.locator('#atlasGallery');
   let priorVladSource;
   for(const [id,title,place] of [['1-0','Cape Tobizina, Vladivostok','Cape Tobizina'],['1-1','Tokarevsky Lighthouse, Vladivostok','Tokarevsky Lighthouse']]){
    const thumb=deck.getByRole('button',{name:'View '+title,exact:true});
    await thumb.scrollIntoViewIfNeeded();
    const thumbSrc=await thumb.locator('img[src]').getAttribute('src');
    assert.notEqual(thumbSrc,priorVladSource);
    priorVladSource=thumbSrc;
    if(url.startsWith('http')) assert.ok(thumbSrc.endsWith('/thumbs/atlas-'+id+'.webp'));
    await thumb.focus();
    await thumb.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement?.dataset.photoId),id);
    assert.equal(await thumb.getAttribute('aria-pressed'),'true');
    const full=deck.locator('.gallery-photo');
    assert.equal(await full.getAttribute('alt'),title);
    assert.ok(await full.evaluate(async img=>{await img.decode();return img.naturalWidth===1400}));
    if(url.startsWith('http')) assert.ok((await full.getAttribute('src')).endsWith('/media/atlas-'+id+'.webp'));
    await fit();
    if(process.env.ATLAS_SCREENSHOTS&&width===1366)await page.screenshot({path:'/tmp/atlas310-'+id+'.png'});
    await deck.getByRole('button',{name:'Explore this place'}).click();
    assert.ok(await page.evaluate(()=>guideMotion===null));

    assert.equal(new URL(page.url()).hash,'#/place/'+id);
    assert.equal(await page.locator('h1').innerText(),place);
    assert.equal(await page.locator('.place-art .atlas-photo').getAttribute('alt'),title);
    assert.match(await page.locator('.guide-photo-rail .photo-credit').innerText(),id==='1-0'?/Svetlov Artem.*CC0 1.0/:/Kate Mikheeva.*CC BY-SA 4.0/);
    await fit();
    await page.goBack();
   }
   await page.evaluate(()=>openCountry('1'));
   assert.equal(await page.locator('.profile-art .atlas-photo').getAttribute('alt'),'Cape Tobizina, Vladivostok');
   assert.equal(await page.locator('.country-spots .tile').count(),3);
   assert.equal(await page.locator('.country-other-places [aria-label="Explore Cape Tobizina"]').count(),0);
   const vladHub=page.getByRole('button',{name:/^Vladivostok [0-9]+ places/});
   assert.equal(await vladHub.count(),1);
   await fit();
   if(process.env.ATLAS_SCREENSHOTS){
    await page.locator('.country-spots').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
    await page.screenshot({path:'/tmp/atlas312-country-'+width+'.png'});
   }
   await vladHub.press('Enter');
   assert.equal(await page.locator('#countryHubFilter').inputValue(),'Vladivostok');
   assert.equal(await page.evaluate(()=>document.activeElement?.id),'countryPlacesTitle');
   assert.equal(await page.locator('#countryPlacesResults .tile').count(),7);
   await page.locator('#countryCategoryFilter').selectOption('nature');
   assert.equal(await page.evaluate(()=>document.activeElement?.id),'countryCategoryFilter');
   await page.locator('#countryPlacesResults [aria-label="Explore Cape Tobizina"]').click();
   await page.waitForURL(/#\/place\/1-0$/);
   await page.goBack();
   assert.equal(await page.locator('#countryHubFilter').inputValue(),'Vladivostok');
   assert.equal(await page.locator('#countryCategoryFilter').inputValue(),'nature');
   await page.getByRole('button',{name:'Overview',exact:true}).click();
   await page.getByRole('button',{name:/Browse all [0-9]+ places/}).click();
   assert.equal(await page.locator('#countryHubFilter').inputValue(),'all');
   assert.equal(await page.locator('#countryCategoryFilter').inputValue(),'all');
   const russiaCount=await page.evaluate(()=>DATA.find(c=>c.id==='1').places.length);
   assert.equal(await page.locator('#countryPlacesResults .tile').count(),russiaCount);
   await page.locator('.tabs').getByRole('button',{name:'Map',exact:true}).click();
   assert.equal(await page.locator('.country-map-hub[aria-pressed="true"]').getAttribute('data-hub'),'all');
   assert.equal(await page.locator('.country-map-hub').count(),5);
   const vladMap=page.locator('.country-map-hub[data-hub="Vladivostok"]');
   await vladMap.press('Enter');
   assert.equal(await vladMap.getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('#countryPlacesResults .tile').count(),7);
   assert.equal(await page.locator('.country-map-feature img').getAttribute('alt'),'Cape Tobizina, Vladivostok');
   assert.equal(await page.locator('#countryHubFilter').inputValue(),'Vladivostok');
   await fit();
   if(process.env.ATLAS_SCREENSHOTS){
    await page.locator('#countryPlacesTitle').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
    await page.screenshot({path:'/tmp/atlas313-map-'+width+'.png'});
   }
   await page.locator('.country-map-feature').getByRole('button',{name:'Open place guide'}).click();
   assert.equal(new URL(page.url()).hash,'#/place/1-0');
   await page.goBack();
   assert.equal(await vladMap.getAttribute('aria-pressed'),'true');
   await page.locator('.country-map-hub[data-hub="all"]').press('Enter');
   const countryCanvas=page.locator('.country-map-workspace #map');
   await countryCanvas.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   const coords=await countryCanvas.evaluate(el=>{
    const rect=el.getBoundingClientRect(),c=cBy('1'),entries=places.filter(p=>p.countryId==='1'),m=entries.find(p=>p.city==='Vladivostok');
    const f=countryMapViewport(c,entries,null),[x,y]=mapProject(m.lon,m.lat,f.lon,f.lat,f.zoom,rect.width,rect.height);
    return {x:x+rect.left,y:y+rect.top};
   });
   await page.mouse.click(coords.x,coords.y);
   assert.equal(await vladMap.getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('#countryPlacesResults .tile').count(),7);
   assert.equal(await page.locator('.country-map-workspace #map').count(),1);
   await page.locator('#countryCategoryFilter').selectOption('nature');
   assert.ok(await page.locator('#countryPlacesResults .tile').count()<7);
   assert.equal(await vladMap.getAttribute('aria-pressed'),'true');
   await fit();

   await page.getByRole('button',{name:'Overview',exact:true}).click();
   assert.equal(await page.locator('.country-hero .guide-illustration-note').isVisible(),false);
   await page.evaluate(()=>photoSettings());
   assert.equal(await page.locator('.country-hero .guide-illustration-note').isVisible(),true);
   assert.ok(await page.locator('.country-hero .atlas-map-sketch').isVisible());
   assert.equal(await page.locator('.country-spots').count(),0);
   assert.equal(await vladHub.count(),1);
   await page.evaluate(()=>photoSettings());
   await fit();

   await page.goBack();
   await page.locator('#homeQuery').fill('Japan');
   await page.locator('#homeQuery').press('Enter');
   const filterDrawer=page.locator('#catalogFilterToggle[aria-expanded="false"]');
   if(await filterDrawer.isVisible())await filterDrawer.press('Enter');
   await page.locator('#region').selectOption('Asia');
   await page.locator('#q').fill('Philippines');
   await page.locator('#results .catalog-guide-open').waitFor();
   await page.evaluate(()=>photoSettings());
   const philippinesSketch=page.locator('#results .atlas-map-sketch');
   assert.ok(await philippinesSketch.isVisible());
   assert.match(await philippinesSketch.textContent(),/14\.60° N.*120\.98° E/s);
   assert.equal(await page.locator('#results .catalog-photo-open').count(),0);
   await page.evaluate(()=>photoSettings());
   await page.locator('#region').selectOption('Asia');
   await page.locator('#q').fill('Japan');
   await page.locator('#catalogMedia').selectOption('photos');
   assert.equal(await page.locator('#results .tile').count(),1);
   await page.locator('#results .tile .atlas-photo').scrollIntoViewIfNeeded();
   assert.ok(await page.locator('#results .tile .atlas-photo[src]').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   const preview=await page.locator('#results .tile .atlas-photo').getAttribute('src');
   assert.match(preview,/^(blob:|data:image\/webp;base64,|\.\.?\/(?:public\/)?media\/thumbs\/atlas-)/);
   if(url.startsWith('http')&&!url.includes('offline.html')){
    const download=page.getByRole('link',{name:'Download offline edition'});
    assert.equal(await download.getAttribute('download'),await page.locator('body').getAttribute('data-atlas-offline-assembled')==='true'?null:'ATLAS-TRAVEL.html');
    assert.equal(await download.getAttribute('href'),'./offline.html');
   }
   const catalogCard=page.locator('#results .tile');
   const catalogPhoto=catalogCard.getByRole('button',{name:'View photograph: Mount Fuji from Lake Kawaguchi',exact:true});
   const catalogURL=page.url();
   for(const mode of ['listView','gridView']){
    await page.locator('#'+mode).click();
    await svgControl(catalogPhoto,44);
    await catalogPhoto.press('Enter');
    const catalogDialog=page.getByRole('dialog',{name:'Photograph viewer'});
    assert.equal(await catalogDialog.locator('h2').innerText(),'Mount Fuji from Lake Kawaguchi');
    assert.equal(await catalogDialog.getByRole('button',{name:'Next photograph'}).count(),0);
    assert.ok(await catalogDialog.locator('.viewer-photo').evaluate(async img=>{await img.decode();return img.naturalWidth>520}));
    await page.keyboard.press('Escape');
    assert.equal(await catalogPhoto.evaluate(el=>document.activeElement===el),true);
    assert.equal(page.url(),catalogURL);
   }
   await page.locator('#catalogType').selectOption('places');
   await page.locator('#q').fill('Lake Kawaguchi');
   const catalogPlace=page.locator('#results .tile').filter({has:page.getByRole('button',{name:'Explore Lake Kawaguchi',exact:true})});
   assert.ok(await catalogPlace.getByRole('button',{name:'View photograph: Mount Fuji from Lake Kawaguchi',exact:true}).isVisible());
   await page.locator('#q').fill('Japan');
   await page.locator('#catalogType').selectOption('auto');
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
   const guidePhoto=page.getByRole('button',{name:'View full photograph'});
   await guidePhoto.focus();
   await guidePhoto.press('Enter');
   const guideModal=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await guideModal.locator('h2').innerText(),'Mount Fuji from Lake Kawaguchi');
   assert.ok(await guideModal.locator('img').evaluate(async img=>{
    await img.decode();
    const a=img.getBoundingClientRect(), b=img.parentElement.getBoundingClientRect();
    return img.naturalWidth>0&&getComputedStyle(img).objectFit==='contain'&&Math.abs(a.height-b.height)<1&&Math.abs(a.width-b.width)<1;
   }),'complete photograph fits in the viewer');
   assert.equal(await guideModal.getByRole('button',{name:'Next photograph'}).count(),0);
   await page.keyboard.press('ArrowRight');
   assert.equal(await guideModal.locator('h2').innerText(),'Mount Fuji from Lake Kawaguchi');
   await fit();
   if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas39-photo-'+width+'.png'});
   await page.keyboard.press('Escape');
   assert.equal(await guideModal.count(),0);
   assert.ok(await guidePhoto.evaluate(el=>document.activeElement===el));
   await page.evaluate(()=>openPlace('0-8'));
   assert.ok(await page.locator('.place-art .atlas-photo').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   await guidePhoto.click();
   assert.match(await guideModal.locator('h2').innerText(),/Mount Fuji/);
   await guideModal.getByRole('button',{name:'Close photograph'}).click();
   assert.ok(await guidePhoto.evaluate(el=>document.activeElement===el));
   await fit();
   if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas-guide-'+width+'.png'});
   await page.goBack();
   await page.evaluate(()=>openPlace('0-0'));
   assert.equal(await page.locator('.place-art .atlas-photo').getAttribute('data-photo-id'),'0-0');
   await guidePhoto.press('Enter');
   assert.equal(await guideModal.locator('h2').innerText(),'Main Hall of Sensō-ji, Tokyo');
   assert.match(await guideModal.locator('.photo-credit').innerText(),/Christophe95.*CC BY-SA 4.0/);
   assert.ok(await guideModal.locator('.viewer-photo').evaluate(async img=>{await img.decode();return img.naturalWidth===1400}));
   await page.keyboard.press('Escape');
   assert.match(await page.locator('h1').innerText(),/Senso-ji/);
   assert.equal(new URL(page.url()).hash,'#/place/0-0');
   await page.reload({waitUntil:'domcontentloaded'});
   assert.match(await page.locator('h1').innerText(),/Senso-ji/);
   await page.goBack();
   assert.match(await page.locator('h1').innerText(),/Japan/);
   await page.getByRole('button',{name:'Plan this trip',exact:true}).click();
   await page.waitForURL(/#\/planner\/0$/);
   assert.equal(await page.locator('#country').inputValue(),'0');
   assert.match(await page.locator('h1').innerText(),/Plan a trip to Japan/);
   assert.equal(await page.locator('.plan-timeline > li').count(),7);
   assert.ok(await page.locator('.plan-hero .atlas-photo').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   assert.ok(await page.locator('.plan-hero .atlas-photo').evaluate(img=>{
    const a=img.getBoundingClientRect(), b=img.closest('.plan-hero-media').getBoundingClientRect();
    return a.left>=b.left && a.right<=b.right && a.top>=b.top && a.bottom<=b.bottom;
   }),'planner photo escapes its frame');
   const japanPlan=page.url();
   const initialTotal=await page.locator('#plan .result strong').innerText();
   await page.locator('#tier').selectOption('premium');
   assert.notEqual(await page.locator('#plan .result strong').innerText(),initialTotal);
   await page.locator('#hub').selectOption({label:'Fujikawaguchiko'});
   await page.getByRole('button',{name:'3 days',exact:true}).click();
   assert.deepEqual(await page.locator('.plan-overview strong').allTextContents(),['1','1','0']);
   assert.equal(await page.locator('.plan-timeline .is-flexible').count(),2);
   const journalPhoto=page.getByRole('button',{name:'View photograph: Mount Fuji from Lake Kawaguchi'});
   assert.ok(await journalPhoto.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   assert.match(await page.locator('.plan-day-postcard figcaption').innerText(),/Subramaniam K V.*CC BY 3.0/);
   await journalPhoto.click();
   assert.equal(await page.getByRole('dialog',{name:'Photograph viewer'}).locator('h2').innerText(),'Mount Fuji from Lake Kawaguchi');
   await page.keyboard.press('Escape');
   assert.equal(await journalPhoto.evaluate(el=>document.activeElement===el),true);
   if(process.env.ATLAS_SCREENSHOTS){
    await page.locator('#plan h2').evaluate(el=>el.scrollIntoView({block:'start'}));
    await page.screenshot({path:'/tmp/atlas318-journal-'+width+'.png'});
   }
   await page.getByRole('button',{name:/Lake Kawaguchi Photo Spots/}).click();
   await page.waitForURL(/#\/place\/0-8$/);
   await page.goBack();
   assert.equal(await page.locator('#hub').inputValue(),'Fujikawaguchiko');
   assert.equal(await page.locator('#tier').inputValue(),'premium');
   assert.equal(await page.locator('#days').inputValue(),'3');
   assert.equal(await page.locator('.plan-timeline > li').count(),3);
   await page.goBack();
   assert.match(await page.locator('h1').innerText(),/Japan/);
   await page.goForward();
   assert.equal(await page.locator('#country').inputValue(),'0');
   const norway=await page.evaluate(()=>DATA.find(c=>c.name==='Norway').id);
   await page.locator('#country').selectOption(norway);
   await page.waitForURL(new RegExp('#/planner/'+norway+'$'));
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await page.locator('#country').inputValue(),norway);
   assert.match(await page.locator('h1').innerText(),/Plan a trip to Norway/);
   assert.match(await page.locator('#plan h2').innerText(),/Norway/);
   await fit();
   if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas38-planner-'+width+'.png'});
   const cold=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   await cold.goto(japanPlan,{waitUntil:'domcontentloaded'});
   assert.equal(await cold.locator('#country').inputValue(),'0');
   await cold.goto(japanPlan.split('#')[0]+'#/planner/'+norway,{waitUntil:'domcontentloaded'});
   assert.equal(await cold.locator('#country').inputValue(),norway);
   await cold.close();
   await page.getByRole('button',{name:'Country guide'}).click();
   assert.match(await page.locator('h1').innerText(),/Norway/);
   await page.evaluate(()=>openCountry('0'));
   await page.evaluate(()=>go('Budget'));
   for(const [id,value] of Object.entries({days:'8',people:'2',room:'2',reserve:'0',lodging:'4000',food:'875',localTransport:'0',activities:'0',other:'0',budgetCap:'43000'}))await page.locator('#'+id).fill(value);
   assert.match(await page.locator('#cost').innerText(),/42,000 ₽/);
   assert.match(await page.locator('#cost').innerText(),/21,000 ₽/);
   assert.match(await page.locator('#cost').innerText(),/2,625 ₽/);
   const capPanel=page.locator('.budget-cap');
   const capInput=page.locator('#budgetCap');
   const capMeter=capPanel.getByRole('meter');
   assert.equal(await capPanel.getAttribute('data-budget-state'),'under');
   assert.match(await capPanel.innerText(),/Remaining budget\s+1,000 ₽/);
   assert.equal(await capMeter.getAttribute('aria-valuetext'),'42,000 ₽ estimated of 43,000 ₽ limit');
   assert.ok(await capPanel.evaluate(el=>{
    const met=el.querySelector('.budget-cap-meter');
    return met.firstElementChild.offsetWidth<met.offsetWidth&&el.scrollWidth<=el.clientWidth;
   }));
   await capInput.fill('42000');
   assert.equal(await capPanel.getAttribute('data-budget-state'),'exact');
   assert.match(await capPanel.innerText(),/At your limit\s+0 ₽/);
   await capInput.fill('40000');
   assert.equal(await capPanel.getAttribute('data-budget-state'),'over');
   assert.match(await capPanel.innerText(),/Over budget by\s+2,000 ₽/);
   assert.equal(await capMeter.getAttribute('aria-valuenow'),'40000');
   assert.equal(await capMeter.getAttribute('aria-valuetext'),'42,000 ₽ estimated of 40,000 ₽ limit');
   await capInput.fill('0');
   assert.equal(await capPanel.count(),0);
   await capInput.fill('43000');
   const expense=page.locator('.budget-legend').getByRole('button',{name:/Accommodation/});
   await expense.press('Enter');
   assert.equal(await expense.getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('.budget-donut-center b').innerText(),'67%');
   assert.ok(await expense.evaluate(el=>document.activeElement===el));
   await expense.press('Space');
   assert.equal(await expense.getAttribute('aria-pressed'),'false');
   assert.ok(await expense.evaluate(el=>document.activeElement===el));
   await fit();
   if(process.env.ATLAS_SCREENSHOTS)await page.locator('#cost').screenshot({path:'/tmp/atlas352-budget-'+width+'.png'});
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
   assert.equal(await page.locator('.compare-insight').count(),3);
   await page.locator('#compareMonth').selectOption('April');
   assert.match(await page.locator('.compare-overview').innerText(),/April shortlist/i);
   assert.equal(await page.locator('.compare-months .month-dot.is-current').count(),3);
   assert.ok(await page.locator('.compare-lowest').count()>=1);
   const defaultPrice=await page.locator('.compare-price').first().innerText();
   assert.equal(await page.getByRole('group',{name:'Choose comparison month'}).getByRole('button').count(),12);
   const december=page.locator('[data-compare-month="12"]');
   await december.press('Enter');
   assert.equal(await page.locator('#compareMonth').inputValue(),'December');
   assert.equal(await december.getAttribute('aria-pressed'),'true');
   assert.equal(await december.evaluate(el=>document.activeElement===el),true);
   assert.match(await page.locator('.compare-season-status').innerText(),/^December · [0-3] of 3/);
   assert.equal(await page.getByRole('table',{name:'Suggested months by country'}).getByRole('row').count(),4);
   assert.equal(await page.locator('.compare-price').first().innerText(),defaultPrice);
   await page.locator('#comparePeople').fill('4');
   await page.locator('#comparePeople').press('Tab');
   assert.notEqual(await page.locator('.compare-price').first().innerText(),defaultPrice);
   await page.locator('#compare2').selectOption('');
   assert.equal(await page.locator('.compare-country').count(),2);
   await page.locator('#compare0').selectOption('0');
   const otherCountryId='38';
   await page.locator('#compare1').selectOption(otherCountryId);
   const japanCompare=page.locator('.compare-country').filter({has:page.getByRole('heading',{name:'Japan',exact:true})});
   const comparisonScore=await page.evaluate(()=>cBy('0').metrics[2]);
   assert.equal(await japanCompare.locator('.compare-card-crowd strong').innerText(),comparisonScore+'/10');
   assert.equal(await japanCompare.locator('.compare-crowd-track .is-filled').count(),comparisonScore);
   assert.equal(await japanCompare.locator('.compare-cover .atlas-photo').getAttribute('alt'),'Mount Fuji from Lake Kawaguchi');
   const coverButton=japanCompare.getByRole('button',{name:'View photograph: Mount Fuji from Lake Kawaguchi'});
   await coverButton.click();
   assert.equal(await page.getByRole('dialog',{name:'Photograph viewer'}).locator('h2').innerText(),'Mount Fuji from Lake Kawaguchi');
   await page.keyboard.press('Escape');
   assert.equal(await coverButton.evaluate(el=>document.activeElement===el),true);
   assert.equal(await page.locator('.compare-cover .atlas-photo').count(),2);
   assert.equal(await page.locator('.compare-illustration-note').count(),0);
   const validation=await page.evaluate(()=>{
    const r=comparisonData([0,1,2].map(i=>$('#compare'+i).value),+$('#compareDays').value,+$('#comparePeople').value,$('#compareTier').value);
    const count=m=>r.filter(({c})=>c.months.includes(m)).length;
    return {match:MONTHS.findIndex((_,i)=>count(i+1)>0)+1,empty:MONTHS.findIndex((_,i)=>count(i+1)===0)+1};
   });
   assert.ok(validation.match);
   await page.locator('[data-compare-month="'+validation.match+'"]').press('Enter');
   assert.ok(await page.locator('.compare-season-postcard').isVisible());
   if(validation.empty){
    await page.locator('[data-compare-month="'+validation.empty+'"]').press('Enter');
    assert.ok(await page.locator('.compare-season-empty').isVisible());
   }
   await page.locator('[data-compare-month="12"]').press('Enter');

   if(process.env.ATLAS_SCREENSHOTS){
    await japanCompare.evaluate(el=>el.scrollIntoView({block:'center'}));
    await page.screenshot({path:'/tmp/atlas319-compare-'+width+'.png'});
   }
   await japanCompare.getByRole('button',{name:'Open guide'}).click();
   await page.waitForURL(/#\/country\/0$/);
   await page.goBack();
   assert.equal(await page.locator('#compare1').inputValue(),otherCountryId);
   assert.equal(await page.locator('#compare2').inputValue(),'');
   assert.equal(await page.locator('#comparePeople').inputValue(),'4');
   assert.equal(await page.locator('#compareMonth').inputValue(),'December');
   await page.evaluate(()=>photoSettings());
   assert.equal(await page.locator('.compare-cover .atlas-photo').count(),0);
   assert.equal(await page.locator('.compare-illustration-note').count(),await page.locator('.compare-country').count());
   await page.evaluate(()=>photoSettings());
   await fit();
   await page.evaluate(()=>go('World Map'));
   const canvas=page.locator('#map');
   await canvas.focus();
   await canvas.press('ArrowRight');
   await page.getByRole('button',{name:'Flat map',exact:true}).click();
   await page.locator('#mapQuery').fill('Japan');
   const locateJapan=page.getByRole('button',{name:'Focus map on Japan',exact:true});
   await locateJapan.press('Enter');
   assert.equal(await locateJapan.getAttribute('aria-pressed'),'true');
   assert.equal(await locateJapan.evaluate(el=>document.activeElement===el),true);
   const previewCard=page.locator('#mapFocusInfo');
   assert.equal(await previewCard.locator('h3').innerText(),'Japan');
   assert.equal(await previewCard.locator('img').getAttribute('alt'),'Mount Fuji from Lake Kawaguchi');
   const mapBox=await canvas.boundingBox();
   await canvas.click({position:{x:mapBox.width/2,y:mapBox.height/2}});
   assert.equal(new URL(page.url()).hash,'#/map');
   assert.equal(await previewCard.locator('h3').innerText(),'Japan');
   const mapPhoto=previewCard.getByRole('button',{name:'View photograph: Mount Fuji from Lake Kawaguchi'});
   await mapPhoto.click();
   assert.equal(await page.getByRole('dialog',{name:'Photograph viewer'}).locator('h2').innerText(),'Mount Fuji from Lake Kawaguchi');
   await page.keyboard.press('Escape');
   assert.equal(await mapPhoto.evaluate(el=>document.activeElement===el),true);
   if(process.env.ATLAS_SCREENSHOTS){
    await previewCard.evaluate(el=>el.scrollIntoView({block:'center'}));
    await page.screenshot({path:'/tmp/atlas322-map-'+width+'.png'});
   }
   await previewCard.getByRole('button',{name:'Visit Lake Kawaguchi'}).click();
   await page.waitForURL(/#\/place\/0-8$/);
   await page.goBack();
   assert.equal(await previewCard.locator('h3').innerText(),'Japan');
   await page.getByRole('button',{name:'3D Globe',exact:true}).click();
   assert.equal(await previewCard.locator('h3').innerText(),'Japan');
   await page.getByRole('button',{name:'Reset view',exact:true}).click();
   assert.equal(await previewCard.locator('h3').count(),0);
   await fit();
   await page.evaluate(()=>go('My Collection'));
   assert.ok(await page.getByRole('button',{name:'Explore destinations'}).isVisible());
   await page.evaluate(()=>openCountry('0'));
   await page.getByRole('button',{name:'♡ Save',exact:true}).click();
   await page.evaluate(()=>openPlace('0-8'));
   await page.getByRole('button',{name:'♡ Save',exact:true}).click();
   await page.evaluate(()=>openPlace('1-0'));
   await page.getByRole('button',{name:'♡ Save',exact:true}).click();
   await page.evaluate(()=>go('My Collection'));
   assert.deepEqual(await page.locator('.collection-totals strong').allTextContents(),['2','1','2']);
   const japanGroup=page.locator('.collection-group[aria-labelledby="collection-0"]');
   assert.equal(await japanGroup.locator('.tile').count(),2);
   assert.equal(await japanGroup.locator('.tile .atlas-photo').count(),1);
   assert.equal(await page.locator('.collection-group[aria-labelledby="collection-1"] .tile').count(),1);
   const savedLake=japanGroup.locator('[data-collection-id="0-8"]');
   const savedGuide=japanGroup.locator('[data-collection-id="0"]');
   assert.equal(await savedGuide.locator('.art>svg:not(.atlas-action-icon)').count(),1);
   assert.equal(await savedGuide.getByRole('button',{name:'View photograph:',exact:false}).count(),0);
   const collectionPreview=savedLake.getByRole('button',{name:'View photograph: Mount Fuji from Lake Kawaguchi'});
   assert.equal(await savedLake.locator('.atlas-photo').getAttribute('data-photo-id'),'0-8');
   await collectionPreview.press('Enter');
   assert.equal(await page.getByRole('dialog',{name:'Photograph viewer'}).locator('h2').innerText(),'Mount Fuji from Lake Kawaguchi');
   await page.keyboard.press('Escape');
   assert.equal(await collectionPreview.evaluate(el=>document.activeElement===el),true);
   assert.ok(await savedLake.evaluate(el=>{const a=el.querySelector('.art').getBoundingClientRect(),b=el.querySelector('.collection-postcard-caption').getBoundingClientRect();return a.height>150&&b.top>=a.bottom-1}));
   await fit();
   if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:'/tmp/atlas314-collection-'+width+'.png'});
   await page.reload({waitUntil:'domcontentloaded'});
   assert.deepEqual(await page.locator('.collection-totals strong').allTextContents(),['2','1','2']);
   await page.locator('#collectionCountry').selectOption('0');
   assert.equal(await page.locator('.collection-group').count(),1);
   assert.equal(await page.evaluate(()=>document.activeElement?.id),'collectionCountry');
   await japanGroup.getByRole('button',{name:'Plan this trip',exact:true}).click();
   await page.waitForURL(/#\/planner\/0$/);
   await page.goBack();
   assert.equal(await page.locator('#collectionCountry').inputValue(),'0');
   await japanGroup.locator('[data-save="0-8"]').press('Enter');
   assert.equal(await japanGroup.locator('.tile').count(),1);
   assert.equal(await page.evaluate(()=>document.activeElement?.dataset.save),'0');
   await japanGroup.locator('[data-save="0"]').press('Enter');
   assert.equal(await page.locator('#collectionCountry').inputValue(),'');
   assert.equal(await page.locator('.collection-group[aria-labelledby="collection-1"] .tile').count(),1);
   await page.locator('.collection-group [data-save="1-0"]').press('Enter');
   assert.equal(await page.evaluate(()=>document.activeElement?.id),'collectionExplore');
   assert.deepEqual(await page.locator('.collection-totals strong').allTextContents(),['0','0','0']);
   await fit();
   await page.evaluate(()=>go('Seasons'));
   assert.equal(await page.locator('#seasonMonthGrid button').count(),12);
   await page.locator('#seasonRegion').selectOption('Asia');
   await page.locator('#seasonCat').selectOption('nature');
   const expected=await page.evaluate(()=>MONTHS.map((_,i)=>DATA.filter(c=>c.region==='Asia'&&c.months.includes(i+1)&&c.places.some(p=>p.category==='nature')).length));
   assert.deepEqual(await page.locator('[data-season-count]').evaluateAll(els=>els.map(e=>Number(e.dataset.seasonCount))),expected);
   const april=page.getByRole('button',{name:/^April: [0-9]+ suggestion/});
   await april.press('Enter');
   assert.equal(await april.getAttribute('aria-pressed'),'true');
   assert.equal(await page.evaluate(()=>document.activeElement?.dataset.seasonMonth),'4');
   assert.equal(await page.locator('#seasonRegion').inputValue(),'Asia');
   assert.equal(await page.locator('#seasonCat').inputValue(),'nature');
   assert.match(await page.locator('.season-results-title').innerText(),new RegExp('April · '+expected[3]));
   const postcard=page.locator('.season-postcard');
   assert.ok(await postcard.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   const country=await postcard.locator('h3').innerText();
   const expectedOrder=await page.evaluate(()=>DATA.filter(c=>c.region==='Asia'&&c.months.includes(4)&&c.places.some(p=>p.category==='nature')).map(c=>({name:c.name,price:estimate(c,7,2).perPersonPerDay})).sort((a,b)=>a.price-b.price||a.name.localeCompare(b.name)).map(c=>c.name));
   assert.deepEqual([country,...await page.locator('.season-country-list .tile h3').allTextContents()],expectedOrder);
   const previewSeason=postcard.getByRole('button',{name:'View photograph:',exact:false});
   const expectedPhoto=await previewSeason.locator('img').getAttribute('data-photo-id');
   assert.ok(await postcard.evaluate((el,narrow)=>{
    const media=el.querySelector('.season-postcard-art').getBoundingClientRect();
    const text=el.querySelector('.season-postcard-copy').getBoundingClientRect();
    return media.height>=200&&(narrow?media.bottom<=text.top+1:media.right<=text.left+1);
   },width===390),'seasonal copy never covers the highlighted photograph');
   if(url.startsWith('http')&&!url.includes('offline.html')){
    const distant=page.locator('.season-country-list .tile img').last();
    assert.equal(await distant.getAttribute('src'),null);
    assert.ok((await distant.getAttribute('data-deferred-src')).includes('/media/thumbs/'));
   }
   await previewSeason.press('Enter');
   const seasonViewer=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await seasonViewer.locator('.viewer-photo').getAttribute('data-photo-id'),expectedPhoto);
   await page.keyboard.press('Escape');
   assert.ok(await previewSeason.evaluate(el=>document.activeElement===el));
   await fit();
   if(process.env.ATLAS_SCREENSHOTS)await postcard.screenshot({path:'/tmp/atlas351-seasons-'+width+'.png'});
   await postcard.getByRole('button',{name:'Open country guide'}).click();
   assert.equal(await page.locator('h1').innerText(),country);
   await page.goBack();
   assert.equal(await page.locator('#seasonRegion').inputValue(),'Asia');
   assert.equal(await april.getAttribute('aria-pressed'),'true');
   await page.evaluate(()=>photoSettings());
   assert.equal(await postcard.count(),0);
   assert.equal(await page.locator('.season-country-list .tile').count(),expected[3]);
   await page.evaluate(()=>photoSettings());
   const empty=await page.evaluate(()=>{
    for(const region of new Set(DATA.map(c=>c.region)))for(const cat of CATEGORIES)
     for(let i=1;i<=12;i++)if(!DATA.some(c=>c.region===region&&c.months.includes(i)&&c.places.some(p=>p.category===cat)))return {region,cat,i};
   });
   assert.ok(empty);
   await page.locator('#seasonRegion').selectOption(empty.region);
   await page.locator('#seasonCat').selectOption(empty.cat);
   await page.locator('[data-season-month="'+empty.i+'"]').click();
   assert.ok(await page.getByText('No matching destinations this month').isVisible());
   await page.getByRole('button',{name:'Clear filters'}).click();
   assert.equal(await page.locator('#seasonRegion').inputValue(),'');
   assert.equal(await page.locator('#seasonCat').inputValue(),'all');
   await fit();
   for(const [countryId,placeId,cover,author,license,widthPx] of [
    ['3','3-3','Hạ Long Bay, Vietnam','Mustang Joe','CC0 1.0',1680],
    ['4','4-3','Cliffs at Uluwatu Temple, Bali','Emma THERY','CC BY-SA 4.0',1400],
    ['37','37-0','Dubrovnik Old Town and City Walls, Croatia','kallerna','CC BY-SA 4.0',1400],
    ['5','5-1','Great Wall at Mutianyu, China','Lloyd Tudor','CC BY-SA 4.0',1400],
    ['15','15-3','Pyramids of Giza, Egypt','3del s3d','CC BY-SA 4.0',1400],
    ['27','27-4','Golden Gate Bridge above the fog','Dongmin03','CC BY 4.0',1400],
    ['39','39-2','Sigiriya Rock Fortress from Pidurangala','C.J.Hatton','CC BY-SA 4.0',1400],
    ['11','11-5','Gergeti Trinity Church and the Kuru Range','Vyacheslav Argenberg','CC BY 4.0',1400],
    ['12','12-5','Garni Temple, Armenia','Armguapa','CC BY-SA 4.0',1400],
    ['32','32-7','Milford Sound / Piopiotahi and Mitre Peak','MurielBendel','CC BY-SA 4.0',1400],
    ['34','34-1','Charles Bridge over the Vltava at dusk','MichaelOpdenacker','CC BY-SA 4.0',1400],
    ['16','16-6','Blue Medina of Chefchaouen, Morocco','Fbrandao.1963','CC BY-SA 4.0',1400],
    ['17','17-0','Table Mountain from Bloubergstrand, South Africa','Danie van der Merwe','CC BY 2.0',1400],
    ['29','29-1','Sugarloaf Mountain and Guanabara Bay, Rio de Janeiro','Fwellisch','CC BY-SA 3.0',1400],
    ['14','14-9','Jebel Hafeet above Al Ain, United Arab Emirates','Nicolascornet','CC BY-SA 4.0',1400],
    ['28','28-4','Pyramid of the Sun, Teotihuacán, Mexico','Mariordo (Mario Roberto Durán Ortiz)','CC BY-SA 4.0',1600],
    ['6','6-0','Geunjeongjeon Hall, Gyeongbokgung Palace, Seoul','kallerna','CC BY-SA 4.0',1400],
    ['23','23-0','Brandenburg Gate at sunrise, Berlin','Daniel Cox','CC BY-SA 4.0',1400],
    ['26','26-5','Edinburgh Castle from Princes Street, Scotland','Jdforrester','CC BY 4.0',1400],
    ['33','33-7','Hallstatt and its reflection, Austria','Gopavasanth','CC BY 4.0',1400],
    ['35','35-2','Herengracht at blue hour, Amsterdam','Anne Dirkse (www.annedirkse.com)','CC BY-SA 4.0',1400],
    ['7','7-7','Cenang Beach, Langkawi','NickLubushko','CC BY-SA 4.0',1400],
    ['13','13-6','Charyn Canyon, Kazakhstan','Bgag','CC0 1.0',1400],
    ['38','38-8','Chocolate Hills, Bohol, Philippines','Eiduareneg','CC BY-SA 4.0',1400]
   ]){
    await page.evaluate(id=>openCountry(id),countryId);
    const coverImg=page.locator('.profile-art .atlas-photo');
    assert.equal(await coverImg.getAttribute('alt'),cover);
    assert.ok(await coverImg.evaluate(img=>{
     const image=img.getBoundingClientRect(),hero=img.closest('.country-hero');
     return Math.abs(image.left-hero.getBoundingClientRect().left-hero.clientLeft)<=1&&image.width>=hero.clientWidth-1;
    }),'country photographs fill the complete cover width without a seam');
    const facts=page.locator('.country-hero + dl.country-facts');
    assert.equal(await facts.locator('dt').count(),4,'facts belong to a separate, adjacent strip');
    assert.equal(await facts.locator('dd').count(),4);
    assert.match(await facts.locator('dd').last().innerText(),/₽/);
    const panel=await facts.evaluate(d=>{
     const prior=d.previousElementSibling.getBoundingClientRect(),here=d.getBoundingClientRect();
     return {below:here.top>=prior.bottom,fit:d.scrollWidth<=d.clientWidth,columns:getComputedStyle(d).gridTemplateColumns.split(' ').length};
    });
    assert.ok(panel.below&&panel.fit);
    assert.equal(panel.columns,width===390?2:4);

    const coverLayout=await page.locator('.country-hero').evaluate(el=>{
     const art=el.querySelector('.profile-art'),copy=el.querySelector('.profile-copy');
     return {position:getComputedStyle(art).position,coverEnd:art.getBoundingClientRect().bottom,copyStart:copy.getBoundingClientRect().top};
    });
    if(width===390){
     assert.equal(coverLayout.position,'relative');
     assert.ok(coverLayout.coverEnd<=coverLayout.copyStart+1,'photo and country text must not overlap on narrow screens');
    }else{
     assert.equal(coverLayout.position,'absolute','desktop country guides retain their panorama');
    }
    assert.ok(await coverImg.evaluate(async (img,w)=>{await img.decode();return img.naturalWidth===w},widthPx));
    const edition=page.locator('#countryAtlasEdition');
    if(await edition.count()){
     assert.equal(await page.locator('.country-spots .tile').count(),0,'the photo edition replaces the old strip');
     assert.ok(await edition.locator('img[data-photo-id]').count()>0);
     await page.getByRole('button',{name:'Photo edition ↓'}).press('Enter');
     assert.ok(await edition.locator('h2').evaluate(el=>el===document.activeElement));
     // An edition need not repeat the cover photograph in its scene list.
     await page.evaluate(id=>openPlace(id),placeId);
    }else{
     const pictured=page.locator('.country-spots .tile');
     const expected=Math.min(3,await page.evaluate(id=>ATLAS_PHOTOS.filter(photo=>!photo.asset&&photo.country===id).length,countryId));
     assert.equal(await pictured.count(),expected);
     const place=pictured.filter({has:page.locator('.atlas-photo[data-photo-id="'+placeId+'"]')});
     const thumb=place.locator('.atlas-photo');
     assert.ok(await thumb.evaluate(async (img,w)=>{await img.decode();return img.naturalWidth===w},url.startsWith('http')?520:widthPx));
     await place.getByRole('button',{name:/^Explore /}).press('Enter');
    }
    assert.equal(new URL(page.url()).hash,'#/place/'+placeId);
    if(width===390)assert.ok(await page.locator('.place-hero').evaluate(el=>el.querySelector('.place-art').getBoundingClientRect().bottom<=el.querySelector('.profile-copy').getBoundingClientRect().top+1),'photo and place text must not overlap on narrow screens');
    await page.getByRole('button',{name:'View full photograph'}).click();
    const modal=page.getByRole('dialog',{name:'Photograph viewer'});
    assert.equal(await modal.locator('h2').innerText(),cover);
    assert.ok((await modal.locator('.photo-credit').innerText()).includes(author));
    assert.ok((await modal.locator('.photo-credit').innerText()).includes(license));
    assert.ok(await modal.locator('.viewer-photo').evaluate(async (img,w)=>{await img.decode();return img.naturalWidth===w},widthPx));
    await fit();
    if(process.env.ATLAS_SCREENSHOTS&&width===1366)await page.screenshot({path:'/tmp/atlas316-'+placeId+'.png'});
    await page.keyboard.press('Escape');
   }
   await page.evaluate(()=>go('Home'));
   const gallery=page.locator('#atlasGallery');
   const asia=gallery.getByRole('button',{name:/^Asia, /});
   await asia.press('Enter');
   assert.equal(await asia.getAttribute('aria-pressed'),'true');
   assert.equal(await asia.evaluate(el=>document.activeElement===el),true);
   const titles=await page.evaluate(()=>ATLAS_PHOTOS.filter(p=>!p.asset&&cBy(p.country).region==='Asia').map(p=>p.title));
   assert.equal(await gallery.locator('.gallery-thumb').count(),titles.length);
   await gallery.getByRole('button',{name:'View full photograph'}).click();
   const filteredViewer=page.getByRole('dialog',{name:'Photograph viewer'});
   const filteredTitle=await filteredViewer.locator('h2').innerText();
   assert.ok(titles.includes(filteredTitle));
   await page.keyboard.press('ArrowLeft');
   assert.equal(await filteredViewer.locator('h2').innerText(),titles[(titles.indexOf(filteredTitle)-1+titles.length)%titles.length]);
   await page.keyboard.press('Escape');
   assert.equal(await gallery.getByRole('button',{name:'View full photograph'}).evaluate(el=>document.activeElement===el),true);
   if(process.env.ATLAS_SCREENSHOTS){
    await gallery.locator('.gallery-filters').evaluate(el=>el.scrollIntoView({block:'center'}));
    await page.screenshot({path:'/tmp/atlas321-regions-'+width+'.png'});
   }
   const africaCount=await page.evaluate(()=>ATLAS_PHOTOS.filter(p=>cBy(p.country).region==='Africa').length);
   await gallery.getByRole('button',{name:`Africa, ${africaCount} postcards`}).click();
   assert.equal(await gallery.locator('.gallery-thumb').count(),africaCount);
   await gallery.getByRole('button',{name:'View Blue Medina of Chefchaouen, Morocco',exact:true}).click();
   assert.equal(await gallery.locator('.gallery-photo').getAttribute('alt'),'Blue Medina of Chefchaouen, Morocco');
   await gallery.getByRole('button',{name:'Next photograph'}).click();
   assert.equal(await gallery.locator('.gallery-photo').getAttribute('alt'),'Table Mountain from Bloubergstrand, South Africa');
   const southAmericaCount=await page.evaluate(()=>ATLAS_PHOTOS.filter(p=>cBy(p.country).region==='South America').length);
   await gallery.getByRole('button',{name:`South America, ${southAmericaCount} postcards`}).press('Enter');
   assert.equal(await gallery.locator('.gallery-thumb').count(),southAmericaCount);
   assert.equal(await gallery.locator('.gallery-photo').getAttribute('alt'),'Sugarloaf Mountain and Guanabara Bay, Rio de Janeiro');
   await gallery.getByRole('button',{name:'Next photograph'}).click();
   assert.match(await gallery.locator('.gallery-photo').getAttribute('alt'),/^Ipanema Beach/);
   await gallery.getByRole('button',{name:'View full photograph'}).click();
   assert.equal(await filteredViewer.locator('.viewer-count').innerText(),`2 / ${southAmericaCount}`);
   await page.keyboard.press('Escape');
   await gallery.getByRole('button',{name:`All regions, ${expectedPhotoCount} postcards`}).click();
   assert.equal(await gallery.locator('.gallery-thumb').count(),expectedPhotoCount);
   const exactSubjects=[
    ['0-5','Torii at Fushimi Inari Taisha, Kyoto','Basile Morin'],
    ['18-1','Cour Carrée at the Louvre, Paris','Aliva Sahoo'],
    ['26-1','White Tower at the Tower of London','Elena Marie Meyer'],
    ['19-3','Trevi Fountain, Rome','Wilfredo Rodríguez (Wilfredor)','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/'],
    ['20-1','Entrance to Park Güell, Barcelona','Mstyslav Chernov','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/'],
    ['20-3','Entrance to La Boqueria, Barcelona','Didier Descouens']
   ];
   for(const [id,title] of exactSubjects){
    await gallery.getByRole('button',{name:'View '+title,exact:true}).click();
    assert.equal(await gallery.locator('.gallery-photo').getAttribute('data-photo-id'),id);
   }
   for(const [id,title,author,license='CC BY-SA 4.0',licenseUrl='https://creativecommons.org/licenses/by-sa/4.0/'] of exactSubjects){
    await page.evaluate(id=>openPlace(id),id);
    assert.equal(await page.locator('.place-art .atlas-photo').getAttribute('data-photo-id'),id);
    await guidePhoto.press('Enter');
    assert.equal(await guideModal.locator('h2').innerText(),title);
    const credit=guideModal.locator('.photo-credit');
    assert.ok((await credit.innerText()).includes(author));
    assert.equal(await credit.getByRole('link',{name:license}).getAttribute('href'),licenseUrl);
    assert.ok(await guideModal.locator('.viewer-photo').evaluate(async img=>{await img.decode();return img.naturalWidth===1400}));
    await page.keyboard.press('Escape');
   }
   // Check the illustration fallback against an actually uncovered entry, if any remain.
   const uncovered=await page.evaluate(()=>places.find(p=>!atlasPhoto(cBy(p.countryId),p))?.id);
   if(uncovered){
    await page.evaluate(id=>openPlace(id),uncovered);
    assert.equal(await page.locator('.place-art .atlas-photo').count(),0);
    assert.equal(await guidePhoto.count(),0);
   }
   await fit();
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': catalog, budget, planner, comparison, map and viewport OK');
   if(process.env.ATLAS_SCREENSHOTS){await page.evaluate(()=>go('Home'));await page.screenshot({path:'/tmp/atlas-home-'+width+'.png'});}
   await page.close();
  }
  for(const [width,height] of [[1366,768],[1920,1080],[390,844]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'no-preference'});
   const motionErrors=[];
   page.on('pageerror',e=>motionErrors.push(String(e)));
   const url=process.env.ATLAS_URL || require('./offline-fixture.cjs').offlineURL();
   await page.addInitScript(()=>{
    window.guideTransitions={started:0,animated:0};
    const original=document.startViewTransition.bind(document);
    document.startViewTransition=(update)=>{
     window.guideTransitions.started++;
     const transition=original(update);
     transition.ready.then(()=>window.guideTransitions.animated++,()=>{});
     return transition;
    };
   });
   await page.goto(url,{waitUntil:'domcontentloaded'});
   const deck=page.locator('#atlasGallery');
   const thumb=deck.getByRole('button',{name:'View Cape Tobizina, Vladivostok',exact:true});
   await thumb.click();
   const galleryPhoto=deck.locator('.gallery-photo');
   await galleryPhoto.evaluate(img=>img.decode());
   await page.waitForFunction(()=>document.querySelector('.gallery-photo')?.classList.contains('is-ready'));
   const cta=deck.getByRole('button',{name:'Explore this place'});
   await deck.locator('.gallery-scene').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));

   await cta.click();
   await page.waitForURL(/#\/place\/1-0$/);
   await page.waitForFunction(()=>window.guideTransitions.animated===1);
   await page.waitForFunction(()=>!document.documentElement.classList.contains('atlas-guide-motion'));
   assert.equal(await page.locator('h1').innerText(),'Cape Tobizina');
   assert.equal(await page.evaluate(()=>document.activeElement?.id),'app');
   assert.ok(await page.evaluate(()=>document.querySelector('.place-art .atlas-photo').style.viewTransitionName===''));
   await page.goBack();
   assert.equal(await thumb.getAttribute('aria-pressed'),'true');
   // Explicitly superseding a pending transition must not push an extra guide in history.
   await deck.locator('.gallery-scene').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   await galleryPhoto.evaluate(img=>img.decode());
   await cta.evaluate(btn=>{btn.click();go('Explore')});
   assert.equal(new URL(page.url()).hash,'#/explore');
   assert.ok(await page.evaluate(()=>guideMotion===null));
   await page.goBack();
   // The fallback still navigates immediately with the browser API absent.
   await page.evaluate(()=>{document.startViewTransition=undefined});
   await cta.click();
   await page.waitForURL(/#\/place\/1-0$/);
   assert.equal(await page.locator('h1').innerText(),'Cape Tobizina');
   assert.equal(await page.evaluate(()=>window.guideTransitions.started),2);
   assert.deepEqual(motionErrors,[]);
   console.log(width+'×'+height+': photo transition, back navigation and unsupported-browser fallback OK');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
