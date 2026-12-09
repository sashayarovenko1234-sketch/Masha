/* Hosted download page only. The saved atlas does not use this script or the network. */
(() => {
 const manifest=JSON.parse(document.getElementById('offlineParts').textContent);
 const status=document.getElementById('transferStatus'),progress=document.getElementById('transferProgress');
 const start=document.getElementById('transferStart'),cancel=document.getElementById('transferCancel'),save=document.getElementById('transferSave');
 let active=null,blobURL='';
 const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
 function clearSave(){if(blobURL)URL.revokeObjectURL(blobURL);blobURL='';save.hidden=true;save.removeAttribute('href');}
 async function fetchPart(part,signal){
  if(!/^[a-f0-9]{64}$/.test(part.sha)||!Number.isSafeInteger(part.bytes)||part.bytes<=0||part.bytes>4194304)throw Error('Invalid part metadata');
  const response=await fetch('./offline-parts/'+part.sha+'.part',{credentials:'omit',signal});
  if(!response.ok)throw Error('Missing atlas part');
  const buffer=await response.arrayBuffer();
  if(buffer.byteLength!==part.bytes||hex(await crypto.subtle.digest('SHA-256',buffer))!==part.sha)throw Error('Damaged atlas part');
  return buffer;
 }
 async function collect(){
  if(active)return;
  clearSave();
  if(!globalThis.crypto?.subtle||!Array.isArray(manifest.parts)||!manifest.parts.length||manifest.parts.length>40||
     !Number.isSafeInteger(manifest.bytes)||manifest.bytes<=0||manifest.bytes>167772160||manifest.parts.reduce((n,p)=>n+p.bytes,0)!==manifest.bytes){
   status.textContent='This download cannot be prepared here. Open this page in a current browser over HTTPS.';return;
  }
  const controller=active=new AbortController();
  const buffers=new Array(manifest.parts.length);
  let next=0,done=0;
  progress.hidden=false;progress.max=manifest.bytes;progress.value=0;
  start.disabled=true;cancel.hidden=false;cancel.focus();status.textContent='Downloading and checking the atlas…';
  try{
   async function worker(){
    while(!controller.signal.aborted&&next<buffers.length){
     const idx=next++;
     const buffer=await fetchPart(manifest.parts[idx],controller.signal);
     if(controller.signal.aborted)return;
     buffers[idx]=buffer;done+=buffer.byteLength;
     progress.value=done;
     status.textContent=Math.floor(100*done/manifest.bytes)+'% checked';
    }
   }
   await Promise.all(Array.from({length:Math.min(3,buffers.length)},()=>worker()));
   if(controller.signal.aborted)return;
   if(done!==manifest.bytes)throw Error('Incomplete atlas');
   blobURL=URL.createObjectURL(new Blob(buffers,{type:'text/html;charset=utf-8'}));
   save.href=blobURL;save.hidden=false;save.focus();
   status.textContent='Ready. Save the single HTML file, then open it in a browser to use it offline.';
  }catch{
   if(!controller.signal.aborted)status.textContent='The download could not be verified. Reload this page and try again. No incomplete file was saved.';
   controller.abort();
  }finally{
   active=null;start.disabled=false;cancel.hidden=true;
   if(save.hidden){progress.hidden=true;start.focus();}
  }
 }
 start.addEventListener('click',collect);
 cancel.addEventListener('click',()=>{active?.abort();status.textContent='Download cancelled.';});
 window.addEventListener('pagehide',event=>{if(!event.persisted){active?.abort();clearSave();}});
})();
