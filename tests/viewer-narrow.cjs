const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url = process.env.ATLAS_URL || pathToFileURL(path.resolve(__dirname, '../public/offline.html')).href;

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 try{
  for(const [width,height] of [[320,568],[390,844],[844,390],[932,430]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   await page.route('https://**',route=>route.request().url().startsWith(url)?route.continue():route.abort());
   await page.goto(url,{waitUntil:'domcontentloaded'});
   const deck=page.locator('#atlasGallery');
   const dialog=page.getByRole('dialog',{name:'Photograph viewer'});
   const inspect=()=>dialog.evaluate(async el=>{
    const img=el.querySelector('.viewer-photo');
    await img.decode();
    const stage=el.querySelector('.viewer-image').getBoundingClientRect();
    const caption=el.querySelector('.viewer-caption').getBoundingClientRect();
    const frame=img.getBoundingClientRect();
    const natural=img.naturalWidth/img.naturalHeight;
    const visibleHeight=Math.min(frame.height,frame.width/natural);
    return {
     natural,stageHeight:stage.height,visibleHeight,frameWidth:frame.width,
     contained:getComputedStyle(img).objectFit==='contain',
     ordered:stage.bottom<=caption.top+.5||stage.right<=caption.left+.5,
     visible:el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1&&
      [...el.querySelectorAll('button:not([hidden])')].every(button=>{
       const b=button.getBoundingClientRect();return b.height>=44&&b.top>=0&&b.bottom<=innerHeight+1;
      })
    };
   });
   for(const [id,portrait] of [['0-5',false],['19-0',true]]){
    const opener=deck.locator('.gallery-thumb[data-photo-id="'+id+'"]');
    await opener.click();
    const expand=deck.getByRole('button',{name:'View full photograph',exact:true});
    await expand.press('Enter');
    const result=await inspect();
    assert.equal(result.natural<1,portrait);
    assert.ok(result.contained&&result.ordered&&result.visible,JSON.stringify(result));
    if(width<740)assert.ok(Math.abs(result.stageHeight-result.visibleHeight)<2,'extra vertical padding: '+JSON.stringify(result));
    else assert.ok(result.visibleHeight>height*.6,'rotation should enlarge rather than shrink the photograph');
    if(!portrait&&height>=568)
     assert.ok(result.visibleHeight<height*.5&&result.frameWidth>width*.9);
    if(process.env.ATLAS_SCREENSHOTS)await dialog.screenshot({path:'/tmp/atlas349-'+width+'-'+id+'.png'});
    const prior=await dialog.locator('h2').innerText();
    await page.keyboard.press('ArrowRight');
    assert.notEqual(await dialog.locator('h2').innerText(),prior);
    const next=await inspect();
    assert.ok(next.contained&&next.ordered&&next.visible,JSON.stringify(next));
    await page.keyboard.press('Escape');
    assert.ok(await expand.evaluate(el=>document.activeElement===el));
   }
   await page.close();
   console.log(width+'×'+height+': landscape/portrait frame, navigation and focus OK');
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
