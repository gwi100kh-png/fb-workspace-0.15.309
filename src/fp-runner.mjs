import {FP_NAMES,FP_URL} from './fp-names.mjs';
import {fpScript} from './fp-dom.mjs';
export const FP_CREATE_TRANSITION_TIMEOUT_MS=5000;
// Under heavy multi-window load Chromium may still be navigating after 5 s.
// The first five seconds are measured AFTER the Create Page click returns.
export const FP_CREATE_LOADING_GRACE_MS=20000;
export const FP_CREATE_SETTLE_MS=5000;
export class FPRunner{
 constructor(deps){this.deps=deps;this.jobs=new Map();this.statuses=new Map();}
 status(id){return this.statuses.get(id);}
 running(){return this.jobs.size>0;}
 update(job,message){const previous=this.status(job.profileId);if(previous?.running&&previous.phase===job.phase&&previous.message===message)return;this.statuses.set(job.profileId,{running:true,name:job.name,phase:job.phase,created:!!job.created,message});this.deps.emit();}
 stop(id,message,success=false,{skipFarmAction=false}={}){
  const job=this.jobs.get(id);if(!job)return;
  if(job.timer)clearTimeout(job.timer);
  if(job.createTimer)clearTimeout(job.createTimer);
  this.jobs.delete(id);
  this.statuses.set(id,{...this.status(id),name:job.name,phase:job.phase,created:!!job.created,running:false,message,success,skipFarmAction:!!(skipFarmAction&&!job.created)});
  this.deps.emit();
 }
 // The first watchdog fires after 5 s; a separate, *fresh* DOM probe
 // decides whether the next screen exists. Give React a short settling window
 // before auto-skipping: a delayed wizard must never be labelled "not created"
 // merely because the previous asynchronous observation was stale.
 async createDeadline(job){
  if(this.jobs.get(job.profileId)!==job||job.transitioned||job.created)return;
  if(!['creating','transition-check'].includes(job.phase)||job.createProbePending)return;
  const elapsed=Date.now()-(job.createSubmittedAt||Date.now());
  const wc=this.deps.contents(job);
  const retry=ms=>{if(this.jobs.get(job.profileId)===job)job.createTimer=setTimeout(()=>void this.createDeadline(job),ms);};
  if((job.createPending||wc?.isLoading?.())&&elapsed<FP_CREATE_LOADING_GRACE_MS){retry(800);return;}
  if(!wc){this.stop(job.profileId,'FP: рабочая вкладка недоступна. Проверь результат вручную.');return;}
  job.createProbePending=true;
  const currentPhase=job.phase;
  try{
   // This script only observes the already submitted form/wizard. It never
   // presses Create Page again, or any of the onboarding buttons.
   const result=await wc.executeJavaScript(fpScript({phase:currentPhase,name:job.name}),true);
   if(this.jobs.get(job.profileId)!==job||job.phase!==currentPhase||job.transitioned)return;
   if(result?.stop){this.stop(job.profileId,result.message,false,{skipFarmAction:result.skipFarmAction===true});return;}
   job.createLastCheckedAt=Date.now();
   if(result?.transitioned||/^onboard[1-9][0-9]*$/.test(result?.phase||'')){
    job.transitioned=true;
    if(job.createTimer)clearTimeout(job.createTimer);
    job.createTimer=null;
    job.phase=result.phase;
    job.since=Date.now();
    this.update(job,result.message||'Следующий экран FP открыт. Продолжаем Next / Skip / Done…');
    return;
   }
   if(result?.phase==='transition-check'||result?.phase==='creating'){
    job.phase=result.phase;
    job.since=Date.now();
    this.update(job,result.message||'Проверяем следующий экран после Create Page…');
    // The form just disappeared. Confirm that new screen on a second pass
    // before ever treating a timeout as a creation failure.
    if(result.phase==='transition-check'&&currentPhase==='creating'){retry(800);return;}
   }
   // Facebook can display Step 1 several seconds *after* its initial HTML
   // finishes loading. Re-observe the live DOM instead of trusting the timer.
   if(Date.now()-(job.createSubmittedAt||Date.now())<FP_CREATE_TRANSITION_TIMEOUT_MS+FP_CREATE_SETTLE_MS){
    retry(800);return;
   }
   this.stop(job.profileId,'FP не создано: после Create Page следующий экран не появился (проверили страницу после ожидания).',false,{skipFarmAction:true});
  }catch{
   if(this.jobs.get(job.profileId)!==job||job.phase!==currentPhase)return;
   if(elapsed<FP_CREATE_LOADING_GRACE_MS){retry(800);return;}
   // A failed Electron inspection is *not* proof Facebook rejected creation.
   this.stop(job.profileId,'FP: не удалось проверить переход после Create Page. Проверь вкладку вручную.');
  }finally{job.createProbePending=false;}
 }
 beginCreateDeadline(job){
  if(job.createSubmittedAt)return;
  job.createSubmittedAt=Date.now();
  if(job.createTimer)clearTimeout(job.createTimer);
  job.createTimer=setTimeout(()=>void this.createDeadline(job),FP_CREATE_TRANSITION_TIMEOUT_MS);
 }

 stopAll(){for(const id of this.jobs.keys())this.stop(id,'Остановлено. Уже созданная страница сохраняется.');}
 start(profileId,repeatName){
  if(this.running())throw Error('Создание FP уже выполняется. Дождись завершения или нажми Стоп.');
  const name=repeatName&&FP_NAMES.includes(repeatName)?repeatName:FP_NAMES[this.deps.randomIndex(FP_NAMES.length)];
  const job={profileId,name,tabId:'',phase:'open',since:Date.now(),started:Date.now(),created:false};
  this.jobs.set(profileId,job);
  try{job.tabId=this.deps.open(profileId,FP_URL);if(!job.tabId)throw Error('Не удалось открыть вкладку FP.');}
  catch(error){this.jobs.delete(profileId);throw error;}
  this.update(job,`Открываем Pages. Название: ${name}.`);
  job.timer=setTimeout(()=>void this.tick(job),1000);
 }
 async tick(job){
  if(this.jobs.get(job.profileId)!==job)return;
  if(!this.deps.isCurrent(job)){this.stop(job.profileId,'Остановлено: рабочая вкладка закрыта или профиль переключён. Уже созданная FP сохраняется.');return;}
  const wc=this.deps.contents(job);
  if(!wc){this.stop(job.profileId,'Рабочая вкладка недоступна. Проверь результат перед новым запуском.');return;}
  if(Date.now()-job.since>180000||Date.now()-job.started>900000){this.stop(job.profileId,`Нет перехода на следующий экран (${job.phase}). Проверь вкладку; страница могла уже создаться.`);return;}
  const before=job.phase;
  try{
   if(wc.isLoading?.()||(wc.getURL&&(!wc.getURL()||wc.getURL()==='about:blank'))){job.timer=setTimeout(()=>void this.tick(job),800);return;}
   // Persist the irreversible click intent before awaiting page execution.
   // Lost navigation responses must never result in a second Create Page click.
   if(before==='submit'){job.phase='creating';job.since=Date.now();}
   if(before==='press-done'){
    // Record the final-click intent BEFORE awaiting Electron. A navigation
    // may destroy its JS context and lose the result of a successful Done.
    // This is NOT a success; only the subsequently changed page can confirm.
    job.phase='done-pending';job.doneClicked=true;job.doneAt=Date.now();
   }
   // Send only DOM-step data. Timer handles must never be serialized into
   // the page script (they contain circular Node.js references).
   job.createPending=before==='submit'||before==='creating'||before==='transition-check';
   const result=await wc.executeJavaScript(fpScript({phase:before,name:job.name,categoryMode:job.categoryMode,category:job.category,lastScreen:job.lastScreen,lastClickAt:job.lastClickAt,lastClickRetries:job.lastClickRetries,doneScreen:job.doneScreen,donePath:job.donePath,confirmScreen:job.confirmScreen}),true);
   job.createPending=false;
   if(this.jobs.get(job.profileId)!==job)return;
   if(before==='submit'&&result?.phase==='creating')this.beginCreateDeadline(job);
   if(before==='creating'||before==='transition-check')job.createLastCheckedAt=Date.now();
   if(result?.stop){this.stop(job.profileId,result.message,false,{skipFarmAction:result.skipFarmAction===true});return;}
   // The transition merely starts onboarding: never publish FP as created
   // before Done has been clicked and a subsequent page change was observed.
   if(result?.transitioned||/^onboard[1-9][0-9]*$/.test(result?.phase||'')){
    job.transitioned=true;
    if(job.createTimer)clearTimeout(job.createTimer);
    job.createTimer=null;
   }
   if(before==='press-done'&&result?.phase==='press-done'){
    // Done is not yet clickable; nothing was clicked. Try again later.
    job.phase='press-done';job.doneClicked=false;
   }
   if(result?.done){
    if(result.created!==true||!job.doneClicked){this.stop(job.profileId,'FP: завершение не подтверждено после Done.',false);return;}
    job.created=true;
    this.deps.created?.(job.profileId,job.name);
    this.stop(job.profileId,result.message,true);
    return;
   }
   if(result?.pointer){
    if(before!=='category'||!this.deps.isCurrent(job))throw Error('Рабочая вкладка изменилась.');
    const {x,y}=result.pointer,zoom=wc.getZoomFactor?.()||1;
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||!Number.isFinite(zoom)||zoom<=0)throw Error('Некорректная позиция категории.');
    this.deps.focus?.();wc.focus();
    const point={x:Math.round(x*zoom),y:Math.round(y*zoom)};
    wc.sendInputEvent({type:'mouseMove',...point});
    wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...point});
    wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...point});
   }
   if(result?.categoryMode)job.categoryMode=result.categoryMode;
   if(result?.category)job.category=result.category;
   if(result?.lastScreen)job.lastScreen=result.lastScreen;
   if(result?.lastClickAt)job.lastClickAt=result.lastClickAt;
   if(Number.isFinite(result?.lastClickRetries))job.lastClickRetries=result.lastClickRetries;
   if(result?.doneClicked){job.doneClicked=true;job.doneScreen=result.doneScreen;job.donePath=result.donePath;job.doneAt=Date.now();}
   if(result?.confirmScreen)job.confirmScreen=result.confirmScreen;
   if(result?.phase&&result.phase!==job.phase){job.phase=result.phase;job.since=Date.now();}
   this.update(job,result?.message||'Ожидаем Facebook…');
  }catch{
   job.createPending=false;
   if(this.jobs.get(job.profileId)!==job)return;
   if(job.phase==='creating'||job.phase==='transition-check'){
    // Navigation can abort executeJavaScript after the click succeeded.
    if(before==='submit')this.beginCreateDeadline(job);
    // Facebook can navigate in the same moment as Create Page is clicked.
    // executeJavaScript then rejects, but this is not creation failure:
    // inspect the new screen on subsequent ticks without resubmitting.
    this.update(job,'Переход после Create Page прервал ответ Electron. Ожидаем следующий экран без повторного нажатия…');
    job.timer=setTimeout(()=>void this.tick(job),800);return;
   }
   if(/^onboard[1-9][0-9]*$/.test(job.phase)||['press-done','done-pending','done-confirm'].includes(job.phase)){
    // React-driven navigation can interrupt an in-page click. Re-read the
    // current screen without resubmitting Create Page or marking FP created.
    this.update(job,'Переключение экрана прервало ответ Electron. Проверяем следующий шаг настройки…');
    job.timer=setTimeout(()=>void this.tick(job),800);return;
   }
   this.stop(job.profileId,'Не удалось выполнить шаг. Проверь открытую вкладку; уже выполненные действия сохраняются.');return;
  }
  job.timer=setTimeout(()=>void this.tick(job),800);
 }
}
