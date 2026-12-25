import {bmCheckScript} from './bm-check-dom.mjs';
export class BMCheckRunner{
 constructor(deps){this.deps=deps;this.jobs=new Map();this.statuses=new Map();}
 running(){return this.jobs.size>0;}
 status(id){return this.statuses.get(id);}
 update(j,message){this.statuses.set(j.profileId,{running:true,message,phase:j.phase});this.deps.emit();}
 stop(id,message,result='unknown'){
  const j=this.jobs.get(id);if(!j)return;clearTimeout(j.timer);this.jobs.delete(id);
  this.statuses.set(id,{running:false,message,result,success:true});this.deps.emit();
 }
 start(profileId){
  const j={profileId,phase:'open',since:Date.now(),started:Date.now()};
  j.tabId=this.deps.open(profileId,'https://www.facebook.com/business-support-home/');
  if(!j.tabId)throw Error('Вкладка проверки недоступна.');
  this.jobs.set(profileId,j);this.update(j,'Чек БМ: открываем Business Support Home…');
  j.timer=setTimeout(()=>void this.tick(j),1000);
 }
 async tick(j){
  if(this.jobs.get(j.profileId)!==j)return;
  if(!this.deps.isCurrent(j)){this.stop(j.profileId,'Не проверен: профиль или вкладка переключены.');return;}
  if(Date.now()-j.started>90000){this.stop(j.profileId,'Не удалось определить статус: страница не загрузилась или неизвестный дизайн/язык.');return;}
  try{
   const wc=this.deps.contents(j);if(!wc)throw Error('Нет вкладки');
   if(!wc.isLoading?.()){
    const r=await wc.executeJavaScript(bmCheckScript(j),true);
    if(this.jobs.get(j.profileId)!==j||j.paused)return;
    if(!this.deps.isCurrent(j)){this.stop(j.profileId,'Не проверен: вкладка переключена.');return;}
    if(r?.done){
     // Require the same rendered result on two polls to avoid partial-load positives.
     const key=JSON.stringify([r.result,r.message]);
     if(j.candidate===key){this.stop(j.profileId,r.message,r.result);return;}j.candidate=key;
    }else j.candidate=null;
    if(r?.phase)j.phase=r.phase;
    if(r?.backdropAttempts){j.backdropAttempts=r.backdropAttempts;j.backdropClickedAt=r.backdropClickedAt;}
    if(r?.tipAttempts){j.tipAttempts=r.tipAttempts;j.tipClickedAt=r.tipClickedAt;}
    if(r?.pointer){
     const z=wc.getZoomFactor?.()||1,{x,y}=r.pointer;
     if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0)throw Error('Кнопка недоступна');
     this.deps.focus?.();wc.focus();const p={x:Math.round(x*z),y:Math.round(y*z)};
     wc.sendInputEvent({type:'mouseMove',...p});wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...p});wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...p});
    }
    this.update(j,r?.message||'Чек БМ: ожидаем…');
   }
  }catch{if(this.jobs.get(j.profileId)===j)this.stop(j.profileId,'Не удалось проверить: ошибка чтения страницы.');return;}
  if(this.jobs.get(j.profileId)===j)j.timer=setTimeout(()=>void this.tick(j),1200);
 }
}
