import {validFacebookProfileLink} from './facebook-profile-link.mjs';
import {MAX_PROFILES} from './policy.mjs';
export const FARM_ORDER=['loginfb','loginfbmanualmobile','fblink','outlook','photo','geo','pro','fp','bm','twofa','bmcheck','inote','rentry'];
// These actions may already have made an irreversible change before their
// result was lost. Only explicit user confirmation allows restarting them.
const actionLabel=kind=>kind==='loginfbmanualmobile'?'Логин FB 📱':kind.toUpperCase();
export const FARM_RETRY_CONFIRM=new Set(['photo','fp','bm','twofa','inote','rentry']);
export function farmPlan(raw,profiles){
 if(!Array.isArray(raw?.ids)||!raw.ids.length||raw.ids.length>MAX_PROFILES)throw Error('Выбери профили для FARM.');
 if(!Array.isArray(raw.actions)||!raw.actions.length||raw.actions.some(k=>!FARM_ORDER.includes(k)))throw Error('Выбери действия FARM.');
 const ids=[...new Set(raw.ids)],actions=FARM_ORDER.filter(k=>raw.actions.includes(k));
 if(actions.includes('loginfbmanualmobile')&&actions.length!==1)throw Error('Мобильный вход выбирается отдельно от других действий FARM.');
 const picked=ids.map(id=>{const p=profiles.find(p=>p.id===id);if(!p)throw Error('Один из профилей больше не существует.');return p;});
 if(actions.includes('geo')){
  for(const k of ['cityGroups','countryGroups'])if(!Number.isInteger(raw[k])||raw[k]<0||raw[k]>10)throw Error('Количество групп GEO: от 0 до 10.');
  if(!['US','AU','profile'].includes(raw.country))throw Error('Выбери страну GEO.');
 }
 return picked.flatMap(p=>actions.map(kind=>{
  const country=raw.country==='profile'?p.geo:raw.country;
  if(kind==='geo'&&!['US','AU'].includes(country))throw Error('Для GEO профиля «'+p.name+'» выбери US или AU.');
  return {profileId:p.id,name:p.name,kind,geo:{profileId:p.id,country,cityGroups:raw.cityGroups,countryGroups:raw.countryGroups}};
 }));
}
export class FarmQueue{
 constructor(deps){this.deps=deps;this.state={running:false,paused:false,blocked:false,index:0,total:0,message:'',log:[],results:[],actionResults:[]};this.serial=0;this.retryPending=false;}
 actionResult(task,status,message='',details={}){
  if(!task?.profileId||!task?.kind)return;
  if(!Array.isArray(this.state.actionResults))this.state.actionResults=[];
  const row=this.state.actionResults.find(r=>r.profileId===task.profileId&&r.kind===task.kind);
  const value={profileId:task.profileId,kind:task.kind,status,message:String(message||'').slice(0,350),updatedAt:Date.now()};
  // Creation is an irreversible event, distinct from completing Next/Done.
  // Once confirmed it must not be erased by later onboarding errors.
  if(task.kind==='fp')value.created=details.created===true||row?.created===true;
  if(row)Object.assign(row,value);else this.state.actionResults.push(value);
 }
 record(task,result,message){
  const row=this.state.results.find(r=>r.profileId===task?.profileId);if(!row)return;
  if(task.kind==='bmcheck')Object.assign(row,{result,message,checkedAt:new Date().toISOString()});
  if(task.kind==='inote'&&result==='skipped')Object.assign(row,{noteStatus:'skipped',noteError:message+(row.noteStatus==='creating'?'; уже отправленный запрос мог завершиться.':'')});
  if(task.kind==='rentry'&&result==='skipped')Object.assign(row,{rentryStatus:'skipped',rentryError:message+(row.rentryStatus==='creating'?'; уже отправленный запрос мог завершиться.':'')});
 }
 snapshot(){return {...this.state,log:[...this.state.log],results:this.state.results.map(r=>({...r})),actionResults:(this.state.actionResults||[]).map(r=>({...r}))};}
 running(){return this.state.running;}
 owns(token){return this.running()&&this.token===token;}
 log(message,profileId){if(this.state.message===message)return;this.state.message=message;this.state.log.push({id:++this.serial,message,at:Date.now(),profileId:profileId||this.active?.task?.profileId||this.tasks?.[this.state.index]?.profileId||''});if(this.state.log.length>300)this.state.log.shift();this.deps.emit();}
 schedule(){clearTimeout(this.timer);if(this.running())this.timer=setTimeout(()=>void this.tick(),400);}
 reportStartError(message){if(this.running())return;this.state={...this.state,running:false,paused:false,blocked:false,index:0,total:0};this.log('FARM: запуск не выполнен. '+message);}
 start(tasks){
  if(this.running()||this.inFlight)throw Error('Дождись завершения предыдущего шага FARM.');
  if(!tasks.length)throw Error('Нет заданий FARM.');
  this.tasks=tasks;this.token={};this.active=null;this.retryPending=false;this.state={running:true,paused:false,blocked:false,index:0,total:tasks.length,message:'',log:[],results:[...new Set(tasks.filter(t=>['bmcheck','inote','rentry'].includes(t.kind)).map(t=>t.profileId))].map(id=>({profileId:id,name:tasks.find(t=>t.profileId===id).name,result:tasks.some(t=>t.profileId===id&&t.kind==='bmcheck')?'pending':'not_requested',message:tasks.some(t=>t.profileId===id&&t.kind==='bmcheck')?'Ожидает проверки':'Чек БМ не выбран',noteStatus:tasks.some(t=>t.profileId===id&&t.kind==='inote')?'pending':undefined,rentryStatus:tasks.some(t=>t.profileId===id&&t.kind==='rentry')?'pending':undefined})),actionResults:[]};
  this.log('FARM: запущено действий — '+tasks.length);this.schedule();
 }
 pause(){if(!this.running())return;this.state.paused=true;if(this.active)this.deps.pause(this.active.task);this.log('FARM: пауза. Уже отправленное действие может завершиться.');}
 resume(){
  if(!this.running())return;if(this.state.blocked)throw Error('Действие завершилось без подтверждения. Проверь результат, затем пропусти его или останови очередь.');
  if(this.active)this.deps.resume(this.active.task);
  this.state.paused=false;this.log('FARM: продолжаем…');this.schedule();
 }
 retry(confirmed=false){
  if(!this.running())throw Error('Очередь FARM не выполняется.');
  const task=this.tasks?.[this.state.index];
  if(!task)throw Error('В очереди нет текущего действия для повтора.');
  if(FARM_RETRY_CONFIRM.has(task.kind)&&confirmed!==true)throw Error('Перед повтором '+actionLabel(task.kind)+' проверь, не выполнилось ли действие уже, и подтверди повтор.');
  if(this.retryPending)return;
  if(this.inFlight){
   // Defer cancellation until the in-flight preparation/DOM call has settled.
   // Invalidate its token NOW so the old attempt cannot publish progress.
   this.retryPending=true;this.token={};this.state.paused=true;
   // An inote network operation supports abort; do not wait for a hung request.
   if((task.kind==='inote'||task.kind==='rentry')&&this.active)try{this.deps.stop(task);}catch{}
   this.log(task.name+' · '+actionLabel(task.kind)+': ожидаем завершения текущего запроса перед повтором…',task.profileId);
   return;
  }
  this.restartCurrent();
 }
 restartCurrent(){
  if(!this.running())return;
  this.retryPending=false;
  const task=this.tasks?.[this.state.index];if(!task)return;
  clearTimeout(this.timer);
  this.token={}; // Ignore late completion from the cancelled attempt.
  if(this.active){
   try{this.deps.stop(this.active.task);}
   catch(error){this.state.paused=true;this.state.blocked=true;this.log('FARM: не удалось остановить предыдущую попытку. '+String(error?.message||error),task.profileId);return;}
  }
  this.active=null;
  this.state.paused=false;this.state.blocked=false;this.actionResult(task,'pending','Повтор действия');
  // Deliberately retain index, previous results, profile and Processing log.
  this.log(task.name+' · '+actionLabel(task.kind)+': повторно запускаем текущее действие ('+(this.state.index+1)+'/'+this.state.total+').',task.profileId);
  this.schedule();
 }
 stop(){if(!this.running())return;this.retryPending=false;const active=this.active;this.state.running=false;this.token=null;clearTimeout(this.timer);this.active=null;if(active)this.deps.stop(active.task);for(const t of this.tasks.slice(this.state.index)){this.record(t,'skipped','Остановлено пользователем');this.actionResult(t,'skipped','Остановлено пользователем');}this.log('FARM остановлен. Выполненные действия сохраняются.');}
 skip(){
  if(!this.running())return;this.retryPending=false;
  const task=this.tasks[this.state.index];if(!task)return;
  const active=this.active;this.token={};this.active=null;
  if(active)this.deps.stop(active.task);
  this.record(task,'skipped','Действие пропущено');this.actionResult(task,'skipped','Действие пропущено');this.state.index++;this.state.paused=false;this.state.blocked=false;
  this.log(task.name+' · '+actionLabel(task.kind)+': действие пропущено пользователем. Продолжаем…',task.profileId);this.schedule();
 }
 skipProfile(){
  if(!this.running())return;this.retryPending=false;
  const task=this.tasks[this.state.index];if(!task)return;
  const active=this.active;this.token={};this.active=null;
  if(active)this.deps.stop(active.task);
  while(this.tasks[this.state.index]?.profileId===task.profileId){this.record(this.tasks[this.state.index],'skipped','Профиль пропущен');this.actionResult(this.tasks[this.state.index],'skipped','Профиль пропущен');this.state.index++;}
  this.state.paused=false;this.state.blocked=false;
  this.log(task.name+': профиль пропущен пользователем. Переходим дальше…',task.profileId);this.schedule();
 }
 fail(message){this.state.paused=true;this.state.blocked=true;const task=this.active?.task||this.tasks?.[this.state.index];if(task)this.actionResult(task,'error',message);this.log(message+' Проверь результат; автоматического повтора нет.');}
 async tick(){
  if(!this.running()||this.inFlight)return;
  this.inFlight=true;const token=this.token;
  try{
   if(this.active){
    const {task,job}=this.active,current=this.deps.job(task),status=this.deps.status(task);
    if(current){
     if(current!==job){this.fail('FARM: задача была заменена.');return;}
     if(current.paused||current.pauseRequested)this.state.paused=true;
     // Do not mark FP created during onboarding. Wait for Done + page change.
     if(status?.message)this.log(task.name+' · '+actionLabel(task.kind)+': '+status.message);
     return;
    }
    if(this.state.paused)return;
    this.record(task,status?.result||'unknown',status?.message||'Не удалось проверить');
    this.actionResult(task,status?.success===true?'success':'error',status?.message||'Завершение не подтверждено',{created:status?.created===true});
    if(status?.success!==true){
     this.active=null;
     // Only a confirmed FP creation failure skips automatically. Other
     // errors still pause FARM for review; do not skip the whole profile.
     if(task.kind==='fp'&&status?.skipFarmAction===true&&status?.created===false){
      this.state.index++;
      this.log(task.name+' · FP: не создано. '+(status.message||'Create Page не прошла')+' Продолжаем следующее действие FARM…',task.profileId);
     }else{this.fail(task.name+' · '+actionLabel(task.kind)+': '+(status?.message||'Завершение не подтверждено.'));return;}
    }else{
     this.active=null;
     this.state.index++;this.log(task.name+' · '+actionLabel(task.kind)+': '+status.message,task.profileId);
    }
   }
   if(this.state.paused)return;
   if(this.state.index>=this.tasks.length){this.state.running=false;this.log('FARM: все выбранные действия завершены.');return;}
   const task=this.tasks[this.state.index];
   this.state.profileId=task.profileId;this.state.kind=task.kind;
   this.actionResult(task,'running','Выполняется');this.log(task.name+' · '+actionLabel(task.kind)+': запускаем…');
   // Register ownership before asynchronous cookie/session preparation.
   this.active={task,job:null};
   if(task.kind==='fblink'){
    try{
     const url=await this.deps.readFacebookLink(task,token);
     if(!this.owns(token))return;
     if(!validFacebookProfileLink(url))throw Error('Не получена ссылка основного профиля Facebook.');
     this.actionResult(task,'success',url);this.log(task.name+' · FB link: '+url);
    }catch(e){
     if(!this.owns(token))return;
     const message=e?.message||'Не удалось прочитать ID Facebook.';
     this.actionResult(task,'error',message);this.log(task.name+' · FB link: '+message);
    }
    this.active=null;this.state.index++;return;
   }
   if(task.kind==='inote'||task.kind==='rentry'){
    const row=this.state.results.find(r=>r.profileId===task.profileId);
    const isRentry=task.kind==='rentry';
    const statusKey=isRentry?'rentryStatus':'noteStatus';
    const errorKey=isRentry?'rentryError':'noteError';
    const urlKey=isRentry?'rentryUrl':'noteUrl';
    const label=isRentry?'Rentry':'Inote';
    const urlRe=isRentry?/^https:\/\/rentry\.co\/[A-Za-z0-9]+$/:/^https:\/\/inote\.net\/[A-Za-z0-9]+$/;
    row[statusKey]='creating';this.log(task.name+' · '+label+': открываем Ads Manager и создаём заметку…');
    try{
     const noteUrl=await (isRentry?this.deps.createRentry:this.deps.createNote)(task,token);
     if(!this.owns(token))return;
     if(!urlRe.test(noteUrl||''))throw Error('Не получена ссылка на блокнот.');
     Object.assign(row,{[urlKey]:noteUrl,[statusKey]:'created',[errorKey]:undefined});this.actionResult(task,'success','Ссылка создана');this.log(task.name+' · '+label+': '+noteUrl);
    }catch(e){if(!this.owns(token))return;row[statusKey]='error';row[errorKey]=e?.message||'Не удалось создать заметку';this.actionResult(task,'error',row[errorKey]);this.active=null;this.fail(task.name+' · '+label+': '+row[errorKey]);return;}
    this.active=null;this.state.index++;return;
   }
   await this.deps.start(task,token);
   if(!this.owns(token))return;
   const job=this.deps.job(task);if(!job){this.active=null;throw Error('Автоматизация не запустилась.');}
   this.active.job=job;
   if(this.state.paused)this.deps.pause(task);
  }catch(e){if(this.owns(token)){const task=this.active?.task||this.tasks[this.state.index];if(this.active)this.deps.stop(this.active.task);this.active=null;this.fail((task?'«'+task.name+'» · '+actionLabel(task.kind)+': ':'FARM: ')+(e?.message||'Ошибка запуска.'));}}
  finally{this.inFlight=false;if(this.retryPending&&this.running())this.restartCurrent();else if(this.running())this.schedule();}
 }
}
