import { decode, importRecipient, keep, openWish, site, stored } from './sealed-wish.eeb3e1b1ebc7.js';
import { inbox } from './inbox.eeb3e1b1ebc7.js';
let content, quiz, recipient;
let reader;
const flowers = new Map();
const cache = new Set();
let nextMailCheck=0;
let newestIssue=0;
async function collectMail() {
  if (Date.now()<nextMailCheck) return;
  nextMailCheck=Date.now()+180000;
  let last=newestIssue;
  try {
    for (let page=1; ; page++) {
      const url='https://api.github.com/repos/AnshSharma100/a-flower-for-diya/issues?state=all&sort=created&direction=desc&per_page=100&page='+page;
      const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6000)});
      if (!res.ok) return;
      const issues=await res.json();
      for (const issue of issues) {
        if (issue.number<=newestIssue) {newestIssue=last;return;}
        last=Math.max(last,issue.number);
        const code=/^Birthday flower: ([A-Za-z0-9_-]{400,12000})$/.exec(issue.body?.trim())?.[1];
        if (code) {
          try {await keep(new Blob([decode(code)]));} catch { /* Ignore malformed public submissions. */ }
        }
      }
      if (issues.length<100) {newestIssue=last;return;}
    }
  } catch { /* Local flowers remain available when GitHub is offline. */ }
}
export async function unlock(secret,pin) {
  const response=await fetch(new URL('keepsake.bin',site),{cache:'no-store'});
  if (!response.ok) throw new Error('Couldn’t load the gift. Please try again.');
  const pack=new Uint8Array(await response.arrayBuffer());
  const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret+':'+pin),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:pack.slice(0,16),iterations:310000},raw,{name:'AES-GCM',length:256},false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:pack.slice(16,28)},key,pack.slice(28));
  const bundle=JSON.parse(new TextDecoder().decode(plain));
  recipient=await importRecipient(bundle.recipient,true);
  reader=bundle.deliveryReadKey;
  const urls=new Map(Object.entries(bundle.media).map(([path,media])=>[path,URL.createObjectURL(new Blob([decode(media.data)],{type:media.type}))]));
  content=bundle.content;
  quiz=bundle.quiz;
  for (const photo of [...content.photos,...content.wheelPhotos]) photo.src=urls.get(photo.src)||photo.src;
  for (const q of quiz.questions) {
    q.proof.image=urls.get(q.proof.image);
    if (q.proof.video) q.proof.video=urls.get(q.proof.video);
  }
  return bundle.markup;
}
export async function giftData(path) {
  if (path==='/api/content') return content;
  if (path==='/api/quiz') return quiz;
  if (path!=='/api/wishes') throw new Error('Unknown part of the gift.');
  // Preserve notes previously delivered with the old share option.
  void collectMail();
  for (const id of await stored().catch(()=>[])) {
    if (cache.has(id)) continue;
    try {
      const blob=await stored(id);
      const wish=await openWish(blob,recipient);
      const old=flowers.get(wish.id);
      if(!old?.video || wish.video) {
        if(old?.video)URL.revokeObjectURL(old.video);
        flowers.set(wish.id,wish);
      }
    } catch { /* A file for another gift cannot open in this field. */ }
    cache.add(id);
  }
  const headers={Authorization:'Bearer '+reader};
  let notice='';
  try {
    const response=await inbox('/v1/wishes',{headers});
    const {ids}=await response.json();
    const missing=ids.filter(id=>!flowers.has(id) && /^[a-f0-9-]{36}$/.test(id));
    for(let i=0; i<missing.length; i+=4) {
      const results=await Promise.allSettled(missing.slice(i,i+4).map(async id=>{
        const reply=await inbox('/v1/wishes/'+id+'?summary=1',{headers});
        const blob=await reply.blob();
        const wish=await openWish(blob,recipient);
        if(wish.id!==id)throw new Error('Wish identity mismatch.');
        flowers.set(id,wish);
        await keep(blob).then(key=>cache.add(key)).catch(()=>{});
      }));
      if(results.some(result=>result.status==='rejected'))notice='Some wishes are still loading. Trying again shortly.';
    }
  } catch {
    notice=flowers.size ? 'Showing saved wishes. Checking for new ones when the inbox reconnects.' : 'The birthday inbox is offline. Trying again shortly.';
  }
  const status=document.querySelector('#inbox-status');
  if(status){status.textContent=notice;status.hidden=!notice;}
  return [...flowers.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
const videoTasks=new Map();
export async function loadVideo(id) {
  if(flowers.get(id)?.video)return flowers.get(id).video;
  if(!videoTasks.has(id))videoTasks.set(id,(async()=>{
    const response=await inbox('/v1/wishes/'+id,{headers:{Authorization:'Bearer '+reader}});
    const blob=await response.blob();
    const wish=await openWish(blob,recipient);
    if(wish.id!==id || !wish.video)throw new Error('Couldn’t open this video.');
    flowers.set(id,wish);await keep(blob).then(key=>cache.add(key)).catch(()=>{});
    return wish.video;
  })().finally(()=>videoTasks.delete(id)));
  return videoTasks.get(id);
}
export function bindImport() {
  const input=document.querySelector('#import-flower');
  const result=document.querySelector('#import-status');
  input.addEventListener('change',async()=>{
    const file=input.files[0]; if (!file) return;
    try {
      const wish=await openWish(file,recipient);
      if (wish.video) URL.revokeObjectURL(wish.video);
      await keep(file);
      result.textContent='A flower from '+wish.name+' is in your field.';
      document.dispatchEvent(new Event('visibilitychange'));
    } catch { result.textContent='This file couldn’t be opened in your gift.'; }
    input.value='';
  });
}
