import {bmScript,splitOwner} from './bm-dom.mjs';
export class BMRunner{
 constructor(deps){this.deps=deps;this.jobs=new Map();this.statuses=new Map();}
 running(){return this.jobs.size>0;}
 status(id){return this.statuses.get(id);}
 update(j,message){const previous=this.status(j.profileId);if(previous?.running&&previous.phase===j.phase&&previous.message===message)return;this.statuses.set(j.profileId,{running:true,name:j.name,phase:j.phase,message});this.deps.emit();}
 stop(id,message,success=false){const j=this.jobs.get(id);if(!j)return;clearTimeout(j.timer);this.jobs.delete(id);this.statuses.set(id,{...this.status(id),running:false,message,success});this.deps.emit();}
 stopAll(){for(const id of this.jobs.keys())this.stop(id,'BM остановлен. Выполненные действия сохраняются.');}
 start(profileId,url,name,email){
  if(this.running())throw Error('Создание BM уже выполняется.');
  const j={profileId,name,email,phase:'owner',since:Date.now(),started:Date.now()};j.tabId=this.deps.open(profileId,url);if(!j.tabId)throw Error('Вкладка недоступна.');this.jobs.set(profileId,j);this.update(j,'BM: читаем имя владельца профиля…');j.timer=setTimeout(()=>void this.tick(j),1000);
 }
 async tick(j){
  if(this.jobs.get(j.profileId)!==j)return;
  if(!this.deps.isCurrent(j)){this.stop(j.profileId,'BM остановлен: профиль или вкладка переключены.');return;}
  if(Date.now()-j.since>120000||Date.now()-j.started>900000){this.stop(j.profileId,['submitted','confirming'].includes(j.phase)?'BM: результат Create не подтверждён. Проверь Ads Manager перед новым запуском.':`BM: нет перехода (${j.phase}). Проверь открытый экран.`);return;}
  try{
   const wc=this.deps.contents(j);if(!wc)throw Error('Нет вкладки');
   // A reload during the initial Ads Manager gate restarts the full five-second wait.
   if(j.phase==='ads-wait'&&wc.isLoading?.())j.adsReadyAt=0;
   if(j.phase==='owner'||!wc.isLoading?.()){
    const r=await wc.executeJavaScript(bmScript(j),true);
    if(this.jobs.get(j.profileId)!==j)return;
    if(!this.deps.isCurrent(j)){this.stop(j.profileId,'BM остановлен: вкладка переключена.');return;}
    if(r?.stop||r?.done){this.stop(j.profileId,r.message,!!r.done&&!r.stop);return;}
    if(r?.owner)Object.assign(j,splitOwner(r.owner));
    // Start the timer only after the renderer confirms document.readyState=complete.
    // Restart the window if the Ads Manager SPA is not visibly ready yet.
    if(j.phase==='ads-wait'&&r?.adsPending)j.adsReadyAt=0;
    if(j.phase==='ads-wait'&&r?.adsReady&&!j.adsReadyAt)j.adsReadyAt=Date.now();
    if(r?.phase&&r.phase!==j.phase){j.phase=r.phase;j.since=Date.now();}
    if(r?.tipDismissed)j.tipDismissed=true;
    if(r?.pointer){
     const {x,y}=r.pointer,z=wc.getZoomFactor?.()||1;if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0)throw Error('Кнопка недоступна');
     // The submitted phase is stored BEFORE native input; never retry Create.
     this.deps.focus?.();wc.focus();const p={x:Math.round(x*z),y:Math.round(y*z)};
     wc.sendInputEvent({type:'mouseMove',...p});wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...p});wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...p});
    }
    this.update(j,r?.message||'BM: ожидаем Facebook…');
    if(r?.navigate)await wc.loadURL(r.navigate);
   }
  }catch{if(this.jobs.get(j.profileId)===j)this.stop(j.profileId,['submitted','confirming'].includes(j.phase)?'BM: ответ после Create/Confirm потерян. Проверь результат перед повторным запуском.':'BM: шаг не выполнен. Проверь открытую вкладку.');return;}
  if(this.jobs.get(j.profileId)===j)j.timer=setTimeout(()=>void this.tick(j),1000);
 }
}
