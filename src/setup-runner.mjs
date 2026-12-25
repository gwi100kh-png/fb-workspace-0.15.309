import {AsyncLocalStorage} from 'node:async_hooks';
import {profileNameScript,isInterfaceName} from './setup-profile-name.mjs';
import {setupScript} from './setup-dom.mjs';
import {adsScript} from './setup-ads.mjs';

const reason={
 sent:'заявка отправлена',
 already:'уже друзья',
 accepted:'заявка принята',
 reversed:'реверс: главный отправил заявку',
 timeout:'кнопка не найдена',
 missing:'вкладка закрыта',
 stopped:'остановлено',
 'needs-send':'нет заявки, нужен реверс'
};

class NextSetupProfile extends Error {}

class ClosedSetupTab extends Error{
 constructor(tabId){super('Рабочая вкладка сетапа закрыта');this.tabId=tabId;}
}
export class SetupRunner{
 constructor(bridge){this.resumeTabs=new Set();this.pauseContext=new AsyncLocalStorage();this.pauseWaiters=[];this.manualPause=false;this.activeSteps=0;this.pausedAt=0;this.pausedTotal=0;this.tabRecords=new Map();this.tabAliases=new Map();this.rawBridge=bridge;
 this.bridge={...bridge,
  open:(id,url)=>{const tab=bridge.open(id,url);this.tabRecords.set(tab,{id,url});return tab;},
  contents:tab=>{const wc=bridge.contents(this.tabAliases.get(tab)||tab);if(!wc&&this.tabRecords.has(tab)&&!this.stopped)throw new ClosedSetupTab(tab);return wc;},
  navigate:(tab,url)=>{const record=this.tabRecords.get(tab);if(record)record.url=url;this.bridge.contents(tab);return bridge.navigate(this.tabAliases.get(tab)||tab,url);},
  focus:(id,tab)=>{this.bridge.contents(tab);return bridge.focus?.(id,this.tabAliases.get(tab)||tab);}
 };this.jobs=new Map();this.stopped=false;this.waitContinue=null;this.adsFrames=new Map();this.nameCache=new Map();this.roleFailures=[];this.secondarySendIds=new Set();this.secondarySendFailures=[];this.status={running:false,paused:false,phase:'idle',message:'',sent:0,accepted:0,failed:0,total:0,log:[]};}
 snapshot(){return this.status;}
 running(id){return this.jobs.has(id);}
 name(id){return this.bridge.name(id)||id.slice(0,6);}
 push(line){this.status.log=[...(this.status.log||[]),line].slice(-120);}
 async start(primaryIds,secondaryIds,from='full'){
  if(this.status.running||this.activeSteps)throw Error('Предыдущий сетап ещё выполняется или останавливается.');
  if(!primaryIds?.length||!secondaryIds?.length)throw Error('Выбери главные и второстепенные профили.');
  if(primaryIds.some(id=>secondaryIds.includes(id)))throw Error('Профиль не может быть и главным, и второстепенным.');
  this.stopped=false;this.adsFrames.clear();this.roleFailures=[];this.manualRoles=[];this.secondarySendFailures=[];this.secondarySendIds=new Set(secondaryIds);
  const token={};this.startToken=token;
  const ids=[...new Set([...primaryIds,...secondaryIds])];
  this.status={running:true,paused:false,phase:'checking',message:'Проверяем вход выбранных профилей…',sent:0,accepted:0,failed:0,total:0,log:[]};
  this.push(this.status.message);this.bridge.emit();
  const map=new Map(),problems=[];
  for(const id of ids){
   if(!await this.checkpoint()||this.stopped||this.startToken!==token)return;
   const name=this.name(id);
   this.status.message='Проверка '+(map.size+problems.length+1)+' / '+ids.length+': «'+name+'»';this.bridge.emit();
   let fbId,reason='';
   try{fbId=await this.bridge.facebookId(id);if(!fbId)reason='Не найден Facebook ID. Открой профиль и войди в Facebook.';}
   catch(error){reason=error instanceof Error?error.message:'Не удалось проверить вход. Проверь профиль и соединение.';}
   if(this.stopped||this.startToken!==token)return;
   if(reason){const line='«'+name+'»: '+reason;problems.push(line);this.push('ОШИБКА · '+line);}
   else map.set(id,{id,fbId,name});
   this.bridge.emit();
  }
  if(!await this.checkpoint()||this.stopped||this.startToken!==token)return;
  if(problems.length){
   this.status.running=false;this.status.phase='error';this.status.failed=problems.length;
   this.status.message='Сетап не запущен. Проблемы у '+problems.length+' профилей: '+problems.join(' · ');
   this.bridge.emit();return;
  }
  this.push('Проверка завершена: '+ids.length+' профилей. Начинаем сетап.');
  const primary=primaryIds.map(id=>map.get(id));
  const secondary=secondaryIds.map(id=>map.get(id));
  const mainPairs=primary.flatMap((s,i)=>primary.slice(i+1).filter(p=>p.fbId!==s.fbId).map(p=>({s,p,ok:from==='roles'})));
  const pairs=[...secondary.flatMap(s=>primary.map(p=>({s,p,ok:from==='roles'}))),...mainPairs];
  this.status={running:true,phase:from==='roles'?'roles':'send',message:from==='roles'?'Начинаем с настроек РК…':'Второстепенные добавляют главных…',sent:0,accepted:0,failed:0,total:pairs.length,log:this.status.log};
  this.bridge.emit();
  if(from!=='roles'){
  await Promise.all(secondary.map(s=>this.run(s,primary,'send',pairs)));
  if(!await this.checkpoint()||this.stopped)return;
  // Let every secondary attempt all primary profiles before requesting a manual repair.
  // The queue must not start accepting until the operator has had a chance to send missed requests.
  if(this.secondarySendFailures.length){
   const failed=[...new Map(this.secondarySendFailures.map(f=>[f.secondary.id+'|'+f.primary.id,f])).values()];
   const grouped=new Map();
   for(const f of failed){
    const item=grouped.get(f.secondary.id)||{name:f.secondary.name,targets:[]};
    item.targets.push(f.primary.name);grouped.set(f.secondary.id,item);
   }
   this.status.phase='manual-friends';
   this.status.message='СЕТАП: требуется ручное добавление в друзья.';
   this.push('Не удалось найти/подтвердить Add friend у '+grouped.size+' второстепенных профилей:');
   for(const item of grouped.values())this.push(item.name+' → '+item.targets.join(', '));
   this.bridge.emit();
   const approved=await this.ask('Добавь вручную главных в друзья');
   if(!approved||this.stopped)return;
   this.push('Ручное добавление завершено по подтверждению пользователя; перехожу к принятию заявок главными.');
   this.secondarySendFailures=[];
  }
  if(!await this.checkpoint()||this.stopped)return;

  this.status.phase='accept';this.status.message='Главные принимают заявки. Если заявки нет — отправляют сами…';this.bridge.emit();
  const reversed=[];
  // Process one primary at a time. Each primary must have its own visible,
  // active webview while accepting; concurrent foreground changes race.
  for(const p of primary){
   if(!await this.checkpoint()||this.stopped)return;
   await this.run(p,secondary,'accept-or-reverse',pairs,reversed);
  }
  if(!await this.checkpoint()||this.stopped)return;

  if(reversed.length){
   this.status.phase='reverse-accept';this.status.message='Второстепенные принимают реверс-заявки главных…';this.bridge.emit();
   const bySecondary=new Map();
   for(const item of reversed){
    if(!bySecondary.has(item.s.id))bySecondary.set(item.s.id,[]);
    bySecondary.get(item.s.id).push(item.p);
   }
   await Promise.all([...bySecondary].map(([id,targets])=>this.run(map.get(id),targets,'accept',pairs)));
  }
  if(!await this.checkpoint()||this.stopped)return;
  }
  this.status.phase='roles';this.status.message='Второстепенные открывают РК и назначают главных админами…';this.bridge.emit();
  for(const person of primary)person.fbName=await this.facebookName(person);
  for(const person of secondary){
   if(!await this.checkpoint()||this.stopped)return;
   await this.assignAdmins(person,primary);
  }
  if(!await this.checkpoint()||this.stopped)return;

  if(from!=='roles'&&mainPairs.length){
   this.status.phase='primary-friends';this.status.message='Главные добавляют друг друга в друзья…';this.bridge.emit();
   // One unordered pair at a time: no competing tasks in the same account.
   for(const pair of mainPairs){
    if(!await this.checkpoint()||this.stopped)return;
    await this.run(pair.s,[pair.p],'send',pairs);
    if(!await this.checkpoint()||this.stopped)return;
    if(pair.ok)continue;
    const reversed=[];
    await this.run(pair.p,[pair.s],'accept-or-reverse',pairs,reversed);
    if(!await this.checkpoint()||this.stopped)return;
    if(!pair.ok&&reversed.length)await this.run(pair.s,[pair.p],'accept',pairs);
   }
  }
  if(!await this.checkpoint()||this.stopped)return;
  if(mainPairs.length){
   this.status.phase='primary-roles';this.status.message='В РК главных назначаю остальных главных админами…';this.bridge.emit();
   for(const person of primary){
    if(!await this.checkpoint()||this.stopped)return;
    const others=primary.filter(p=>p.id!==person.id&&p.fbId!==person.fbId);
    if(others.length)await this.assignAdmins(person,others);
   }
  }
  if(!await this.checkpoint()||this.stopped)return;

  const left=pairs.filter(pair=>!pair.ok);
  this.status.running=false;this.status.phase='done';
  this.status.failed=left.length+this.roleFailures.length;
  this.status.message=from==='roles'?'Настройка ролей завершена.':left.length?`Не подружились после реверса: ${left.length}`:'Все пары подружены.';
  if(this.roleFailures.length)this.status.message+=` Назначения не подтверждены: ${this.roleFailures.length}.`;
  else if(!this.manualRoles?.length)this.status.message+=' Назначения проверены.';
  if(this.manualRoles?.length)this.status.message+=` Переход вручную, без автоматической проверки: ${this.manualRoles.length}.`;
  for(const pair of left)this.push(`НЕ ПОДРУЖИЛИСЬ: ${pair.s.name} — ${pair.p.name}`);
  this.bridge.emit();
 }
 pause(){
  if(!this.status.running||this.status.paused||this.manualPause)return;
  this.manualPause=true;this.beforePauseMessage=this.status.message;
  this.status.pausing=true;this.status.message='Приостанавливаю… жду завершения текущих действий.';
  this.settlePause();this.bridge.emit();
 }
 settlePause(){
  if(!this.manualPause||this.activeSteps)return;
  if(!this.pausedAt)this.pausedAt=Date.now();
  this.status.pausing=false;this.status.paused=true;
  this.status.message='На паузе. Исправь нужное в профилях и вкладках, затем нажми Дальше.';
  this.bridge.emit();
 }
 clock(){return (this.pausedAt||Date.now())-this.pausedTotal;}
 checkRoleSkip(){if(this.activeRole?.skip)throw new NextSetupProfile();}
 nextProfile(){
  if(!this.status.running||!this.activeRole||this.activeRole.skip)return;
  this.activeRole.skip=true;this.status.canNextProfile=false;
  this.manualPause=false;this.status.paused=false;this.status.pausing=false;
  if(this.pausedAt){this.pausedTotal+=Date.now()-this.pausedAt;this.pausedAt=0;}
  this.status.message="Завершаю текущее действие, затем следующий профиль…";
  for(const resolve of this.pauseWaiters.splice(0))resolve();
  if(this.waitContinue){const resolve=this.waitContinue;this.waitContinue=null;resolve();}
  this.bridge.emit();
 }
 async checkpoint(){
  this.checkRoleSkip();
  if(this.stopped)return false;
  // Let one already-started operation finish, including its nested calls.
  if(this.pauseContext.getStore())return true;
  while(this.manualPause&&!this.stopped)await new Promise(resolve=>this.pauseWaiters.push(resolve));
  this.checkRoleSkip();
  return !this.stopped;
 }
 async step(operation){
  if(this.pauseContext.getStore())return operation();
  if(!await this.checkpoint()||this.stopped)return undefined;
  this.activeSteps++;
  try{return await this.pauseContext.run(true,operation);}
  finally{this.activeSteps--;this.settlePause();}
 }
 continue(){
  if(this.manualPause){
   if(this.status.pausing)return;
   this.manualPause=false;
   if(this.pausedAt){this.pausedTotal+=Date.now()-this.pausedAt;this.pausedAt=0;}
   this.status.paused=false;this.status.pausing=false;
   this.status.message=this.beforePauseMessage||'Продолжаю…';
   this.resumeTabs=new Set([...this.jobs.values()].map(job=>job.tabId));
   for(const resolve of this.pauseWaiters.splice(0))resolve();
   this.bridge.emit();return;
  }
  if(this.waitContinue){const go=this.waitContinue;this.waitContinue=null;this.status.paused=false;go();}}
 async ask(message){
  for(const job of this.jobs.values())this.bridge.contents(job.tabId);
  if(!await this.checkpoint()||this.stopped)return false;
  this.status.paused=true;this.status.message=message;this.push(message);this.bridge.emit();
  await new Promise(resolve=>{this.waitContinue=resolve;});
  if(this.stopped)return false;
  this.checkRoleSkip();
  this.status.message='Продолжаю…';this.bridge.emit();
  return true;
 }
 stop(){
  this.startToken=null;
  this.stopped=true;this.jobs.clear();
  this.manualPause=false;this.status.pausing=false;this.status.paused=false;
  if(this.pausedAt){this.pausedTotal+=Date.now()-this.pausedAt;this.pausedAt=0;}
  for(const resolve of this.pauseWaiters.splice(0))resolve();
  this.continue();
  this.status={...this.status,running:false,phase:'stopped',message:'Сетап остановлен. Уже отправленные заявки остаются.'};
  this.bridge.emit();
 }
 async recoverTab(tabId){
  const record=this.tabRecords.get(tabId);
  if(!record)throw Error('Не найден профиль закрытой вкладки.');
  const replacement=this.rawBridge.open(record.id,record.url);
  this.tabAliases.set(tabId,replacement);this.adsFrames.delete(tabId);
  this.rawBridge.focus?.(record.id,replacement);
  await this.rawBridge.navigate(replacement,record.url);
  this.push(`${this.name(record.id)}: рабочая вкладка восстановлена; проверяю состояние шага`);this.bridge.emit();
 }
 async run(actor,targets,action,pairs,reversed){
  if(!await this.checkpoint()||this.stopped)return;
  const tabId=this.bridge.open(actor.id,'https://www.facebook.com/');
  this.jobs.set(actor.id,{tabId});
  // Primary-side acceptance needs the correct profile visible. The send step
  // intentionally remains parallel/background-capable and is NOT changed.
  if(action==='accept-or-reverse'&&!this.secondarySendIds.has(actor.id)){
   this.bridge.focus?.(actor.id,tabId);
   this.push('СЕТАП: главный «'+actor.name+'» активирован для принятия заявок');
   this.bridge.emit();
  }
  for(const target of targets){
   if(!await this.checkpoint()||this.stopped)break;
   const result=await this.visit(tabId,target.fbId,action==='accept-or-reverse'?'accept':action);
   const pair=pairs.find(item=>(item.s.id===actor.id&&item.p.id===target.id)||(item.p.id===actor.id&&item.s.id===target.id));
   if(action==='send'&&this.secondarySendIds.has(actor.id)&&!['sent','already','stopped'].includes(result.code)){
    this.secondarySendFailures.push({secondary:actor,primary:target,code:result.code});
    this.push(`РУЧНОЕ ДОБАВЛЕНИЕ: ${actor.name} → ${target.name} (${reason[result.code]||result.code})`);
   }
   if(result.code==='sent'||result.code==='already'){this.status.sent++;if(pair&&result.code==='already')pair.ok=true;}
   else if(result.code==='accepted'){this.status.accepted++;if(pair)pair.ok=true;}
   else if(result.code==='needs-send'&&action==='accept-or-reverse'){
    const sent=await this.visit(tabId,target.fbId,'send');
    this.push(`${actor.name} → ${target.name}: ${sent.code==='sent'||sent.code==='already'?'реверс, заявка отправлена':'реверс не удался'}`);
    if(sent.code==='sent'||sent.code==='already'){this.status.sent++;reversed?.push({s:target,p:actor});}
    this.bridge.emit();
    await this.delay(1200);
    continue;
   }
   const outcome=result.code==='timeout'&&['accept','accept-or-reverse'].includes(action)
    ?'принятие не подтверждено':(reason[result.code]||result.code);
   this.push(`${actor.name} ${action==='send'?'→':'←'} ${target.name}: ${outcome}${result.hint?` (${result.hint})`:''}`);
   this.bridge.emit();
   await this.delay(1200);
  }
  this.jobs.delete(actor.id);
 }
 async facebookName(person){
  if(!await this.checkpoint()||this.stopped)return '';
  const url='https://www.facebook.com/profile.php?id='+encodeURIComponent(person.fbId);
  const cacheKey=person.id+':'+person.fbId;
  let tabId=this.bridge.open(person.id,url),clean='';
  this.jobs.set(person.id,{tabId});
  try{
   for(let attempt=0;attempt<3&&!clean&&!this.stopped;attempt++){
    if(attempt){
     this.push(`${person.name}: повтор чтения имени ${attempt+1}/3`);this.bridge.emit();
     if(!this.bridge.contents(tabId)){tabId=this.bridge.open(person.id,url);this.jobs.set(person.id,{tabId});}
    }
    if(!await this.checkpoint()||this.stopped)return '';
    this.bridge.focus?.(person.id,tabId);
    await this.bridge.navigate(tabId,url);
    for(let i=0;i<12&&!clean&&!this.stopped;i++){
     await this.delay(650);
     // Navigation/wake can replace webContents: resolve it on every poll.
     const wc=this.bridge.contents(tabId);
     if(!wc)continue;
     // Read an already-rendered heading even while cover images are loading.
     const name=await wc.executeJavaScript(profileNameScript()).catch(()=>'');
     clean=String(name||'').split('\n')[0].trim();
     if(isInterfaceName(clean))clean='';
    }
   }
   if(this.stopped)return '';
   if(clean)this.nameCache.set(cacheKey,{name:clean,at:Date.now()});
   else {
    const cached=this.nameCache.get(cacheKey);
    if(cached && !isInterfaceName(cached.name) && Date.now()-cached.at<30*60*1000){
     clean=cached.name;this.push(`${person.name}: использую имя, прочитанное ранее для того же Facebook ID`);
    }
   }
   this.push(`${person.name}: имя в Facebook — ${clean||'не прочитано после 3 попыток'}`);
   this.bridge.emit();return clean;
  }finally{this.jobs.delete(person.id);}
 }
 async dismissAdblockWarning(tabId){
  let clicked=false;
  for(let attempt=0;attempt<6&&!this.stopped;attempt++){
   const wc=this.bridge.contents(tabId);if(!wc)return false;
   let present=false,readable=false;
   for(const frame of this.frames(wc)){
    try{
     const state=await frame.executeJavaScript(adsScript('adblock-state'));
     readable=true;if(!state?.present)continue;
     present=true;
     if(attempt%2===0){
      const target=await frame.executeJavaScript(adsScript('adblock-ok'));
      if(target?.pointer){
       const p=await this.framePoint(wc,frame,target.pointer);
       await this.clickAt(wc,p.x,p.y);clicked=true;
      }
     }
    }catch{}
   }
   if(readable&&!present){
    if(clicked){this.push('Turn off ad blocker: OK — окно закрыто');this.bridge.emit();}
    return true;
   }
   await this.delay(400);
  }
  this.push('Turn off ad blocker: не удалось подтвердить закрытие окна через OK');
  return false;
 }
 async ensurePolicy(tabId){
  let accepted=false,doneClicked=false,clearCount=0,doneSeen=false;
  const attempts={accept:0,done:0},nextTry={accept:0,done:0};
  for(let i=0;i<48&&!this.stopped;i++){
   if(!await this.dismissAdblockWarning(tabId))return false;
   const wc=this.bridge.contents(tabId);
   if(!wc)return false;
   const states=[];
   for(const frame of this.frames(wc)){
    try{states.push({frame,...await frame.executeJavaScript(adsScript('policy-state'))});}catch{}
   }
   const active=states.find(s=>s.stage==='accept')||states.find(s=>s.stage==='done');
   if(active){
    clearCount=0;
    if(active.stage==='done'&&!doneSeen){doneSeen=true;this.push('Правила: появилось окно с Done');this.bridge.emit();}
    if(attempts[active.stage]<3 && i>=nextTry[active.stage]){
     try{
      await active.frame.executeJavaScript(adsScript('policy-prepare'));
      await this.delay(300);
      if(this.stopped)return false;
      const result=await active.frame.executeJavaScript(adsScript('policy'));
      if(result?.pointer && result.stage===active.stage){
       const p=await this.framePoint(wc,active.frame,result.pointer);
       await this.clickAt(wc,p.x,p.y);
       attempts[active.stage]++;
       nextTry[active.stage]=i+6;
       if(active.stage==='accept')accepted=true;else doneClicked=true;
       await this.delay(250);
       const after=await active.frame.executeJavaScript(adsScript('policy-clicked'));
       const changed=after?.stage!==active.stage;
       const label=active.stage==='accept'?'I accept':'Done';
       this.push(`Правила: ${label}, попытка ${attempts[active.stage]} — ${changed?'окно изменилось':after?.done?'клик получен кнопкой, жду перехода':'клик не подтверждён кнопкой, повторю'}`);
       this.bridge.emit();
      }else{
       nextTry[active.stage]=i+2;
       if(result?.hint)this.push('Правила: '+result.hint);
      }
     }catch(error){if(error instanceof ClosedSetupTab||error instanceof NextSetupProfile)throw error;this.push('Правила: '+String(error));return false;}
    }
   }else if(!states.some(s=>s.stage==='waiting') && states.some(s=>s.stage==='clear') && (!accepted||doneClicked)){
    if(++clearCount>=4){this.push('Правила: окна закрыты, продолжаю');return true;}
   }else clearCount=0;
   await this.delay(650);
  }
  this.push('Правила: последовательность I accept → Done не завершена');return false;
 }
 async assignAdmins(secondary,primaries){
  if(!await this.checkpoint()||this.stopped)return;
  const tabId=this.bridge.open(secondary.id,'https://www.facebook.com/ads/manager/account_settings/');
  this.jobs.set(secondary.id,{tabId});
  if(!await this.checkpoint()||this.stopped)return;
  this.bridge.focus?.(secondary.id,tabId);
  this.push(`${secondary.name}: 1. открываю настройки РК`);
  await this.bridge.navigate(tabId,'https://www.facebook.com/ads/manager/account_settings/');
  await this.delay(2000);
  const wc0=this.bridge.contents(tabId);
  this.push(`${secondary.name}: ищу на ${wc0?.getURL?.()||'нет вкладки'}`);
  this.push(`${secondary.name}: 2. правила, если есть`);
  let policy=await this.ensurePolicy(tabId);
  if(!policy){
   if(!await this.ask(`${secondary.name}: начальное окно не закрылось. Проверь OK, I accept и Done, затем нажми Дальше`))return;
   policy=await this.ensurePolicy(tabId);
  }
  if(!policy){this.roleFailures.push(secondary.name);this.jobs.delete(secondary.id);return;}
  for(const primary of primaries){
   if(!await this.checkpoint()||this.stopped)break;
   if(!primary.fbName){
    await this.ask(`${secondary.name}: не прочитано имя ${primary.name}. Открой его профиль, чтобы имя было видно, и нажми Дальше`);
    primary.fbName=await this.facebookName(primary);
    if(!await this.checkpoint()||this.stopped)return;
  this.bridge.focus?.(secondary.id,tabId);
    if(!primary.fbName){this.roleFailures.push(primary.name);this.push(`${secondary.name}: пропуск ${primary.name}, нет имени`);continue;}
   }
   const already=await this.ads(tabId,'already',primary.fbName);
   if(already?.done==='already'){this.push(`${secondary.name}: ${primary.fbName} уже в ролях`);continue;}
   this.push(`${secondary.name}: 3. Add people для ${primary.fbName}`);
   let opened=await this.openAddPeople(tabId);
   if(!opened)opened=await this.dialogOpen(tabId);
   if(!opened){await this.ask(`${secondary.name}: окно не открылось. Нажми Add people и Дальше`);opened=await this.dialogOpen(tabId);}
   if(!opened){this.roleFailures.push(primary.fbName);this.push(`${secondary.name}: окно Add people не открылось`);continue;}
   this.push(`${secondary.name}: окно открыто`);
   this.push(`${secondary.name}: 4. роль Ad account admin`);
   if(!await this.clickUntil(tabId,'role',5)){
    if(!await this.ask(`${secondary.name}: выбери Ad account admin и нажми Дальше`))break;
    if(!await this.waitAds(tabId,'role-ready',2500)){
     this.roleFailures.push(primary.fbName);this.push('Роль Admin не подтверждена; назначение остановлено.');break;
    }
   }
   const first=primary.fbName.split(/\s+/)[0];
   this.push(`${secondary.name}: 5. поле Enter a friend, печатаю ${first}`);
   let field=await this.focusFriendField(tabId);
   if(!field){
    if(!await this.ask(`${secondary.name}: поле Enter a friend не найдено. Открой его и нажми Дальше`))break;
    field=await this.focusFriendField(tabId);
   }
   if(!field || !await this.typeText(tabId,first)){
    this.roleFailures.push(primary.fbName);this.push('Ввод имени не подтверждён; назначение остановлено.');break;
   }
   this.push(`${secondary.name}: 6. кликаю поле с введённым именем, жду список`);
   const activated=await this.activateSuggestions(tabId,first);
   if(!activated){
    if(!await this.ask(`${secondary.name}: нажми поле с введённым именем, чтобы открыть подсказки, и Дальше`))break;
   }
   let picked=await this.clickUntil(tabId,'pick',6,first);
   if(!picked){
    if(!await this.ask(`${secondary.name}: выбери ${primary.fbName} из списка и нажми Дальше`))break;
    picked=await this.waitAds(tabId,'picked',2500,first);
   }
   if(!picked){this.roleFailures.push(primary.fbName);this.push('Выбор человека не подтверждён.');break;}
   // Confirm is sent once. Never repeat a potentially completed assignment.
   let confirmed=await this.clickUntil(tabId,'confirm',1,primary.fbName);
   if(!confirmed){
    if(!await this.ask(`${secondary.name}: назначение не подтверждено. Проверь Confirm и список ролей, затем нажми Дальше`))break;
    confirmed=await this.waitAds(tabId,'confirmed',3000,primary.fbName);
   }
   if(!confirmed){this.roleFailures.push(primary.fbName);this.push('Подтверждение назначения не найдено.');break;}
   this.push(`${secondary.name}: 7. закрываю сообщение об успешном добавлении`);
   if(!await this.clickUntil(tabId,'close',3,primary.fbName)){
    if(!await this.ask(`${secondary.name}: нажми Close в сообщении о добавлении и Дальше`))break;
   }
   if(!await this.waitAds(tabId,'assigned',5000,primary.fbName)){
    this.roleFailures.push(primary.fbName);this.push('После Close имя не найдено в списке ролей.');break;
   }
   this.push(`${secondary.name}: ${primary.fbName} — найден в списке ролей после назначения`);
   this.bridge.emit();
   await this.delay(800);
  }
  this.jobs.delete(secondary.id);
 }
 frames(wc){
  try{return [...new Set([wc.mainFrame,...(wc.mainFrame.framesInSubtree||[])])].filter(Boolean);}
  catch{return [];}
 }
 async openAddPeople(tabId){
  this.adsFrames.delete(tabId);
  return this.clickUntil(tabId,'add',6);
 }
 async dialogOpen(tabId){return !!(await this.ads(tabId,'dialog',undefined,false))?.done;}
 async framePoint(wc,frame,point){
  // DOM rectangles are local CSS pixels. Translate each frame boundary before
  // dispatching CDP input in the main viewport. Do not apply browser zoom here.
  let p={...point},current=frame;
  while(current!==wc.mainFrame){
   const parent=current.parent;
   if(!parent)throw Error('Фрейм отсоединён');
   const index=await current.executeJavaScript(`(() => {for(let i=0;i<parent.length;i++)if(parent[i]===window)return i;return -1;})()`);
   if(index<0)throw Error('Не найден родитель фрейма');
   p=await parent.executeJavaScript(`(() => {
    const el=[...document.querySelectorAll('iframe,frame')].find(e=>e.contentWindow===window.frames[${JSON.stringify(index)}]);
    if(!el)return null;
    const r=el.getBoundingClientRect(),style=getComputedStyle(el);
    // Rotated/skewed frames need a full transform matrix; refuse a guessed click.
    if(style.transform && style.transform!=='none')return null;
    const sx=r.width/el.offsetWidth,sy=r.height/el.offsetHeight;
    const x=r.left+(el.clientLeft+${JSON.stringify(p.x)})*sx;
    const y=r.top+(el.clientTop+${JSON.stringify(p.y)})*sy;
    if(x<0||y<0||x>=innerWidth||y>=innerHeight||document.elementFromPoint(x,y)!==el)return null;
    return {x,y};
   })()`);
   if(!p)throw Error('Фрейм перекрыт или вне экрана');
   current=parent;
  }
  return p;
 }
 async clickAt(wc,x,y){
  if(this.stopped)return;
  this.checkRoleSkip();
  wc.focus();
  // Fallback only when CDP cannot be attached, never after a partial click.
  try{if(!wc.debugger.isAttached())wc.debugger.attach('1.3');}
  catch{
   const zoom=wc.getZoomFactor?.()||1,point={x:Math.round(x*zoom),y:Math.round(y*zoom)};
   wc.sendInputEvent({type:'mouseMove',...point});
   wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...point});
   wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...point});
   return;
  }
  await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
  try{await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});}
  finally{await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});}
 }
 async focusFriendField(tabId){return this.waitAds(tabId,'field',6000);}
 async typeText(tabId,text){
  if(this.stopped)return false;
  const wc=this.bridge.contents(tabId);
  if(!wc || !(await this.ads(tabId,'focused',undefined,false))?.done)return false;
  wc.focus();
  // Legacy autocomplete observes keyboard events, not just an inserted value.
  // Each key carries its text once; do not also call insertText for that key.
  try{if(!wc.debugger.isAttached())wc.debugger.attach('1.3');}
  catch{this.push('Не удалось подключить ввод клавиатуры');return false;}
  try{
   for(const ch of text){
    if(this.stopped)return false;
    await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyDown',key:ch,text:ch});
    await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyUp',key:ch});
    await this.delay(70);
   }
  }catch(error){if(error instanceof ClosedSetupTab||error instanceof NextSetupProfile)throw error;this.push('Ошибка ввода имени: '+String(error));return false;}
  return this.waitAds(tabId,'typed',3000,text);
 }
 async activateSuggestions(tabId,name){
  for(let attempt=0;attempt<3&&!this.stopped;attempt++){
   // Keep an already-open list open; clicking it again may toggle it closed.
   if((await this.ads(tabId,'suggestions',name,false))?.done)return true;
   await this.delay(attempt===0?500:800);
   if((await this.ads(tabId,'suggestions',name,false))?.done)return true;
   if(attempt>0)await this.ads(tabId,'field-blur',undefined,false);
   const result=await this.ads(tabId,'field-click');
   const reached=result?.clicked && await this.waitAds(tabId,'field-clicked',1500);
   this.push(`Enter a friend: попытка ${attempt+1}, клик ${reached?'получен полем':'не подтверждён полем'}`);
   if(reached && await this.waitAds(tabId,'suggestions',3000,name))return true;
  }
  this.push('Подсказка под Enter a friend не появилась');
  return false;
 }
 async waitAds(tabId,step,timeout=4000,name){
  const until=this.clock()+timeout;
  do{
   if(this.stopped)return false;
   const result=await this.ads(tabId,step,name,false);
   if(result?.done)return true;
   await this.delay(250);
  }while(this.clock()<until);
  return false;
 }
 async clickUntil(tabId,step,tries,name){
  const checks={add:'dialog',role:'role-ready',pick:'picked',confirm:'confirmed',close:'closed'};
  const check=checks[step];
  for(let i=0;i<tries&&!this.stopped;i++){
   if(check && (await this.ads(tabId,check,name,false))?.done)return true;
   const result=await this.ads(tabId,step,name);
   if(result?.error){this.push(`${step}: ${result.error}`);return false;}
   // A located point means only that input was sent, not that the step passed.
   if(check && await this.waitAds(tabId,check,step==='confirm'?8000:step==='add'||step==='pick'?4000:1400,name))return true;
   if(!check && result?.done)return true;
   if(['confirm','pick'].includes(step) && result?.clicked)return false;
   await this.delay(300);
  }
  this.push(`${step}: результат шага не подтверждён`);
  return false;
 }
 async ads(tabId,step,name,click=true){
  const wc=this.bridge.contents(tabId);
  if(!wc || this.stopped)return {done:false};
  const pinned=this.adsFrames.get(tabId);
  const frames=pinned && !['policy','add','already','assigned'].includes(step)?[pinned]:this.frames(wc);
  let last={done:false};
  for(const frame of frames){
   let result;
   try{result=await frame.executeJavaScript(adsScript(step,name));}
   catch(error){if(error instanceof ClosedSetupTab||error instanceof NextSetupProfile)throw error;last={done:false,hint:String(error)};continue;}
   if(result?.done){
    if(step==='dialog')this.adsFrames.set(tabId,frame);
    return result;
   }
   if(result?.pointer && click){
    try{
     const p=await this.framePoint(wc,frame,result.pointer);
     await this.clickAt(wc,p.x,p.y);
     return {...result,clicked:true};
    }catch(error){if(error instanceof ClosedSetupTab||error instanceof NextSetupProfile)throw error;return {done:false,error:String(error)};}
   }
   last=result||last;
  }
  return last;
 }
 async visit(tabId,fbId,action){
  await this.bridge.navigate(tabId,'https://www.facebook.com/profile.php?id='+encodeURIComponent(fbId));
  let result=await this.wait(tabId,action);
  // Retry a read-only lookup, but never blindly replay Confirm: a click
  // may have succeeded while the Facebook UI has not reported friendship yet.
  if(result.code==='timeout' && action!=='send' && !result.acceptAttempted){
   await this.bridge.navigate(tabId,'https://www.facebook.com/profile.php?id='+encodeURIComponent(fbId));
   result=await this.wait(tabId,action);
  }
  return result;
 }
 wait(tabId,action){
  return new Promise((resolve,reject)=>{
   const started=Date.now();let hint='';
   const send=action==='send',accept=action==='accept';
   let clicked=false,clickedAt=0;
   let responded=false,respondedAt=0,confirmed=false,confirmedAt=0;
   let respondFallback=false,confirmFallback=false;
   const finish=(code,more={})=>resolve({code,hint,...more});
   const tick=async()=>{
    if(this.stopped)return finish('stopped');
    let wc;try{wc=this.bridge.contents(tabId);}catch(error){return reject(error);}
    if(!wc)return finish('missing');
    try{
     const result=await wc.executeJavaScript(setupScript(action));
     if(result?.hint)hint=result.hint;
     if(result?.done){
      // A pending/confirmed request must never be interpreted as "needs-send"
      // just because Facebook briefly re-renders an Add friend control.
      if(!(accept&&result.done==='needs-send'&&(responded||confirmed)))return finish(result.done);
     }
     if(accept&&result?.kind){
      const kind=result.kind;
      if((kind==='respond'&&!responded&&!confirmed)||(kind==='confirm'&&!confirmed)){
       // Address the action inside THIS profile's webview. Background
       // sendInputEvent / focus-based coordinate clicks are not reliable.
       const pressed=await wc.executeJavaScript(setupScript('accept-click-'+kind));
       if(pressed?.clicked&&pressed.kind===kind){
        if(kind==='respond'){responded=true;respondedAt=Date.now();}
        else{confirmed=true;confirmedAt=Date.now();}
        hint='Нажата '+kind+' («'+String(pressed.label||'').slice(0,65)+'»); ожидаем результат';
        this.push('СЕТАП: '+hint);this.bridge.emit();
       }else if(pressed?.error){hint=String(pressed.error).slice(0,100);}
       else hint='Кнопка '+kind+' изменилась до нажатия';
      }
     }
     // A synthetic DOM click does not guarantee that Meta handled the event.
     // If the SAME action remains visible, try one real mouse click in the
     // primary profile, after focusing that profile and re-reading its point.
     if(accept&&result?.pointer&&result?.kind){
      const kind=result.kind;
      const retryRespond=kind==='respond'&&responded&&!confirmed&&!respondFallback&&Date.now()-respondedAt>2400;
      const retryConfirm=kind==='confirm'&&confirmed&&!confirmFallback&&Date.now()-confirmedAt>3200;
      if(retryRespond||retryConfirm){
       if(retryRespond)respondFallback=true;else confirmFallback=true;
       const owner=this.tabRecords.get(tabId);
       if(owner)this.bridge.focus?.(owner.id,tabId);
       const fresh=await wc.executeJavaScript(setupScript(action));
       if(fresh?.kind===kind&&fresh.pointer){
        await this.clickAt(wc,fresh.pointer.x,fresh.pointer.y);
        if(retryRespond)respondedAt=Date.now();else confirmedAt=Date.now();
        hint='Повторное физическое нажатие '+kind+' в активном профиле; ждём результата';
        this.push('СЕТАП: '+hint);this.bridge.emit();
       }
      }
     }
     if(result?.pointer && (!send || !clicked) && !accept){
      if(send){
       const pressed=await wc.executeJavaScript(setupScript('send-click'));
       if(pressed?.clicked){
        clicked=true;clickedAt=Date.now();
        this.push('СЕТАП: нажали кнопку «'+String(pressed.label||'Add friend').slice(0,70)+'»');
       }else if(pressed?.done)return finish(pressed.done);
       else hint=pressed?.error||pressed?.hint||'кнопка исчезла перед нажатием';
      }else await this.clickAt(wc,result.pointer.x,result.pointer.y);
     }
    }catch(error){if(error instanceof ClosedSetupTab)return reject(error);hint=String(error).slice(0,100);}
    if(send && (clicked ? Date.now()-clickedAt>4500 : Date.now()-started>8500))
     return finish('timeout',{hint:clicked?'Команда нажатия отправлена, но статус заявки не изменился: '+hint:hint});
    if(accept){
     if(confirmed&&Date.now()-confirmedAt>7000)
      return finish('timeout',{acceptAttempted:true,hint:'Confirm нажата, но статус «Friends» в шапке профиля не подтвердился. Проверь вручную.'});
     if(responded&&!confirmed&&Date.now()-respondedAt>7000)
      return finish('timeout',{acceptAttempted:true,hint:'Respond нажата, но Confirm не найдена. Проверь вручную.'});
    }
    if(!send&&Date.now()-started>18000)return finish('timeout',{acceptAttempted:responded||confirmed});
    setTimeout(tick,send?450:accept?600:1000);
   };
   setTimeout(tick,send?600:1500);
  });
 }
 async delay(ms){await new Promise(r=>setTimeout(r,ms));await this.checkpoint();}
}

for(const [method,fallback] of [['visit',{code:'stopped'}],['facebookName',''],['ensurePolicy',false],['ads',{done:false}],['typeText',false]]){
 const original=SetupRunner.prototype[method];
 SetupRunner.prototype[method]=async function(...args){
  const result=await this.step(()=>{
   if(['ads','typeText','visit'].includes(method)&&this.resumeTabs.has(args[0])){
    const owner=[...this.jobs].find(([,job])=>job.tabId===args[0]);
    if(owner)this.bridge.focus?.(owner[0],args[0]);
    this.resumeTabs.delete(args[0]);
   }
   return original.apply(this,args);
  });
  return result===undefined?fallback:result;
 };
}

for(const method of ['visit','facebookName','assignAdmins']){
 const original=SetupRunner.prototype[method];
 SetupRunner.prototype[method]=async function(...args){
  let failures=0;
  while(!this.stopped){
   if(!await this.checkpoint()||this.stopped)return method==='visit'?{code:'stopped'}:undefined;
   try{return await original.apply(this,args);}
   catch(error){
    if(!(error instanceof ClosedSetupTab))throw error;
    if(++failures>3)throw Error('Рабочая вкладка закрылась повторно. Останови сетап и проверь профиль.');
    if(this.stopped)return method==='visit'?{code:'stopped'}:undefined;
    if(!await this.checkpoint()||this.stopped)return method==='visit'?{code:'stopped'}:undefined;
    if(method==='visit')await this.step(()=>this.recoverTab(error.tabId));
    else{
     // These methods open their own page at entry. Restart the current profile,
     // checking existing assignments rather than replaying Confirm.
     this.adsFrames.delete(error.tabId);this.tabRecords.delete(error.tabId);this.tabAliases.delete(error.tabId);
     this.push('Рабочая вкладка закрыта: открываю страницу заново и проверяю выполненные действия.');this.bridge.emit();
    }
   }
  }
  return method==='visit'?{code:'stopped'}:undefined;
 };
}

// Keep the profile boundary outside recovery: a manual advance must never
// restart the old profile, nor run the next one until the old work unwinds.
const assignAdminsWithRecovery=SetupRunner.prototype.assignAdmins;
SetupRunner.prototype.assignAdmins=async function(person,targets){
 const role={id:person.id,skip:false};this.activeRole=role;
 this.status.canNextProfile=true;this.status.roleProfileName=person.name;this.bridge.emit();
 try{await assignAdminsWithRecovery.call(this,person,targets);this.checkRoleSkip();}
 catch(error){
  if(!(error instanceof NextSetupProfile))throw error;
  (this.manualRoles??=[]).push(person.name);
  this.push(`${person.name}: переход к следующему профилю вручную. Назначения автоматически не проверены.`);
 }finally{
  this.jobs.delete(person.id);this.activeRole=null;
  this.status.canNextProfile=false;this.status.roleProfileName=undefined;this.bridge.emit();
 }
};
