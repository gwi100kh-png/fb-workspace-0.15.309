import {randomUUID} from 'node:crypto';
import {validConfig,MAX_PROFILES} from './policy.mjs';

export const MAX_TRANSFER_BYTES=64*1024*1024;
const failure=()=>Error('Некорректный файл переноса профилей.');
export function cookieDetails(c){
 if(!c||typeof c.domain!=='string'||typeof c.name!=='string'||typeof c.value!=='string'||typeof c.path!=='string'||!c.path.startsWith('/')||c.partitionKey!==undefined)throw failure();
 const host=c.domain.replace(/^\./,'');
 const url=new URL(`${c.secure?'https':'http'}://${host}`);
 if(url.hostname!==host||url.username||url.password||url.port||url.pathname!=='/')throw failure();
 if(c.expirationDate!==undefined&&(!Number.isFinite(c.expirationDate)||c.expirationDate<0))throw failure();
 if(c.sameSite!==undefined&&!['unspecified','no_restriction','lax','strict'].includes(c.sameSite))throw failure();
 const out={url:url.origin+c.path,name:c.name,value:c.value,path:c.path,secure:!!c.secure,httpOnly:!!c.httpOnly,sameSite:c.sameSite||'unspecified'};
 if(!c.hostOnly)out.domain=c.domain;
 if(!c.session&&c.expirationDate!==undefined)out.expirationDate=c.expirationDate;
 return out;
}
export function exportEntry(profile,cookies,decrypt){
 const p=structuredClone(profile);
 delete p.proxyPresetId;delete p.proxyCheck;
 if(p.proxy){p.proxy={server:p.proxy.server,username:p.proxy.username,password:p.proxy.passwordEncrypted?decrypt(p.proxy.passwordEncrypted):''};}
 cookies.forEach(cookieDetails); // Never silently drop unsupported cookies.
 return {profile:p,cookies};
}
export function parseTransfer(text,encrypt,existingCount=0){
 if(Buffer.byteLength(text)>MAX_TRANSFER_BYTES)throw failure();
 const data=JSON.parse(text);
 if(data?.format!=='fb-workspace-profiles'||data.version!==1||!Array.isArray(data.profiles)||!data.profiles.length||data.profiles.length+existingCount>MAX_PROFILES)throw failure();
 return data.profiles.map(entry=>{
  if(!entry||!entry.profile||!Array.isArray(entry.cookies)||entry.cookies.length>30000)throw failure();
  const source=entry.profile,p={};
  for(const key of ['name','geo','gender','note','group','color','fingerprint','useFingerprint','login','password','accountData','createdAt'])if(source[key]!==undefined)p[key]=source[key];
  for(const key of ['login','password','accountData'])if(p[key]!==undefined&&(typeof p[key]!=='string'||p[key].length>1000000))throw failure();
  p.id=randomUUID();
  if(source.proxy){
   const proxy=source.proxy;
   if(typeof proxy.password!=='string'||proxy.password.length>10000||proxy.passwordEncrypted!==undefined)throw failure();
   p.proxy={server:proxy.server,username:proxy.username};
   if(proxy.password)p.proxy.passwordEncrypted=encrypt(proxy.password);
  }
  if(source.tabs!==undefined){
   if(!Array.isArray(source.tabs)||source.tabs.length>1000)throw failure();
   p.tabs=source.tabs.map(t=>{const id=randomUUID();if(t.id===source.selectedTab)p.selectedTab=id;return {id,url:t.url,title:t.title,pinned:t.pinned,...(typeof t.mobile==='boolean'?{mobile:t.mobile}:{})};});
  }
  if(!validConfig({version:1,profiles:[p],active:null}))throw failure();
  const cookies=entry.cookies.map(cookieDetails).filter(c=>c.expirationDate===undefined||c.expirationDate>Date.now()/1000);
  return {profile:p,cookies};
 });
}

// Commit only after every new isolated session is ready; failures never remove existing profiles.
export async function installTransfer(entries,{sessionFor,start,flush,forget,commit}){
 const touched=[];
 try{
  for(const entry of entries){
   const id=entry.profile.id,ses=sessionFor(id);touched.push(id);
   for(const cookie of entry.cookies)await ses.cookies.set(cookie);
   await ses.cookies.flushStore();await start(id,ses);await flush(id);
  }
  await commit(entries.map(e=>e.profile));
 }catch(error){
  for(const id of touched){await forget(id).catch(()=>{});await sessionFor(id).clearData().catch(()=>{});}
  throw error;
 }
}
