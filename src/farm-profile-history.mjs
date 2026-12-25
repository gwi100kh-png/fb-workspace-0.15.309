// Persistent FARM processing is keyed by profile ID, not by the active window.
// Tokens, passwords and cookies are never stored in plaintext. The Electron
// layer encrypts this complete history, including inote URLs (the notes contain
// authentication details), with macOS Keychain before writing it to disk.
export const FARM_HISTORY_LIMIT=160;
export const FARM_INOTE_LIMIT=50;
const MAX_MESSAGE=700;
const emailPattern=/^[a-z0-9._%+\-]{1,64}@[a-z0-9.\-]{1,190}\.[a-z]{2,30}$/i;
const text=v=>typeof v==='string'?v:'';
export function validRecoveryEmail(value){
 const email=text(value).trim();return email.length<=254&&emailPattern.test(email)?email:'';
}
// Exact origin and token-only path; no redirects, query strings or fragments.
export function validInoteUrl(value){
 const url=text(value).trim();
 return /^https:\/\/inote\.net\/[A-Za-z0-9]{1,128}$/.test(url)||/^https:\/\/rentry\.co\/[A-Za-z0-9]{1,128}$/.test(url)?url:'';
}
export function createFarmInoteLink(profileId,runId,url,at=Date.now()){
 const cleanUrl=validInoteUrl(url);
 if(!text(profileId)||!text(runId)||runId.length>120||!cleanUrl)throw Error('Некорректная ссылка inote.');
 return {id:runId+':inote:'+cleanUrl,url:cleanUrl,runId,at:Number.isFinite(at)?Math.max(0,Math.floor(at)):Date.now()};
}
export function normalizeFarmHistory(value){
 const source=value&&typeof value==='object'?value:{};
 const entries=Array.isArray(source.entries)?source.entries:[];
 const seen=new Set();const clean=[];
 for(const item of entries){
  if(!item||typeof item!=='object')continue;
  const id=text(item.id).slice(0,160),kind=text(item.kind).slice(0,35),message=text(item.message).slice(0,MAX_MESSAGE);
  if(!id||!kind||!message||seen.has(id))continue;
  seen.add(id);clean.push({id,kind,message,at:Number.isFinite(item.at)?Math.max(0,Math.floor(item.at)):0});
 }
 clean.sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
 const inoteSeen=new Set();const inoteLinks=[];
 for(const item of Array.isArray(source.inoteLinks)?source.inoteLinks:[]){
  if(!item||typeof item!=='object')continue;
  const url=validInoteUrl(item.url),runId=text(item.runId).slice(0,120);
  const id=text(item.id).slice(0,300);
  if(!id||!url||!runId||inoteSeen.has(id))continue;
  inoteSeen.add(id);
  inoteLinks.push({id,url,runId,at:Number.isFinite(item.at)?Math.max(0,Math.floor(item.at)):0});
 }
 inoteLinks.sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
 return {recoveryEmail:validRecoveryEmail(source.recoveryEmail),entries:clean.slice(-FARM_HISTORY_LIMIT),inoteLinks:inoteLinks.slice(-FARM_INOTE_LIMIT)};
}
export function mergeFarmHistory(current,incoming){
 const left=normalizeFarmHistory(current),right=normalizeFarmHistory(incoming);
 // Never lose known recovery addresses or inote links when a later task does
 // not perform either action; imported worker results are idempotent.
 return normalizeFarmHistory({recoveryEmail:right.recoveryEmail||left.recoveryEmail,entries:[...left.entries,...right.entries],inoteLinks:[...left.inoteLinks,...right.inoteLinks]});
}
// Legacy utility for browsing historical links (not used by latest-run FARM summary).
export function recentFarmInoteLinks(histories,profiles,limit=80){
 const names=new Map((Array.isArray(profiles)?profiles:[]).map(p=>[p.id,p.name]));
 const rows=[];
 for(const [profileId,history] of histories){
  if(!names.has(profileId))continue;
  for(const link of Array.isArray(history?.inoteLinks)?history.inoteLinks:[]){
   if(validInoteUrl(link.url))rows.push({...link,profileId,name:names.get(profileId)});
  }
 }
 rows.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
 return rows.slice(0,Math.max(0,Math.min(limit,200)));
}
export function validateFarmInoteCheckpoint(checkpoint,runId,allowedIds){
 if(!checkpoint||checkpoint.version!==1||checkpoint.runId!==runId||!Array.isArray(checkpoint.notes)||checkpoint.notes.length>2000)throw Error('Некорректный результат inote потока.');
 const allowed=new Set(allowedIds),out=[],seen=new Set();
 for(const item of checkpoint.notes){
  if(!allowed.has(item?.profileId)||item.runId!==runId)throw Error('Чужой профиль в результате inote.');
  const note=createFarmInoteLink(item.profileId,runId,item.url,item.at);
  if(item.id!==note.id)throw Error('Неверный идентификатор ссылки inote.');
  const unique=item.profileId+'|'+note.id;
  if(!seen.has(unique)){seen.add(unique);out.push({profileId:item.profileId,...note});}
 }
 return out;
}
// Queue and automation runner messages are different parts of the Processing
// display. Both are attributed to the profile before exporting a worker.
export function collectFarmProcessing(profileId,runId,queueLog=[],runnerLog=[]){
 const entries=[];
 for(const e of queueLog){
  if(e?.profileId!==profileId||!Number.isSafeInteger(e.id))continue;
  entries.push({id:runId+':queue:'+e.id,kind:'FARM',message:text(e.message),at:e.at||0});
 }
 for(const e of runnerLog){
  if(!Number.isSafeInteger(e?.id))continue;
  entries.push({id:runId+':step:'+e.id,kind:text(e.kind)||'FARM',message:text(e.message),at:e.at||0});
 }
 return normalizeFarmHistory({entries});
}
