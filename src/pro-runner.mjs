import {proScript,proTargetCheck} from './pro-dom.mjs';
export class ProRunner {
 constructor(deps){this.deps=deps;this.jobs=new Map();this.statuses=new Map();}
 running(){return this.jobs.size>0;}
 status(id){return this.statuses.get(id);}
 update(j,message){const previous=this.status(j.profileId);if(previous?.running&&previous.phase===j.phase&&previous.message===message)return;this.statuses.set(j.profileId,{running:true,phase:j.phase,message});this.deps.emit();}
 stop(id,message,success=false){const j=this.jobs.get(id);if(!j)return;clearTimeout(j.timer);this.jobs.delete(id);this.statuses.set(id,{...this.status(id),running:false,message,success});this.deps.emit();}
 stopAll(){for(const id of this.jobs.keys())this.stop(id,'Pro остановлен. Выполненные изменения сохраняются.');}
 start(profileId,url){
  if(this.running())throw Error('Pro уже выполняется.');
  const u=new URL(url);if(!['www.facebook.com','web.facebook.com'].includes(u.hostname)||u.pathname!=='/profile.php'||!/^\d+$/.test(u.searchParams.get('id')||''))throw Error('Не удалось определить ссылку профиля.');
  const j={profileId,url,phase:'menu',since:Date.now(),started:Date.now()};
  j.tabId=this.deps.open(profileId,url);if(!j.tabId)throw Error('Вкладка недоступна.');
  this.jobs.set(profileId,j);this.update(j,'Pro: открываем профиль…');j.timer=setTimeout(()=>void this.tick(j),1000);
 }
 async tick(j){
  if(this.jobs.get(j.profileId)!==j)return;
  if(!this.deps.isCurrent(j)){this.stop(j.profileId,'Pro остановлен: профиль или вкладка переключены.');return;}
  if(Date.now()-j.since>90000||Date.now()-j.started>900000){this.stop(j.profileId,`Pro: нет перехода (${j.phase}). Проверь вкладку. Режим мог уже включиться.`);return;}
  try{
   const wc=this.deps.contents(j);if(!wc)throw Error('Вкладка недоступна');
   if(!wc.isLoading?.()){
    if(j.phase==='returning'){
     const u=new URL(wc.getURL());
     if(['www.facebook.com','web.facebook.com'].includes(u.hostname)&&!/^\/(login|checkpoint|challenge|recover)/.test(u.pathname)&&wc.getURL()===j.returnURL){this.stop(j.profileId,'Готово. Профессиональный режим включён, открыт профиль.',true);return;}
    }else{
     const r=await wc.executeJavaScript(proScript(j),true);
     if(this.jobs.get(j.profileId)!==j)return;
     if(!this.deps.isCurrent(j)){this.stop(j.profileId,'Pro остановлен: вкладка переключена.');return;}
     if(r?.stop){this.stop(j.profileId,r.message);return;}
     if(r?.returnProfile||r?.already){j.phase='returning';j.since=Date.now();this.update(j,r.message);await wc.loadURL(j.url);j.returnURL=wc.getURL();}
     else if(r?.pointer){
      const {x,y}=r.pointer,zoom=wc.getZoomFactor?.()||1;
      if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0)throw Error('Позиция кнопки недоступна');
      this.deps.focus?.();wc.focus();
      const ready=await wc.executeJavaScript(proTargetCheck,true);
      if(this.jobs.get(j.profileId)!==j)return;
      if(!this.deps.isCurrent(j)){this.stop(j.profileId,'Pro остановлен: вкладка переключена.');return;}
      if(ready!==true){this.update(j,'Pro: кнопка сместилась или перекрыта. Проверяем заново…');j.timer=setTimeout(()=>void this.tick(j),1000);return;}
      // Advance before input: lost responses must not repeat Turn on or Next.
      j.phase=r.phase;j.signature=r.signature;j.since=Date.now();
      const p={x:Math.round(x*zoom),y:Math.round(y*zoom)};
      wc.sendInputEvent({type:'mouseMove',...p});wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...p});wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...p});
      this.update(j,r.message);
     }else this.update(j,r?.message||'Pro: ожидаем Facebook…');
    }
   }
  }catch{if(this.jobs.get(j.profileId)===j)this.stop(j.profileId,'Pro: не удалось выполнить шаг. Проверь вкладку; режим мог уже включиться.');return;}
  if(this.jobs.get(j.profileId)===j)j.timer=setTimeout(()=>void this.tick(j),1000);
 }
}
