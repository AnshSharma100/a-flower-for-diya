import { site } from './sealed-wish.js?v=direct1';

// The story URL stays fixed when the PC reconnects with a different tunnel address.
const directory='https://raw.githubusercontent.com/AnshSharma100/a-flower-for-diya/receiver-address/receiver.json';
let address;
let lookedUp=0;
let discovery;
async function lookup(force) {
  if(!force && address && Date.now()-lookedUp<180000) return address;
  if(discovery) return discovery;
  discovery=(async()=>{
    for(const source of [directory,new URL('receiver.json',site)]) {
      try {
        const url=new URL(source);
        url.searchParams.set('v',String(Math.floor(Date.now()/15000)));
        const response=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000)});
        if(!response.ok)continue;
        const next=(await response.json()).url;
        if(!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(next))continue;
        address=next;lookedUp=Date.now();return next;
      }catch{/* Try the published backup if the directory is unavailable. */}
    }
    if(address)return address;
    throw new Error('The birthday inbox is temporarily offline.');
  })();
  try{return await discovery;}finally{discovery=undefined;}
}
export async function inbox(path,options={}) {
  let attempted;
  for(let round=0;round<2;round++) {
    const host=await lookup(Boolean(round));
    if(round&&host===attempted)break;
    attempted=host;
    try {
      const response=await fetch(host+path,{...options,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
        signal:AbortSignal.timeout(options.method==='POST'?120000:30000)});
      if(response.ok)return response;
      if(response.status>=400 && response.status<500 && ![408,429].includes(response.status)){
        const error=new Error((await response.json().catch(()=>({}))).error||'This wish could not be sent.');
        error.permanent=true;throw error;
      }
    }catch(error){if(error.permanent)throw error;}
  }
  throw new Error('The birthday inbox is temporarily offline.');
}
