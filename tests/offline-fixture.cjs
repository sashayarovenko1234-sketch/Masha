const assert=require('node:assert/strict');
const fs=require('node:fs');
const {tmpdir}=require('node:os');
const {join,resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const publicDir=resolve(__dirname,'../public');
let local;
function offlineFile(){
 if(local)return local;
 const page=join(publicDir,'offline.html');
 const content=fs.readFileSync(page);
 const match=/<script id="offlineParts" type="application\/json">(.*?)<\/script>/.exec(content.toString('utf8'));
 if(!match)return local=page;
 const {parts,bytes}=JSON.parse(match[1]);
 const payload=Buffer.concat(parts.map(({sha,bytes})=>{
  assert.match(sha,/^[a-f0-9]{64}$/);
  const buffer=fs.readFileSync(join(publicDir,'offline-parts',sha+'.part'));
  assert.equal(buffer.length,bytes);
  assert.equal(createHash('sha256').update(buffer).digest('hex'),sha);
  return buffer;
 }));
 assert.equal(payload.length,bytes);
 const dir=fs.mkdtempSync(join(tmpdir(),'atlas-local-test-'));
 process.once('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));
 local=join(dir,'ATLAS-TRAVEL.html');fs.writeFileSync(local,payload);
 return local;
}
module.exports={offlineFile,offlineURL:()=>pathToFileURL(offlineFile()).href};
