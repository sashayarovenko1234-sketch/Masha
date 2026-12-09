// Fixed-width base-85, with an alphabet that needs no JSON/HTML escaping.
// Each 32-bit big-endian word occupies five ASCII characters. A short final
// group is zero-padded here and trimmed using its original length in the reader.
const alphabet=Array.from({length:94},(_,i)=>String.fromCharCode(i+33))
 .filter(c=>!["\"","'","<",">","\\","&","`","/","="].includes(c)).join('');
if(alphabet.length!==85)throw new Error('Invalid offline photo alphabet');
function packPhoto(bytes){
 const out=Buffer.allocUnsafe(Math.ceil(bytes.length/4)*5);
 for(let i=0,j=0;i<bytes.length;i+=4,j+=5){
  let word=i+4<=bytes.length?bytes.readUInt32BE(i):0;
  if(i+4>bytes.length)for(let k=0;k<4;k++)word=word*256+(bytes[i+k]??0);
  for(let k=4;k>=0;k--){
   out[j+k]=alphabet.charCodeAt(word%85);
   word=Math.floor(word/85);
  }
 }
 return out.toString('ascii');
}
function browserPhotoReader(){
 return `const atlasOfflinePhotoDigits=new Int16Array(127).fill(-1);
for(const [i,digit] of Array.from(${JSON.stringify(alphabet)}).entries())atlasOfflinePhotoDigits[digit.charCodeAt(0)]=i;
function atlasOfflinePhotoURL(encoded,size){
 if(!Number.isSafeInteger(size)||size<1||encoded.length!==Math.ceil(size/4)*5)throw new Error('Invalid offline photo length');
 const output=new Uint8Array(size);
 for(let i=0,j=0;i<encoded.length;i+=5,j+=4){
  let word=0;
  for(let k=0;k<5;k++){
   const digit=atlasOfflinePhotoDigits[encoded.charCodeAt(i+k)]??-1;
   if(digit<0)throw new Error('Invalid offline photo digit');
   word=word*85+digit;
  }
  if(word>0xffffffff)throw new Error('Invalid offline photo word');
  output[j]=word>>>24;
  if(j+1<size)output[j+1]=word>>>16;
  if(j+2<size)output[j+2]=word>>>8;
  if(j+3<size)output[j+3]=word;
 }
 return URL.createObjectURL(new Blob([output],{type:'image/webp'}));
}
function atlasOfflinePhoto(record,encoded,size){
 Object.defineProperty(record,'url',{configurable:true,enumerable:true,get(){
  const url=atlasOfflinePhotoURL(encoded,size);
  Object.defineProperty(record,'url',{value:url,enumerable:true});
  return url;
 }});
 return record;
}
`;
}
module.exports={packPhoto,browserPhotoReader};
