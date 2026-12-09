const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const vm=require('node:vm');
const crypto=require('node:crypto');
const path=require('node:path');
const {test}=require('node:test');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {packPhoto,browserPhotoReader}=require('../scripts/pack-photographs.cjs');
const root=path.resolve(__dirname,'..');
const media=path.join(root,'public/media');
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
test('offline photo codec preserves all word boundaries and every byte value',async()=>{
 const context=vm.createContext({URL,Blob});
 vm.runInContext(browserPhotoReader(),context);
 for(const size of [1,2,3,4,5,7,8,255,256,257,4097]){
  const expected=Buffer.from(Array.from({length:size},(_,i)=>(i+251)%256));
  const packed=packPhoto(expected);
  assert.equal(packed.length,Math.ceil(size/4)*5);
  assert.doesNotMatch(packed,/["'<>\\&`/=]/);
  const url=vm.runInContext(`atlasOfflinePhotoURL(${JSON.stringify(packed)},${size})`,context);
  try{
   const actual=Buffer.from(await (await fetch(url)).arrayBuffer());
   assert.deepEqual(actual,expected);
  }finally{URL.revokeObjectURL(url)}
 }
 for(const expr of ["atlasOfflinePhotoURL('small',5)","atlasOfflinePhotoURL('<AAAA',4)","atlasOfflinePhotoURL('~~~~~',4)"]){
  assert.throws(()=>vm.runInContext(expr,context),/Invalid offline photo/);
 }
});
test('a downloaded HTML serves every original photo byte-for-byte, with no network',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1366,height:768},reducedMotion:'reduce'});
  const errors=[],network=[];
  page.on('pageerror',err=>errors.push(String(err)));
  page.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url())});
  await page.goto(pathToFileURL(path.join(root,'public/offline.html')).href,{waitUntil:'domcontentloaded'});
  assert.match(await page.locator('#app h1').innerText(),/The world is closer/);
  const photoPaths=(await fs.readdir(media)).filter(f=>/^atlas-\d+-\d+\.webp$/.test(f));
  const raw=await fs.readFile(path.join(root,'src/atlas-data.js'),'utf8');
  const originals=JSON.parse(/^const ATLAS_PHOTOS=(.+);$/m.exec(raw)[1]);
  assert.deepEqual(photoPaths.sort(),originals.map(x=>'atlas-'+x.place+'.webp').sort());
  const loaded=await page.evaluate(()=>ATLAS_PHOTOS.filter(p=>Object.getOwnPropertyDescriptor(p,'url').get===undefined).length);
  assert.ok(loaded<originals.length/2,'initial load must not decode the full photo library');
  const photos=await page.evaluate(async()=>{
   const out=[];
   for(const p of ATLAS_PHOTOS){
    const first=p.url;
    if(!first.startsWith('blob:')||first!==p.url)throw new Error('Unstable local URL');
    const r=await fetch(first);
    const digest=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
    out.push({id:p.place,mime:r.headers.get('content-type'),digest:[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('')});
   }
   return out;
  });
  assert.equal(photos.length,originals.length);
  for(const p of photos){
   assert.equal(p.mime,'image/webp');
   assert.equal(p.digest,sha(await fs.readFile(path.join(media,'atlas-'+p.id+'.webp'))),p.id);
  }
  assert.deepEqual(network,[]);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
