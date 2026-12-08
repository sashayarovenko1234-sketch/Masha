const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url = process.env.ATLAS_URL || pathToFileURL(path.resolve(__dirname, '../public/offline.html')).href;

(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 try {
  for (const [width, height] of [[1024, 600], [1280, 520]]) {
   const page = await browser.newPage({viewport:{width,height}, reducedMotion:'reduce'});
   await page.route('https://**', route => route.request().url().startsWith(url) ? route.continue() : route.abort());
   await page.goto(url, {waitUntil:'domcontentloaded'});
   const expand = page.locator('#atlasGallery').getByRole('button', {name:'View full photograph', exact:true});
   await expand.press('Enter');
   const dialog = page.getByRole('dialog',{name:'Photograph viewer'});
   const check = () => dialog.evaluate(async el => {
    const photo = el.querySelector('.viewer-photo');
    await photo.decode();
    const stage = el.querySelector('.viewer-image').getBoundingClientRect();
    const caption = el.querySelector('.viewer-caption').getBoundingClientRect();
    const actions = el.querySelector('.viewer-actions').getBoundingClientRect();
    const controls = [...el.querySelectorAll('button:not([hidden])')].map(button=>button.getBoundingClientRect());
    return {
     contained:getComputedStyle(photo).objectFit==='contain',
     ordered:stage.bottom<=caption.top+.5&&caption.bottom<=actions.top+.5,
     visible:el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1&&
      controls.every(b=>b.height>=44&&b.top>=0&&b.bottom<=innerHeight+1),
     photoHeight:stage.height,
    };
   });
   const first = await check();
   assert.ok(first.contained&&first.ordered&&first.visible&&first.photoHeight>=height*.56, JSON.stringify(first));
   const firstTitle = await dialog.locator('h2').innerText();
   await page.keyboard.press('ArrowRight');
   assert.notEqual(await dialog.locator('h2').innerText(),firstTitle);
   const second = await check();
   assert.ok(second.contained&&second.ordered&&second.visible,JSON.stringify(second));
   if(process.env.ATLAS_SCREENSHOTS) await dialog.screenshot({path:'/tmp/atlas338-'+width+'.png'});
   await page.keyboard.press('Escape');
   assert.ok(await expand.evaluate(el=>document.activeElement===el));
   console.log(width+'×'+height, first);
   await page.close();
  }
 } finally {
  await browser.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
