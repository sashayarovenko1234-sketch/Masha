const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url = process.env.ATLAS_URL || pathToFileURL(path.resolve(__dirname, '../public/offline.html')).href;

(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 try {
  for (const [width, height, columns] of [[1366,768,4],[1920,1080,4],[390,844,2]]) {
   const page = await browser.newPage({viewport:{width,height}, reducedMotion:'reduce'});
   const errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('https://**', route => route.request().url().startsWith(url) ? route.continue() : route.abort());
   await page.goto(url, {waitUntil:'domcontentloaded'});
   const deck=page.locator('#atlasGallery');
   const layout=deck.getByRole('group',{name:'Gallery layout'});
   const gridToggle=layout.getByRole('button',{name:'Photo grid'});
   const filmstrip=layout.getByRole('button',{name:'Filmstrip'});
   const grid=deck.getByRole('group',{name:'Postcard photo grid'});
   assert.equal(await filmstrip.getAttribute('aria-pressed'),'true');
   assert.equal(await grid.count(),0);
   await gridToggle.press('Enter');
   assert.equal(await gridToggle.getAttribute('aria-pressed'),'true');
   assert.equal(await gridToggle.evaluate(el=>document.activeElement===el),true);
   assert.equal(await grid.locator('button').count(),await page.evaluate(()=>ATLAS_PHOTOS.length));
   assert.equal(await deck.locator('.gallery-strip').count(),0);
   assert.equal(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),columns);
   assert.ok(await grid.locator('button').first().evaluate(el=>{
    const photo=el.querySelector('.gallery-grid-media').getBoundingClientRect();
    const label=el.querySelector('.gallery-grid-caption').getBoundingClientRect();
    return getComputedStyle(el).display==='grid'&&label.top>=photo.bottom-.5&&label.width>=photo.width-1;
   }),'caption spans the full width under each photograph');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   const last=grid.locator('button').last();
   if(url.startsWith('http')&&!url.includes('offline.html')){
    assert.equal(await last.locator('img').getAttribute('src'),null);
    assert.ok((await last.locator('img').getAttribute('data-deferred-src')).includes('/media/thumbs/'));
   }
   await last.scrollIntoViewIfNeeded();
   await last.locator('img[src]').waitFor({state:'attached'});
   assert.ok(await last.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
   await last.press('Enter');
   const modal=page.getByRole('dialog',{name:'Photograph viewer'});
   assert.equal(await modal.locator('h2').innerText(),'Chocolate Hills, Bohol, Philippines');
   assert.ok(await modal.locator('.viewer-photo').evaluate(async img=>{await img.decode();return img.naturalWidth===1400}));
   await page.keyboard.press('Escape');
   assert.equal(await last.evaluate(el=>document.activeElement===el),true);
   await deck.getByRole('button',{name:'Africa, 5 postcards'}).click();
   assert.equal(await grid.locator('button').count(),5);
   assert.equal(await gridToggle.getAttribute('aria-pressed'),'true');
   const africa=grid.locator('button').first();
   const activeScene=await deck.locator('.gallery-copy h2').innerText();
   await africa.press('Enter');
   assert.match(await modal.locator('h2').innerText(),/Great Pyramid|Giza/i);
   assert.equal(await modal.locator('.viewer-count').innerText(),'1 / 5');
   await modal.getByRole('button',{name:'Previous photograph',exact:true}).click();
   assert.match(await modal.locator('h2').innerText(),/Elephants in Kruger/i);
   assert.equal(await modal.locator('.viewer-count').innerText(),'5 / 5');
   await page.keyboard.press('ArrowRight');
   assert.equal(await modal.locator('.viewer-count').innerText(),'1 / 5');
   await modal.locator('.viewer-image').dispatchEvent('pointerdown',{pointerType:'touch',clientX:240});
   await modal.locator('.viewer-image').dispatchEvent('pointerup',{pointerType:'touch',clientX:80});
   assert.match(await modal.locator('h2').innerText(),/Chefchaouen/i);
   assert.equal(await modal.locator('.viewer-count').innerText(),'2 / 5');
   await page.keyboard.press('Escape');
   assert.equal(await africa.evaluate(el=>document.activeElement===el),true);
   assert.equal(await deck.locator('.gallery-copy h2').innerText(),activeScene);
   await deck.getByRole('button',{name:'South America, 2 postcards'}).click();
   await grid.locator('button').first().press('Enter');
   assert.equal(await modal.locator('.viewer-count').innerText(),'1 / 2');
   await modal.getByRole('button',{name:'Next photograph',exact:true}).press('Enter');
   assert.match(await modal.locator('h2').innerText(),/Ipanema Beach/);
   await page.keyboard.press('Escape');
   await deck.getByRole('button',{name:'Africa, 5 postcards'}).click();
   await africa.press('Enter');
   await page.keyboard.press('ArrowRight');
   assert.match(await modal.locator('h2').innerText(),/Chefchaouen/i);
   const galleryScroll=await page.evaluate(()=>window.scrollY);
   await modal.getByRole('button',{name:'Place guide',exact:true}).press('Enter');
   await page.waitForURL(/#\/place\/16-6$/);
   assert.equal(await modal.count(),0);
   assert.match(await page.locator('#app h1').innerText(),/Blue Medina/i);
   await page.goBack();
   assert.equal(await gridToggle.getAttribute('aria-pressed'),'true');
   assert.equal(await grid.locator('button').count(),5);
   assert.equal(await deck.getByRole('button',{name:'Africa, 5 postcards'}).getAttribute('aria-pressed'),'true');
   assert.ok(Math.abs((await page.evaluate(()=>window.scrollY))-galleryScroll)<=2);
   assert.equal(await africa.evaluate(el=>document.activeElement===el),true);
   if(process.env.ATLAS_SCREENSHOTS){
    await grid.locator('img[src]').first().waitFor({state:'attached',timeout:1500}).catch(()=>{});
    await grid.screenshot({path:'/tmp/a342/gallery-'+width+'.png'});
   }
   await filmstrip.click();
   assert.equal(await grid.count(),0);
   assert.equal(await deck.locator('.gallery-thumb').count(),5);
   assert.equal(await filmstrip.getAttribute('aria-pressed'),'true');
   await gridToggle.click();
   await page.getByRole('button',{name:'Use illustrations'}).click();
   assert.equal(await layout.count(),0);
   assert.equal(await grid.count(),0);
   assert.equal(await deck.locator('.gallery-thumb .atlas-photo').count(),0);
   assert.deepEqual(errors,[]);
   console.log(width+'×'+height+': grid layout, deferred previews, full photo, keyboard and regional filter OK');
   await page.close();
  }
 } finally {
  await browser.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
