// FARM multi-process coordination. No Electron imports: exercised by node:test.
import {readFileSync,writeFileSync,renameSync,mkdirSync,readdirSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
export const FARM_CONCURRENCY_CHOICES=Object.freeze([1,2,3,5,10]);
export const FARM_WORKER_LIMIT=FARM_CONCURRENCY_CHOICES.at(-1);
export {farmWorkerCounters} from './farm-worker-counters.mjs';
export const FARM_CONTROL_ACTIONS=new Set(['open','pause','resume','retry','retry-confirmed','stop','skip-action','skip-profile','close']);

// Page controls needed when a FARM automation asks for human help. Keep
// destructive profile operations guarded and never let a manual click change
// the running queue itself. These rules apply equally to normal and worker UI.
const FARM_ALWAYS_AVAILABLE=new Set(['ui-focus','ui-layout','switch','tab-select','navigate','home','back','forward','reload','fill-login','facebook-geo-diagnostics','facebook-name-diagnostics','facebook-geo-skip']);
const FARM_HELP_PAGE_ACTIONS=new Set(['quick-open','tab-new','tab-restore','mobile-toggle','tab-pin','mail-open']);
export function farmAllowsPageAction(action,{running=false,kind='',paused=false,blocked=false,needsHelp=false}={}){
 if(!running)return true;
 if(kind==='loginfbmanualmobile'&&action==='fill-login')return false;
 if(FARM_ALWAYS_AVAILABLE.has(action))return true;
 // An Outlook/2FA task may need its mailbox even while the runner is watching
 // for the next page. Opening HOT is never an instruction to stop that runner.
 if(action==='mail-open'&&(kind==='outlook'||kind==='twofa'))return true;
 return !!(paused||blocked||needsHelp)&&FARM_HELP_PAGE_ACTIONS.has(action);
}
export function farmHelpState(queue,job){
 if(!queue?.running)return {needed:false,message:''};
 if(queue.blocked)return {needed:true,message:String(queue.message||'Шаг FARM не подтверждён.').slice(0,500)};
 if(job?.running&&['manual','assist'].includes(String(job.phase||'')))return {needed:true,message:String(job.message||'Требуется ручная помощь.').slice(0,500)};
 return {needed:false,message:''};
}

/** @param {string[]} ids @param {number} count @returns {string[][]} */
export function distributeFarmProfiles(ids,count){
 if(!Array.isArray(ids)||!ids.length||ids.some(id=>typeof id!=='string'||!id))throw Error('Выбери профили FARM.');
 if(new Set(ids).size!==ids.length)throw Error('Один профиль выбран дважды.');
 if(!Number.isInteger(count)||!FARM_CONCURRENCY_CHOICES.includes(count))throw Error('Выбери 1, 2, 3, 5 или 10 окон FARM.');
 return Array.from({length:Math.min(count,ids.length)},()=>/** @type {string[]} */([])).map((bucket,i,buckets)=>{
  for(let j=i;j<ids.length;j+=buckets.length)bucket.push(ids[j]);return bucket;
 });
}
export function safeFileWrite(file,data){
 const temp=file+'.new';writeFileSync(temp,JSON.stringify(data),{mode:0o600});renameSync(temp,file);
}
export function readWorkerState(file){
 try{const state=JSON.parse(readFileSync(file,'utf8'));
  if(!state||typeof state!=='object'||!['booting','running','saving','waiting','completed','stopped','error'].includes(state.status))return null;
  return state;
 }catch{return null;}
}
export function enqueueWorkerCommand(folder,sequence,action){
 if(!FARM_CONTROL_ACTIONS.has(action))throw Error('Неизвестное управление потоком.');
 if(!Number.isSafeInteger(sequence)||sequence<0)throw Error('Ошибка команды.');
 mkdirSync(folder,{recursive:true,mode:0o700});
 safeFileWrite(join(folder,String(sequence).padStart(9,'0')+'.json'),{action});
}
export function takeWorkerCommands(folder,withSequence=false){
 let list=[];try{list=readdirSync(folder).filter(n=>/^\d{9}\.json$/.test(n)).sort();}catch{return list;}
 return list.map(name=>{
  const path=join(folder,name);let action=null;
  try{const content=JSON.parse(readFileSync(path,'utf8'));if(FARM_CONTROL_ACTIONS.has(content.action))action=content.action;}catch{}
  try{unlinkSync(path);}catch{}
  return action&&withSequence?{action,sequence:Number(name.slice(0,9))}:action;
 }).filter(Boolean);
}
// Cookie data is sensitive. Export files are encrypted with Electron safeStorage.
// This helper only creates valid Electron cookie details, never prints cookie values.
export function cookieDetails(cookie){
 if(!cookie||typeof cookie.domain!=='string'||typeof cookie.name!=='string'||typeof cookie.value!=='string'||typeof cookie.path!=='string'||!cookie.path.startsWith('/'))return null;
 const domain=cookie.domain.replace(/^\./,'');
 if(!domain||domain.includes('/')||domain.includes('@')||/\s/.test(domain))return null;
 const secure=!!cookie.secure;
 const details={url:(secure?'https://':'http://')+domain+cookie.path,name:cookie.name,value:cookie.value,path:cookie.path,secure,httpOnly:!!cookie.httpOnly,sameSite:cookie.sameSite||'unspecified'};
 if(!cookie.hostOnly)details.domain=cookie.domain;
 if(typeof cookie.expirationDate==='number')details.expirationDate=cookie.expirationDate;
 return details;
}
// Only the FINAL result determines whether an otherwise completed worker
// needs human review. A temporary 'unknown' during an in-progress check must
// not permanently prevent an unrelated successful queue from closing.
export function farmWorkerNeedsReview(queue){
 const logs=Array.isArray(queue?.log)?queue.log:[];
 const results=Array.isArray(queue?.results)?queue.results:[];
 return logs.some(item=>/действие пропущено пользователем|профиль пропущен пользователем/i.test(String(item?.message||'')))||
  results.some(item=>['unknown','skipped','restricted','pending'].includes(String(item?.result||''))||
   ['error','skipped','pending','creating'].includes(String(item?.noteStatus||'')));
}
// A completed queue is ready to be exported regardless of skipped or failed
// *finished* steps. Incomplete queues and failed exports still require help.
export function farmWorkerShouldAutoClose(queue,{exporting=false,fatalError=false}={}){
 const log=Array.isArray(queue?.log)?queue.log:[];
 return !queue?.running&&Number(queue?.total)>0&&Number(queue?.index)>=Number(queue?.total)&&
  log.some(item=>/все выбранные действия завершены/i.test(String(item?.message||'')))&&!exporting&&!fatalError;
}
// Child results have already been durably exported (including cookies, 2FA,
// processing), so a SECOND full Electron shutdown flush is both redundant and
// can keep the completed worker window open indefinitely.
export function workerMayQuitWithoutSecondFlush(isWorker,closeReady,exported){
 return !!(isWorker&&closeReady&&exported);
}
export async function withWorkerTimeout(task,milliseconds,label){
 if(!Number.isFinite(milliseconds)||milliseconds<=0)throw Error('Недопустимое время ожидания.');
 let timer;
 try{return await Promise.race([Promise.resolve(task),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+' — сохранение не завершилось вовремя. Данные потока оставлены для проверки.')),milliseconds);})]);}
 finally{clearTimeout(timer);}
}
export function publicWorkerStatus(info){
 const q=info?.farmQueue||{};
 const log=Array.isArray(q.log)?q.log:[];
 const running=!!q.running,blocked=!!q.blocked,paused=!!q.paused;
 const help=info?.assistance?.needed?info.assistance:{needed:false,message:''};
 const completed=!running&&Number(q.total)>0&&q.index>=q.total&&log.some(item=>/все выбранные действия завершены/i.test(String(item.message||'')));
 return {status:completed?'completed':help.needed||blocked||paused?'waiting':running?'running':'stopped',profileId:q.profileId||null,kind:q.kind||null,paused,blocked,needsHelp:!!help.needed,index:Number(q.index)||0,total:Number(q.total)||0,message:String(help.needed?help.message:q.message||'').slice(0,500),log:log.slice(-6).map(x=>String(x.message||'').slice(0,500))};
}
