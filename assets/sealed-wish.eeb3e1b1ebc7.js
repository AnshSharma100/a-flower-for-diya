const utf8 = new TextEncoder();
const databaseName = 'birthday-flowers:' + new URL('../', import.meta.url).pathname;
export const limit = 24 * 1024 * 1024 + 8192;
export const site = new URL('../', import.meta.url);
export function encode(bytes) {
  let raw = '';
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(raw).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export function decode(text) {
  return Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')), c => c.charCodeAt(0));
}
const rsa = {name:'RSA-OAEP', hash:'SHA-256'};
const aes = {name:'AES-GCM', length:256};
export function importRecipient(jwk, privatePart) {
  return crypto.subtle.importKey('jwk', jwk, rsa, false, [privatePart ? 'unwrapKey' : 'wrapKey']);
}
export async function seal(form) {
  const video = form.get('video');
  const name = String(form.get('name') || '').trim() || 'A friend';
  const message = String(form.get('message') || '').trim();
  const bytes = video?.size ? new Uint8Array(await video.arrayBuffer()) : new Uint8Array();
  const id = crypto.randomUUID();
  const type = video?.type || (video?.name?.toLowerCase().endsWith('.mov') ? 'video/quicktime' : video?.name?.toLowerCase().endsWith('.webm') ? 'video/webm' : 'video/mp4');
  const res = await fetch(new URL('recipient.json',site));
  if (!res.ok) throw new Error('Couldn’t open Diya’s address. Try again.');
  const recipient = await importRecipient(await res.json(), false);
  return packWish({id,name,message,date:new Date().toISOString(),type},bytes,recipient);
}
export async function packWish(wish, bytes, recipient) {
  const metadata = utf8.encode(JSON.stringify(wish));
  const plain = new Uint8Array(4 + metadata.length + bytes.length);
  if (plain.length > limit - 300) throw new Error('Choose a smaller video.');
  new DataView(plain.buffer).setUint32(0, metadata.length);
  plain.set(metadata,4);
  plain.set(bytes,4+metadata.length);
  const key = await crypto.subtle.generateKey(aes, true, ['encrypt']);
  const wrapped = await crypto.subtle.wrapKey('raw',key,recipient,'RSA-OAEP');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({name:'AES-GCM',iv}, key, plain);
  return new Blob(['BWF1',wrapped,iv,cipher], {type:'application/octet-stream'});
}
export async function unpackWish(blob, recipient) {
  if (!blob || blob.size > limit || blob.size < 310) throw new Error('Choose a birthday wish file.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0,4)) !== 'BWF1') throw new Error('Choose a birthday wish file.');
  const key = await crypto.subtle.unwrapKey('raw',bytes.subarray(4,260),recipient,'RSA-OAEP',aes,false,['decrypt']);
  const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(260,272)},key,bytes.subarray(272));
  const size = new DataView(plain).getUint32(0);
  if (size > 6144 || size > plain.byteLength-4) throw new Error('Invalid wish.');
  const {id,name,message,date,type,hasVideo} = JSON.parse(new TextDecoder().decode(new Uint8Array(plain,4,size)));
  if (typeof id!=='string' || !/^[a-f0-9-]{36}$/.test(id) || typeof name!=='string' || name.length>60 ||
      typeof message!=='string' || message.length>600 || !Number.isFinite(Date.parse(date))) throw new Error('Invalid wish.');
  const wish = {id,name,message,date:new Date(date).toISOString()};
  const videoBytes = new Uint8Array(plain,4+size);
  if (hasVideo===true && !videoBytes.length) wish.remoteVideo=true;
  if ((!message.trim() && !videoBytes.length && !wish.remoteVideo) || videoBytes.length>24*1024*1024 ||
      (videoBytes.length && !/^video\/(mp4|webm|quicktime)(;.*)?$/i.test(type))) throw new Error('Invalid wish.');
  return {wish,bytes:videoBytes,type};
}
export async function openWish(blob, recipient) {
  const {wish,bytes,type}=await unpackWish(blob,recipient);
  if (bytes.length) wish.video=URL.createObjectURL(new Blob([bytes],{type}));
  return wish;
}
let database;
function db() {
  if (!database) database = new Promise((resolve,reject) => {
    const request = indexedDB.open(databaseName,1);
    request.onupgradeneeded = () => request.result.createObjectStore('flowers');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = undefined; reject(request.error); };
  });
  return database;
}
export async function keep(blob) {
  if (blob.size>limit || (await blob.slice(0,4).text())!=='BWF1') throw new Error('This file is not a birthday wish.');
  const id = encode(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())));
  const store = await db();
  await new Promise((resolve,reject)=>{
    const tx=store.transaction('flowers','readwrite');
    tx.objectStore('flowers').put(blob,id);
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(tx.error);
  });
  return id;
}
export async function stored(id) {
  const store=await db();
  return new Promise((resolve,reject)=>{
    const table=store.transaction('flowers').objectStore('flowers');
    const request=id ? table.get(id) : table.getAllKeys();
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
