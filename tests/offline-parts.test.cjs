const assert=require('node:assert/strict');
const test=require('node:test');
const {splitOfflineParts,PART_BYTES,MAX_PARTS,MAX_BYTES}=require('../scripts/offline-parts.cjs');
const photo='q];r'.repeat(71);
const payload=(header,photos=photo,tail='планировщик')=>Buffer.from(header+'\nconst ATLAS_PHOTOS=['+photos+'];\n'+tail);
const split=(bytes,limit=40)=>splitOfflineParts(bytes,40,limit);
function verify(original,parts){
 assert.ok(parts.every(p=>p.length>0&&p.length<=40));
 assert.deepEqual(Buffer.concat(parts),original);
}
test('uses byte boundaries, ignoring closing punctuation within photo data',()=>{
 const input=payload('日本 и');
 const parts=split(input);
 verify(input,parts);
 assert.deepEqual(split(input),parts);
 assert.ok(parts[0].toString().endsWith('\nconst ATLAS_PHOTOS=['));
 assert.equal(parts.at(-1).toString(),'];\nпланировщик');
 assert.equal(Buffer.concat(parts.slice(1,-1)).toString(),photo);
});
test('retains the complete photo data parts after shell or stylesheet changes',()=>{
 const old=split(payload('before'));
 const current=split(payload('before with an expanded multilingual header 日本',photo,'updated planner'));
 assert.deepEqual(old.slice(1,-1),current.slice(2,-1));
});
test('only replaces the last photo part and appends parts when adding photos',()=>{
 const old=split(payload('shell'));
 const current=split(payload('shell',photo+'xy'.repeat(31)));
 assert.deepEqual(old.slice(0,-2),current.slice(0,old.length-2));
 assert.deepEqual(old.at(-1),current.at(-1));
});
test('falls back to fixed slices for missing or ambiguous sections or a tight part limit',()=>{
 for(const b of [Buffer.from('x'.repeat(201)),Buffer.from('x\nconst ATLAS_PHOTOS=[broken\n'+'y'.repeat(200)),Buffer.from('x\nconst ATLAS_PHOTOS=[a];\nconst ATLAS_PHOTOS=[b];\n'+'y'.repeat(200))]){
  const parts=split(b);verify(b,parts);assert.equal(parts[0].length,40);
 }
 const b=payload('header'),budget=Math.ceil(b.length/40);
 const parts=split(b,budget);verify(b,parts);assert.equal(parts.length,budget);assert.equal(parts[0].length,40);
});
test('keeps the existing pack limits',()=>{
 assert.equal(PART_BYTES,4194304);assert.equal(MAX_PARTS,40);assert.equal(MAX_BYTES,167772160);
 assert.throws(()=>split(Buffer.alloc(81),2),/exceeds/);
});
