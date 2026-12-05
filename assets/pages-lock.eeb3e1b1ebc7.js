import { unlock, bindImport, giftData, loadVideo } from './pages-gift.eeb3e1b1ebc7.js';
import { site } from './sealed-wish.eeb3e1b1ebc7.js';
const keyName='gift-link:'+site.pathname;
const match=new URLSearchParams(location.hash.slice(1)).get('k');
let secret=match;
try {
  if (match) sessionStorage.setItem(keyName,match);
  else secret=sessionStorage.getItem(keyName);
} catch { /* The original gift link still works without session storage. */ }
const form=document.querySelector('#unlock-form');
const error=document.querySelector('#unlock-error');
if (!secret) {
  error.hidden=false;
  error.textContent='Open the private gift link Ansh sent you.';
}
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if (!secret) return;
  const submit=form.querySelector('button');
  submit.disabled=true;
  let markup;
  try {
    markup=await unlock(secret,form.elements.pin.value);
  } catch {
    error.textContent='Couldn’t open the keepsake. Check your gift link and passcode.';
    error.hidden=false; submit.disabled=false; return;
  }
  const gift=new DOMParser().parseFromString(markup,'text/html');
  document.body.replaceChildren(...gift.body.childNodes);
  document.body.className='gift-page';
  document.title=document.querySelector('h1').textContent;
  try { if (sessionStorage.getItem(keyName)) history.replaceState(null,'',location.pathname); } catch {}
  bindImport();
  const { startGift } = await import('./gift.eeb3e1b1ebc7.js');
  await startGift(giftData, loadVideo);
});
