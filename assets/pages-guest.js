import { decode, encode, keep, seal, site } from './sealed-wish.js';
let previousFileUrl;
const incoming=new URLSearchParams(location.hash.slice(1)).get('flower');
if (incoming) {
  const box=document.querySelector('.guest-card');
  document.querySelector('.guest-copy h1').textContent='A flower for Diya.';
  document.querySelector('.guest-copy p').textContent='Open your private gift in this browser to see it bloom.';
  const status=document.createElement('p');
  box.replaceChildren(status);
  try {
    if (incoming.length>12000) throw new Error();
    await keep(new Blob([decode(incoming)]));
    status.textContent='Your flower is saved in this browser.';
    history.replaceState(null,'',location.pathname);
  } catch {status.textContent='Couldn’t save this flower. Try opening the full link in your usual browser.';}
}
export async function prepareDelivery(form) {
  const blob=await seal(form);
  const file=new File([blob],'birthday-wish.flower',{type:'application/octet-stream'});
  const video=Boolean(form.get('video')?.size);
  const follow=document.querySelector('#wish-delivery');
  follow.replaceChildren();
  const info=document.querySelector('#wish-sent p');
  info.textContent=video ? 'Send this sealed file to Diya. She can open it in her flower field.' : 'Send this private link to Diya. Opening it adds your flower to her field.';
  const url=new URL('wish/',site);
  if (!video) url.hash='flower='+encode(new Uint8Array(await blob.arrayBuffer()));
  const share=document.createElement('button'); share.className='button primary'; share.type='button';
  if (video) {
    if (previousFileUrl) URL.revokeObjectURL(previousFileUrl);
    previousFileUrl=URL.createObjectURL(file);
    const save=document.createElement('a'); save.href=previousFileUrl; save.download=file.name; save.className='soft-button'; save.textContent='Save wish file'; follow.append(save);
  } else {
    const copy=document.createElement('button'); copy.className='soft-button'; copy.type='button'; copy.textContent='Copy wish link';
    copy.onclick=async()=>{try {await navigator.clipboard.writeText(url.href); copy.textContent='Link copied';} catch {window.prompt('Copy your private wish link',url.href);} };
    follow.append(copy);
    const post=document.createElement('a');
    const issue=new URL('https://github.com/AnshSharma100/a-flower-for-diya/issues/new');
    issue.searchParams.set('title','A sealed birthday flower');
    issue.searchParams.set('body','Birthday flower: '+url.hash.slice('#flower='.length));
    post.href=issue.href; post.className='ink-link'; post.target='_blank'; post.rel='noopener noreferrer';
    post.textContent='Deliver with GitHub';
    follow.append(post);
    const hint=document.createElement('small'); hint.className='field-help';
    hint.textContent='Have GitHub? Submit the prefilled issue to deliver it to the field. Your GitHub username is public. The note stays encrypted.';
    follow.append(hint);
  }
  const payload=video?{files:[file]}:{url:url.href,title:'A birthday flower for Diya'};
  if (navigator.share && (!video || navigator.canShare?.(payload))) {
    share.textContent=video?'Share wish file':'Share wish link';
    share.onclick=async()=>{try{await navigator.share(payload);}catch{/* Share can be dismissed. */}};
    follow.prepend(share);
  }
}
