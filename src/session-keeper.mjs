import {mkdirSync,readFileSync,writeFileSync,renameSync,rmSync} from 'node:fs';
import {join} from 'node:path';

const key=c=>`${c.domain}\n${c.path}\n${c.name}`;
const message='Не удалось сохранить или восстановить сессию профиля. Проверь доступ к защищённому хранилищу и свободное место.';

// Persistent cookies remain Chromium's responsibility. Only cookies without an
// expiry are saved here, encrypted with the OS-backed safeStorage service.
export class SessionKeeper{
 constructor(directory,storage,report=(_id,_message)=>{}){this.directory=directory;this.storage=storage;this.report=report;this.entries=new Map();}
 file(id){if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Некорректный профиль.');return join(this.directory,id+'.bin');}
 protection(){if(!this.storage.isEncryptionAvailable()||(process.platform==='linux'&&this.storage.getSelectedStorageBackend()==='basic_text'))throw Error(message);}
 start(id,ses){
  const previous=this.entries.get(id);if(previous&&!previous.failed)return previous.ready;
  const entry={ses,disabled:false,timer:null,chain:Promise.resolve(),ready:null,listener:null,restored:!!previous?.restored,failed:false};this.entries.set(id,entry);
  entry.ready=(async()=>{
   try{
    if(previous?.failed)await previous.chain.catch(()=>{});
    if(!entry.restored){
    let sealed;
    try{sealed=readFileSync(this.file(id));}catch(e){if(e.code!=='ENOENT')throw e;}
    if(sealed){
     this.protection();const data=JSON.parse(this.storage.decryptString(sealed));
     if(data.version!==1||!Array.isArray(data.cookies))throw Error(message);
     const existing=new Set((await ses.cookies.get({})).map(key));
     for(const cookie of data.cookies){
      if(entry.disabled)return;
      if(!existing.has(key(cookie)))await ses.cookies.set(this.details(cookie));
     }
    }
    entry.restored=true;
    }
    if(entry.disabled)return;
    entry.listener=()=>{
     if(entry.disabled)return;
     clearTimeout(entry.timer);
     entry.timer=setTimeout(()=>{entry.timer=null;void this.save(id,entry).catch(()=>{});},150);
    };
    ses.cookies.on('changed',entry.listener);
    await this.save(id,entry);
   }catch{this.report(id,message);throw Error(message);}
  })();
  void entry.ready.catch(()=>{
   entry.failed=true;entry.disabled=true;clearTimeout(entry.timer);entry.timer=null;
   if(entry.listener)ses.cookies.removeListener('changed',entry.listener);
  });
  return entry.ready;
 }
 details(cookie){
  if(!cookie||typeof cookie.domain!=='string'||typeof cookie.name!=='string'||typeof cookie.value!=='string'||typeof cookie.path!=='string'||!cookie.path.startsWith('/')||cookie.expirationDate!==undefined||cookie.partitionKey!==undefined)throw Error(message);
  const host=cookie.domain.replace(/^\./,'');
  const url=new URL(`${cookie.secure?'https':'http'}://${host}`);
  if(url.hostname!==host||url.username||url.password)throw Error(message);
  const result={url:url.origin+cookie.path,name:cookie.name,value:cookie.value,path:cookie.path,secure:!!cookie.secure,httpOnly:!!cookie.httpOnly,sameSite:cookie.sameSite||'unspecified'};
  if(!cookie.hostOnly)result.domain=cookie.domain;
  return result;
 }
 save(id,entry){
  const run=async()=>{
   if(entry.disabled)return;
   const cookies=(await entry.ses.cookies.get({session:true})).filter(c=>c.session&&c.partitionKey===undefined);
   if(entry.disabled)return;
   const path=this.file(id);
   if(cookies.length){
    this.protection();
    const sealed=this.storage.encryptString(JSON.stringify({version:1,cookies}));
    mkdirSync(this.directory,{recursive:true,mode:0o700});
    writeFileSync(path+'.tmp',sealed,{mode:0o600});renameSync(path+'.tmp',path);
   }else{rmSync(path,{force:true});rmSync(path+'.tmp',{force:true});}
   await entry.ses.cookies.flushStore();this.report(id,'');
  };
  const pending=entry.chain.catch(()=>{}).then(run);
  entry.chain=pending;
  return pending.catch(()=>{this.report(id,message);throw Error(message);});
 }
 async flush(id){
  const entry=this.entries.get(id);if(!entry)return;
  await entry.ready;
  clearTimeout(entry.timer);entry.timer=null;
  await this.save(id,entry);
 }
 async forget(id){
  const entry=this.entries.get(id);
  if(entry){
   entry.disabled=true;clearTimeout(entry.timer);
   if(entry.listener)entry.ses.cookies.removeListener('changed',entry.listener);
   await entry.ready.catch(()=>{});await entry.chain.catch(()=>{});
  }
  rmSync(this.file(id),{force:true});rmSync(this.file(id)+'.tmp',{force:true});
  this.entries.delete(id);this.report(id,'');
 }
}
