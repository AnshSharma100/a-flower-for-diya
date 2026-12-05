import { decode, keep, seal, site } from './sealed-wish.js?v=reconnect2';
import { inbox } from './inbox.js?v=reconnect2';

// Notes shared before one-tap delivery still open from their original links.
const incoming=new URLSearchParams(location.hash.slice(1)).get('flower');
if(incoming){
  const box=document.querySelector('.guest-card');
  document.querySelector('.guest-copy h1').textContent='A flower for Diya.';
  document.querySelector('.guest-copy p').textContent='Open your private gift in this browser to see it bloom.';
  const result=document.createElement('p');
  box.replaceChildren(result);
  try {
    if(incoming.length>12000)throw new Error();
    await keep(new Blob([decode(incoming)]));
    result.textContent='Your flower is saved in this browser.';
    history.replaceState(null,'',location.pathname);
  }catch{result.textContent='Couldn’t save this flower. Try opening the full link in your usual browser.';}
}

let database;
function outbox() {
  if(!database)database=new Promise((resolve,reject)=>{
    const req=indexedDB.open('birthday-outbox:'+site.pathname,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('pending');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>{database=undefined;reject(req.error);};
  });
  return database;
}
async function operation(mode,act) {
  const db=await outbox();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('pending',mode);
    const req=act(tx.objectStore('pending'));
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error||req.error);
  });
}
const pendingSends=new Map();
const discard=id=>operation('readwrite',store=>store.delete(id));
function transmit(id,blob,persisted) {
  if(pendingSends.has(id))return pendingSends.get(id);
  const attempt=(async()=>{
    try{
      const response=await inbox('/v1/wishes',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:blob});
      if((await response.json()).saved!==true)throw new Error('The birthday inbox hasn’t confirmed delivery yet.');
    }catch(error){
      if(error.permanent&&persisted)await discard(id);
      throw error;
    }
    if(persisted)await discard(id).catch(()=>{}); // A later retry returns the same receipt.
  })().finally(()=>pendingSends.delete(id));
  pendingSends.set(id,attempt);return attempt;
}
function outcome(queued) {
  const box=document.querySelector('#wish-sent');
  if(!box)return;
  box.querySelector('h2').textContent=queued?'Wish waiting.':'Wish sent.';
  box.querySelector('p').textContent=queued?'Your wish is saved on this device. Keep this page open or revisit it to finish sending automatically.':'There’s a flower for your wish in Diya’s field.';
}
let lastWish;
export async function sendWish(form) {
  if(form.get('website'))throw new Error('Please use the birthday form.');
  const blob=await seal(form);
  const id=crypto.randomUUID();
  let persisted=false;
  try{await operation('readwrite',store=>store.add(blob,id));persisted=true;}catch{/* Try immediate delivery when storage is full or disabled. */}
  lastWish=id;
  try {await transmit(id,blob,persisted);outcome(false);}
  catch(error){if(!persisted||error.permanent)throw error;outcome(true);}
}
let flushing=false;
async function retryQueued() {
  if(flushing||incoming||!navigator.onLine)return;
  flushing=true;
  try{
    const ids=await operation('readonly',s=>s.getAllKeys());
    for(const id of ids) {
      const blob=await operation('readonly',s=>s.get(id));
      if(!blob)continue;
      try {
        await transmit(id,blob,true);
        if(id===lastWish)outcome(false);
        else if(!lastWish)notice('Your saved birthday wish has been delivered.');
      }catch(error){
        if(error.permanent){notice(error.message);continue;}
        if(!lastWish)notice('Your saved wish is waiting to send. This page will retry automatically.');
        break;
      }
    }
  }catch{/* This browser may not support local storage. */}finally{flushing=false;}
}
function notice(text) {
  const status=document.querySelector('#wish-error');
  if(status){status.hidden=false;status.textContent=text;}
}
if(!incoming){
  retryQueued();
  window.addEventListener('online',retryQueued);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)retryQueued();});
  setInterval(retryQueued,30000);
}
