import {photoScript} from './photo-dom.mjs';
export class PhotoRunner{
 constructor(deps){this.deps=deps;this.jobs=new Map();this.statuses=new Map();}
 running(){return this.jobs.size>0;}
 status(id){return this.statuses.get(id);}
 update(j,message){this.statuses.set(j.profileId,{running:true,phase:j.phase,message});this.deps.emit();}
 valid(j){if(this.jobs.get(j.profileId)!==j)return false;if(!this.deps.isCurrent(j)){this.stop(j.profileId,'Photo остановлен: профиль или вкладка переключены.');return false;}return true;}
 detach(j){
  if(!j.debugger)return;
  j.debugger.removeListener('message',j.listener);
  // This runner owns the attachment; detaching also clears chooser interception.
  try{if(j.debugger.isAttached())j.debugger.detach();}catch{}
  j.debugger=null;
 }
 stop(id,message,success=false){
  const j=this.jobs.get(id);if(!j)return;
  clearTimeout(j.timer);this.jobs.delete(id);this.detach(j);this.deps.release?.(j);
  this.statuses.set(id,{running:false,phase:j.phase,message,success});this.deps.emit();
 }
 stopAll(){for(const id of this.jobs.keys())this.stop(id,'Photo остановлен. Уже отправленное сохранение могло завершиться.');}
 start(profileId,url,photo){
  if(this.running())throw Error('Photo уже выполняется.');
  const u=new URL(url);if(u.origin!=='https://www.facebook.com'||u.pathname!=='/profile.php'||!/^\d+$/.test(u.searchParams.get('id')||''))throw Error('Photo: неверная ссылка профиля.');
  const j={profileId,url,photo,phase:'avatar',before:'',since:Date.now(),started:Date.now()};
  j.tabId=this.deps.open(profileId,url);if(!j.tabId)throw Error('Photo: вкладка недоступна.');
  this.jobs.set(profileId,j);this.update(j,'Photo: открываем профиль · '+photo.name);j.timer=setTimeout(()=>void this.tick(j),1000);
 }
 async intercept(j,wc){
  if(wc.debugger.isAttached())throw Error('Photo: закрой DevTools этой вкладки и повтори запуск.');
  wc.debugger.attach('1.3');j.debugger=wc.debugger;
  j.listener=(_event,method,params)=>{
   if(method==='Page.fileChooserOpened'&&this.valid(j)&&j.phase==='file'&&!j.fileNode){
    if(params.frameId!==j.frameId||params.mode!=='selectSingle'||!params.backendNodeId){j.fileError=true;return;}
    j.fileNode=params.backendNodeId;
   }
  };
  j.debugger.on('message',j.listener);
  await j.debugger.sendCommand('Page.enable');if(!this.valid(j))return;
  const tree=await j.debugger.sendCommand('Page.getFrameTree');if(!this.valid(j))return;
  j.frameId=tree.frameTree.frame.id;
  await j.debugger.sendCommand('Page.setInterceptFileChooserDialog',{enabled:true});
 }
 async tick(j){
  if(this.jobs.get(j.profileId)!==j)return;
  if(!this.deps.isCurrent(j)){this.stop(j.profileId,'Photo остановлен: профиль или вкладка переключены.');return;}
  if(Date.now()-j.since>120000||Date.now()-j.started>600000){this.stop(j.profileId,'Photo: нет подтверждения на шаге '+j.phase+'. Проверь страницу; автоматического повтора Save нет.');return;}
  try{
   const wc=this.deps.contents(j);if(!wc)throw Error('Photo: вкладка недоступна.');
   if(j.phase==='file'){
    if(j.fileError)throw Error('Photo: не удалось определить поле загрузки фотографии.');
    if(j.fileNode){
     if(!this.valid(j))return;
     await j.debugger.sendCommand('DOM.setFileInputFiles',{files:[j.photo.path],backendNodeId:j.fileNode});
     if(!this.valid(j))return;
     this.detach(j);j.phase='save';j.since=Date.now();this.update(j,'Photo: ожидаем предпросмотр · '+j.photo.name);
    }
   }else if(!wc.isLoading?.()){
    const r=await wc.executeJavaScript(photoScript(j),true);
    if(!this.valid(j)){if(this.jobs.get(j.profileId)===j)this.stop(j.profileId,'Photo: вкладка переключена.');return;}
    if(r?.stop){this.stop(j.profileId,r.message);return;}
    if(r?.done){this.stop(j.profileId,r.message,true);return;}
    if(r?.pointer){
     if(r.phase==='file'){await this.intercept(j,wc);if(!this.valid(j))return;}
     const {x,y}=r.pointer,zoom=wc.getZoomFactor?.()||1;
     if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0)throw Error('Photo: кнопка недоступна.');
     j.phase=r.phase;j.since=Date.now();if(r.before!==undefined)j.before=r.before;
     this.deps.focus?.();wc.focus();const p={x:Math.round(x*zoom),y:Math.round(y*zoom)};
     wc.sendInputEvent({type:'mouseMove',...p});wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...p});wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...p});
    }else if(r?.phase&&r.phase!==j.phase){j.phase=r.phase;j.since=Date.now();}
    this.update(j,r?.message||'Photo: ожидаем Facebook…');
   }
  }catch{if(this.jobs.get(j.profileId)===j)this.stop(j.profileId,'Photo: не удалось выполнить шаг '+j.phase+'. Проверь страницу и файл; уже отправленное сохранение могло завершиться.');return;}
  if(this.jobs.get(j.profileId)===j)j.timer=setTimeout(()=>void this.tick(j),800);
 }
}
