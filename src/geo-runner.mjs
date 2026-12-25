import {randomInt} from 'node:crypto';
import {COUNTRIES,geoFields,groupSearch,rankGroups,groupURL} from './geo-data.mjs';
import {geoScript} from './geo-dom.mjs';

export class GeoRunner{
 constructor(bridge){this.bridge=bridge;this.jobs=new Map();this.statuses=new Map();}
 status(id){return this.statuses.get(id);}
 running(id){return this.jobs.has(id);}
 publish(job,message){
  this.statuses.set(job.profileId,{running:this.jobs.has(job.profileId),success:!!job.success,paused:!!job.paused,canSkip:!!job.groupUrl&&job.phase.startsWith('group-'),city:job.city.name,phase:job.phase,message,locationsDone:!!job.locationsDone,results:[...job.results]});
  this.bridge.emit();
 }
 stop(id,message,success=false){const job=this.jobs.get(id);if(!job)return;clearTimeout(job.timer);this.jobs.delete(id);job.success=success;this.publish(job,message);}
 pause(id,message='Пауза. Помоги в открытой вкладке и нажми «Продолжить».'){
  const job=this.jobs.get(id);if(!job)return;clearTimeout(job.timer);job.revision=(job.revision||0)+1;
  if(!job.paused)job.pausedAt=Date.now();job.paused=true;this.publish(job,message);
 }
 continue(id){
  const job=this.jobs.get(id);if(!job||!job.paused)return;if(!this.bridge.isCurrent(job))throw Error('Верни вкладку выполняемой задачи.');
  job.until=Math.max(Date.now()+45000,job.until+Date.now()-job.pausedAt);job.phaseUntil=Date.now()+45000;
  if(job.phase.startsWith('current-'))this.phase(job,'current-open');
  if(job.phase.startsWith('hometown-'))this.phase(job,'hometown-open');
  job.paused=false;job.revision=(job.revision||0)+1;this.publish(job,'Продолжаем текущий шаг…');this.schedule(job);
 }
 skip(id){
  const job=this.jobs.get(id);if(!job||!job.groupUrl||!job.phase.startsWith('group-'))throw Error('Нет текущей группы для пропуска.');
  if(!this.bridge.isCurrent(job))throw Error('Верни вкладку выполняемой задачи.');
  clearTimeout(job.timer);if(job.paused)job.until+=Date.now()-job.pausedAt;
  job.until=Math.max(job.until,Date.now()+45000);job.paused=false;job.revision=(job.revision||0)+1;
  this.phase(job,'group-skip');this.publish(job,'Пропускаем текущую группу…');this.schedule(job);
 }
 start(raw){
  const data=geoFields(raw);if(this.running(data.profileId))throw Error('Настройка гео уже выполняется.');
  const old=this.status(data.profileId);
  const cities=(COUNTRIES[data.country]||COUNTRIES.AU).cities;
  const city=raw.retry&&old?cities.find(c=>c.name===old.city):cities[randomInt(cities.length)];
  if(!city)throw Error('Не удалось выбрать город.');
  const tabId=this.bridge.open(data.profileId,'https://www.facebook.com/me/');
  const job={...data,tabId,city,phase:'owner',owner:null,until:Date.now()+600000,phaseUntil:Date.now()+45000,results:[],queue:[],items:[],searchRound:0,scope:'city',locationsDone:false,verifiedReload:false,timer:null};
  this.jobs.set(job.profileId,job);this.publish(job,'Выбран '+city.name+'. Открываем личный профиль…');this.schedule(job);
 }
 schedule(job){if(this.jobs.get(job.profileId)===job&&!job.paused)job.timer=setTimeout(()=>void this.tick(job),850);}
 phase(job,phase){job.phase=phase;job.phaseUntil=Date.now()+45000;}
 async navigate(job,url){
  const wc=this.bridge.contents(job);if(!wc)throw Error('Вкладка закрыта.');
  // Navigation starts synchronously; its load promise must not block cancellation.
  Promise.resolve(wc.loadURL(url)).catch(()=>{if(this.jobs.get(job.profileId)===job)this.stop(job.profileId,'Не удалось загрузить Facebook. Проверь соединение и прокси.');});
 }
 async search(job,scope){
  job.scope=scope;job.groupUrl=null;job.groupName=null;job.rulesSubmitted=false;job.memberKnown=false;job.items=[];job.searchRound=0;job.searchStarted=Date.now();this.phase(job,'group-search');
  const url=groupSearch(scope,job.city,job.country);job.query=new URL(url).searchParams.get('q');
  await this.navigate(job,url);this.publish(job,'Ищем группы '+(scope==='city'?job.city.name:(COUNTRIES[job.country]?.label||job.country))+'…');
 }
 async nextGroup(job){
  if(job.queue.length){
   const next=job.queue.shift();job.groupUrl=next.url;job.groupName=next.name;job.groupMembers=next.members;job.rulesSubmitted=false;job.memberKnown=false;job.skipTries=0;job.waitTicks=0;job.searchReturns=0;
   this.phase(job,'group-rewind');
   const url=groupSearch(job.scope,job.city,job.country);if(this.bridge.contents(job)?.getURL()!==url)await this.navigate(job,url);
   this.publish(job,'Следующая группа в поиске: '+next.name);return;
  }
  if(job.scope==='city'&&job.countryGroups>0){await this.search(job,'country');return;}
  const joined=job.results.filter(r=>r.status==='joined').length,pending=job.results.filter(r=>r.status==='pending').length;
  this.stop(job.profileId,`Город сохранён: ${job.city.name}. Вступили: ${joined}; заявки: ${pending}. Обработано ${job.results.length} из максимум ${job.cityGroups+job.countryGroups} групп.`,true);
 }
 async tick(job){
  if(this.jobs.get(job.profileId)!==job||job.paused)return;
  const revision=job.revision||0;
  const wc=this.bridge.contents(job);
  if(!wc||!this.bridge.isCurrent(job)){this.stop(job.profileId,'Остановлено: профиль или вкладка переключены либо закрыты. Уже отправленные изменения не отменяются.');return;}
  if(Date.now()>job.until){this.pause(job.profileId,'Достигнуто время выполнения. Проверь страницу и нажми «Продолжить» или «Стоп».');return;}
  if(Date.now()>job.phaseUntil){
   if(job.phase.startsWith('group-')){job.skipTries=0;this.phase(job,'group-skip');this.publish(job,'Шаг не подтверждён. Закрываем плашку и пропускаем группу…');this.schedule(job);return;}
   this.pause(job.profileId,'Шаг не подтверждён. Помоги вручную и нажми «Продолжить».');return;
  }
  try{
   if(job.verifiedReload&&!job.reloadReady){this.schedule(job);return;}
   const url=wc.getURL();
   if(!url||url==='about:blank'){this.schedule(job);return;}
   const result=await wc.executeJavaScript(geoScript({phase:job.phase,owner:job.owner,city:job.city,country:job.country,query:job.query,groupUrl:job.groupUrl,groupName:job.groupName,rulesSubmitted:!!job.rulesSubmitted,memberKnown:!!job.memberKnown,skipTries:job.skipTries||0,waitTicks:job.waitTicks||0}));
   if(this.jobs.get(job.profileId)!==job||job.paused||(job.revision||0)!==revision)return;
   if(!this.bridge.isCurrent(job)){this.stop(job.profileId,'Остановлено при переключении профиля или вкладки.');return;}
   if(result?.returnSearch){
    if(!job.phase.startsWith('group-'))throw Error('Возврат вне поиска групп.');
    job.searchReturns=(job.searchReturns||0)+1;
    if(job.searchReturns>2){this.pause(job.profileId,'Facebook повторно уводит из поиска групп. Проверь вкладку и нажми «Продолжить».');return;}
    // Keep the selected group and queue; do not mark an unrelated Joined as success.
    this.phase(job,job.groupUrl?'group-rewind':'group-search');
    job.waitTicks=0;
    await this.navigate(job,groupSearch(job.scope,job.city,job.country));
    this.publish(job,result.message);this.schedule(job);return;
   }
   if(result?.stop||result?.pause){this.pause(job.profileId,result.message);return;}
   if(result?.owner){
    if(job.phase!=='owner'||!/^[a-zA-Z0-9._-]+$/.test(result.owner))throw Error('Не распознан личный профиль.');
    job.owner=result.owner;
   }
   if(result?.pointer){
    if(wc.getURL()!==url)throw Error('Страница изменилась перед нажатием.');
    if(!['current-choose','hometown-choose','current-save','hometown-save','group-card','group-open','group-confirm','group-rules-check','group-skip'].includes(job.phase)&&!(result.declineShare===true&&/^(current-|hometown-|verify$)/.test(job.phase)))throw Error('Неожиданный шаг нажатия.');
    const {x,y}=result.pointer,zoom=wc.getZoomFactor();
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>10000||y>10000||!Number.isFinite(zoom)||zoom<=0)throw Error('Некорректные координаты.');
    wc.focus();
    const point={x:Math.round(x*zoom),y:Math.round(y*zoom)};
    const groupAction=job.phase.startsWith('group-');
    if(groupAction&&result.phase)this.phase(job,result.phase);
    if(!groupAction||this.bridge.minimized?.())await wc.executeJavaScript(`document.elementFromPoint(${Math.round(x)},${Math.round(y)})?.click()`).catch(()=>{});
    if(!this.bridge.minimized?.()){
     wc.sendInputEvent({type:'mouseMove',...point});
     wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...point});
     wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...point});
    }
   }
   if(result?.rulesSubmitted)job.rulesSubmitted=true;
   if(result?.skipTries)job.skipTries=result.skipTries;
   if(result?.waitTicks!==undefined)job.waitTicks=result.waitTicks;
   if(result?.memberKnown)job.memberKnown=true;
   if(result?.phase&&result.phase!==job.phase)this.phase(job,result.phase);
   if(result?.navigate){
    const allowed=result.navigate==='https://www.facebook.com/me'||result.navigate==='https://www.facebook.com/'+encodeURIComponent(job.owner||'')+'/directory_personal_details'||result.navigate==='https://www.facebook.com/profile.php?id='+encodeURIComponent(job.owner||'')+'&sk=about_places';
    if(!allowed)throw Error('Неожиданный адрес профиля.');
    if(result.phase==='owner'){job.owner=null;this.phase(job,'owner');}
    await this.navigate(job,result.navigate);
   }
   if(result?.locationsDone){
    if(!job.verifiedReload){job.verifiedReload=true;job.reloadReady=false;job.phaseUntil=Date.now()+45000;wc.once('dom-ready',()=>{job.reloadReady=true;});wc.reload();this.publish(job,'Повторно проверяем сохранённые города после обновления…');this.schedule(job);return;}
    job.locationsDone=true;this.bridge.saved(job.profileId,job.country||'AU');
    if(job.cityGroups>0)await this.search(job,'city');
    else if(job.countryGroups>0)await this.search(job,'country');
    else {this.stop(job.profileId,'Текущий и родной город сохранены: '+job.city.name+'. Поиск групп выключен.');return;}
   }else if(result?.items){
    if(!Array.isArray(result.items))throw Error('Не распознаны результаты поиска.');
    job.items.push(...result.items.slice(0,50));
    // Several snapshots permit asynchronously loaded results to populate.
    job.searchRound++;
    if(job.searchRound<5||(!job.items.length&&Date.now()-job.searchStarted<20000)){this.phase(job,'group-scroll');}
    else{
     const limit=job.scope==='city'?job.cityGroups:job.countryGroups;
     job.queue=rankGroups(job.items,job.scope,job.city,job.results.map(r=>r.url),job.country).slice(0,limit);
     await this.nextGroup(job);
    }
   }else if(result?.skipped){
    job.results.push({name:job.groupName,url:job.groupUrl,status:'skipped',message:'Пропущено пользователем. Уже отправленные действия не отменяются.'});
    await this.nextGroup(job);
   }else if(result?.groupResult){
    if(!['joined','pending'].includes(result.groupResult)||!groupURL(job.groupUrl))throw Error('Не распознан результат вступления.');
    job.results.push({name:job.groupName,url:job.groupUrl,status:result.groupResult,members:job.groupMembers,participation:result.participation});
    await this.nextGroup(job);
   }else this.publish(job,result?.message||'Ожидаем Facebook…');
  }catch{
   if(this.jobs.get(job.profileId)!==job||job.paused||(job.revision||0)!==revision)return;
   this.pause(job.profileId,'Не удалось выполнить шаг. Проверь страницу; затем нажми «Продолжить» или пропусти группу.');return;
  }
  this.schedule(job);
 }
}
