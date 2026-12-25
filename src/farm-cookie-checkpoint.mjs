// Encrypted per-profile cookie journals for FARM worker processes.
// No authentication data is ever written to a plaintext status/command file.
import {mkdirSync,writeFileSync,renameSync,readFileSync,readdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {planCookieUpdates} from './farm-2fa-recovery.mjs';
import {cookieDetails} from './farm-processes.mjs';

const UUID=/^[a-f0-9-]{36}$/;
export const COOKIE_JOURNAL_FOLDER='cookie-checkpoints';
export function cookieJournalPath(root,id){
 if(!UUID.test(id))throw Error('Invalid FARM profile identifier');
 return join(root,COOKIE_JOURNAL_FOLDER,id+'.bin');
}
function validRun(runId){if(!UUID.test(runId))throw Error('Invalid FARM run identifier');}
function safeEncryptedWrite(file,blob){
 // Atomic replacement: a crash while writing cannot destroy the previous good snapshot.
 writeFileSync(file+'.new',blob,{mode:0o600});renameSync(file+'.new',file);
}
export function readFarmCookieJournal(file,storage,runId,allowedIds){
 validRun(runId);
 const row=JSON.parse(storage.decryptString(readFileSync(file)));
 if(!row||row.version!==1||row.runId!==runId||!allowedIds.includes(row.profileId)||!Number.isFinite(row.updatedAt)||row.updatedAt<0||!Array.isArray(row.cookies)||row.cookies.length>20000)throw Error('Invalid FARM cookie checkpoint');
 if(row.cookies.some(c=>!cookieDetails(c)))throw Error('Invalid FARM cookie record');
 return row;
}
export function availableFarmCookieJournals(root,storage,runId,ids){
 const folder=join(root,COOKIE_JOURNAL_FOLDER);if(!existsSync(folder))return [];
 const result=[];
 for(const name of readdirSync(folder).filter(f=>UUID.test(f.replace(/\.bin$/,''))&&f.endsWith('.bin'))){
  try{result.push(readFarmCookieJournal(join(folder,name),storage,runId,ids));}catch{}
 }
 return result.sort((a,b)=>a.updatedAt-b.updatedAt);
}

export class FarmCookieJournal{
 constructor(root,runId,storage,{delay=250,interval=5000,onError=()=>{}}={}){
  validRun(runId);this.root=root;this.runId=runId;this.storage=storage;this.delay=delay;this.interval=interval;this.onError=onError;this.entries=new Map();
 }
 watch(id,ses){
  if(this.entries.has(id))return;
  cookieJournalPath(this.root,id);
  const entry={ses,timer:null,periodic:null,chain:Promise.resolve(),listener:null};
  const listener=()=>this.schedule(id);
  entry.listener=listener;this.entries.set(id,entry);
  ses.cookies.on('changed',listener);
  entry.periodic=setInterval(()=>{void this.flush(id).catch(error=>this.onError(id,error));},this.interval);
  entry.periodic.unref?.();
  this.schedule(id,0);
 }
 schedule(id,ms=this.delay){
  const entry=this.entries.get(id);if(!entry)return;
  clearTimeout(entry.timer);
  entry.timer=setTimeout(()=>{entry.timer=null;void this.flush(id).catch(error=>this.onError(id,error));},ms);
  entry.timer.unref?.();
 }
 async flush(id){
  const entry=this.entries.get(id);if(!entry)return;
  clearTimeout(entry.timer);entry.timer=null;
  const run=async()=>{
   const cookies=await entry.ses.cookies.get({});
   if(!Array.isArray(cookies)||cookies.some(c=>!cookieDetails(c)))throw Error('Invalid cookie snapshot');
   if(!this.storage.isEncryptionAvailable())throw Error('Cookie journal requires encrypted storage');
   const row={version:1,runId:this.runId,profileId:id,updatedAt:Date.now(),cookies};
   const blob=this.storage.encryptString(JSON.stringify(row));
   mkdirSync(join(this.root,COOKIE_JOURNAL_FOLDER),{recursive:true,mode:0o700});
   safeEncryptedWrite(cookieJournalPath(this.root,id),blob);
   return row.updatedAt;
  };
  const next=entry.chain.catch(()=>{}).then(run);entry.chain=next;
  return next;
 }
 async flushAll(){
  const states=await Promise.allSettled([...this.entries.keys()].map(id=>this.flush(id)));
  if(states.some(s=>s.status==='rejected'))throw Error('Не все сессии FARM удалось сохранить в аварийные снимки.');
 }
 stop(){
  for(const entry of this.entries.values()){
   clearTimeout(entry.timer);clearInterval(entry.periodic);
   entry.ses.cookies.removeListener('changed',entry.listener);
  }
  this.entries.clear();
 }
}

function scope(c){
 const domain=c.domain||(c.url?new URL(c.url).hostname:'');
 return String(domain).replace(/^\./,'').toLowerCase()+'\n'+c.path+'\n'+c.name;
}
function domainOf(c){return String(c.domain||(c.url?new URL(c.url).hostname:'')).replace(/^\./,'').toLowerCase();}
function domainMatches(domain,host){return domain===host||domain.endsWith('.'+host);}
function partitioned(c){return c.partitionKey!==undefined||c.partitioned===true;}
// Only high-confidence login cookies are critical. An unknown cookie may still
// matter to a website; failures are retained in the report for manual review.
export function criticalFarmCookie(c){
 const name=String(c?.name||'').toLowerCase(),domain=domainOf(c);
 if(domainMatches(domain,'facebook.com'))return name==='c_user'||name==='xs';
 if(domainMatches(domain,'instagram.com'))return name==='sessionid';
 if(['login.live.com','live.com','outlook.com','microsoft.com','microsoftonline.com'].some(host=>domainMatches(domain,host))){
  return ['estsauth','estsauthpersistent','mspauth','rpssecauth','__host-msaauth'].includes(name);
 }
 return false;
}
function safeLabel(c){return String(c?.name||'cookie').replace(/[\r\n\t]/g,' ').slice(0,64);}
// Main coordinator uses the structured outcome to distinguish an actual loss of
// a login cookie from an optional/unsupported cookie. No values are logged.
export async function importFarmCookiesDetailed(ses,incoming,{prune=true}={}){
 if(!Array.isArray(incoming)||incoming.some(c=>!cookieDetails(c)))throw Error('Неверный снимок cookies FARM.');
 const criticalErrors=[],warnings=[];
 const report=(c,message)=>{
  const label=safeLabel(c)+': '+message;
  (criticalFarmCookie(c)?criticalErrors:warnings).push(label);
 };
 const supported=incoming.filter(c=>!partitioned(c));
 for(const c of incoming.filter(partitioned))report(c,'разделённая cookie (partitionKey) не поддерживается Electron-импортом');
 const old=await ses.cookies.get({});
 const previous=new Map(old.filter(c=>!partitioned(c)).map(c=>[scope(c),c]));
 const plan=planCookieUpdates(old.filter(c=>!partitioned(c)),supported,cookieDetails);
 for(const details of plan.toSet){
  try{await ses.cookies.set(details);continue;}catch(error){
   const earlier=previous.get(scope(details));
   const message=String(error?.message||error);
   if(!earlier?.httpOnly||!/HttpOnly|EXCLUDE_OVERWRITE_HTTP_ONLY/i.test(message)){
    report(details,'не удалось установить cookie');continue;
   }
   const previousDetails=cookieDetails(earlier);
   try{
    // Changed HttpOnly values require remove-before-set in Chromium. Roll back
    // if the new value is rejected; the final readback decides severity.
    await ses.cookies.remove(previousDetails.url,earlier.name);
    await ses.cookies.set(details);
   }catch{
    try{await ses.cookies.set(previousDetails);}catch{report(details,'не удалось восстановить прежнюю cookie');}
    report(details,'защищённая cookie не обновлена');
   }
  }
 }
 let flushFailed=false;
 try{await ses.cookies.flushStore();await ses.flushStorageData();}
 catch{flushFailed=true;}
 if(flushFailed){
  if(supported.some(criticalFarmCookie))criticalErrors.push('Не удалось записать авторизационные cookies на диск');
  else warnings.push('Не удалось завершить сохранение cookies на диск');
 }
 // A successful cookies.set() does not mean Chromium retained the value.
 // Re-read after flush and compare by exact scope, never logging the value.
 try{
  const stored=new Map((await ses.cookies.get({})).filter(c=>!partitioned(c)).map(c=>[scope(c),c]));
  const now=Date.now()/1000;
  for(const c of supported){
   if(typeof c.expirationDate==='number'&&c.expirationDate<=now)continue;
   const actual=stored.get(scope(c));
   if(!actual||actual.value!==c.value)report(c,'cookie отсутствует или отличается после сохранения');
  }
 }catch{
  if(supported.some(criticalFarmCookie))criticalErrors.push('Не удалось проверить авторизационные cookies после записи');
  else warnings.push('Не удалось проверить cookies после записи');
 }
 // Delay deletion until critical authentication cookies have been verified.
 // Non-critical removal failures never hold the finished worker open.
 if(prune&&!criticalErrors.length){
  const domains=new Set(supported.map(domainOf));
  const removable=plan.toRemove.filter(c=>!criticalFarmCookie(c)&&!partitioned(c)&&domains.has(domainOf(c)));
  for(const c of removable){
   const d=cookieDetails(c);
   if(d)try{await ses.cookies.remove(d.url,c.name);}catch{report(c,'не удалось удалить устаревшую cookie');}
  }
  if(removable.length)try{await ses.cookies.flushStore();await ses.flushStorageData();}
   catch{warnings.push('Не удалось завершить удаление устаревших необязательных cookies');}
 }
 return {criticalErrors:[...new Set(criticalErrors)],warnings:[...new Set(warnings)]};
}
// Preserve the older array-returning API for existing tools and tests. FARM
// handoff itself must use importFarmCookiesDetailed instead.
export async function importFarmCookies(ses,incoming,options={}){
 const outcome=await importFarmCookiesDetailed(ses,incoming,options);
 return [...outcome.criticalErrors,...outcome.warnings];
}

// Verify AGAIN after SessionKeeper is initialized. It may restore an older
// session backup; the handoff must not acknowledge a stale authentication pair.
export async function verifyFarmCriticalCookies(ses,incoming){
 if(!Array.isArray(incoming))throw Error('Invalid FARM authentication verification input');
 const actual=new Map((await ses.cookies.get({})).filter(c=>!partitioned(c)).map(c=>[scope(c),c]));
 const now=Date.now()/1000;
 const errors=[];
 for(const c of incoming.filter(c=>criticalFarmCookie(c)&&!partitioned(c))){
  if(typeof c.expirationDate==='number'&&c.expirationDate<=now)continue;
  const saved=actual.get(scope(c));
  if(!saved||saved.value!==c.value)errors.push(safeLabel(c)+': авторизация изменилась после восстановления SessionKeeper');
 }
 return [...new Set(errors)];
}
