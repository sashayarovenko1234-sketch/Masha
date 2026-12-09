const PART_BYTES=4*1024*1024;
const MAX_PARTS=40;
const MAX_BYTES=PART_BYTES*MAX_PARTS;
const photoMarker=Buffer.from('\nconst ATLAS_PHOTOS=[');
const photoEnd=Buffer.from('];');

function slices(buffer,partBytes){
 const result=[];
 for(let i=0;i<buffer.length;i+=partBytes)result.push(buffer.subarray(i,i+partBytes));
 return result;
}

function photoSections(buffer){
 const marker=buffer.indexOf(photoMarker);
 if(marker<0||buffer.indexOf(photoMarker,marker+photoMarker.length)>=0)return null;
 const start=marker+photoMarker.length;
 // The encoded photos are on one line. The encoding itself can contain "];".
 const lineEnd=buffer.indexOf(10,start);
 const end=lineEnd-2;
 if(end<=start||!buffer.subarray(end,lineEnd).equals(photoEnd))return null;
 return [buffer.subarray(0,start),buffer.subarray(start,end),buffer.subarray(end)];
}

// Boundaries in the photo library do not move after a shell or stylesheet edit.
// Keep the original fixed-slice fallback and downloader limits for very large editions.
function splitOfflineParts(buffer,partBytes=PART_BYTES,maxParts=MAX_PARTS){
 if(!Buffer.isBuffer(buffer)||!Number.isSafeInteger(partBytes)||partBytes<=0||!Number.isSafeInteger(maxParts)||maxParts<=0)throw new TypeError('Invalid offline part input.');
 if(buffer.length>partBytes*maxParts)throw new Error('Offline atlas exceeds the tested download size.');
 const sections=photoSections(buffer);
 if(sections&&sections.reduce((n,section)=>n+Math.ceil(section.length/partBytes),0)<=maxParts){
  return sections.flatMap(section=>slices(section,partBytes));
 }
 return slices(buffer,partBytes);
}

module.exports={splitOfflineParts,PART_BYTES,MAX_PARTS,MAX_BYTES};
