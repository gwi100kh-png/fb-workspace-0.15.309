import {revealTarget} from './automation-viewport.mjs';
export function photoStep(job,reveal){
 const norm=s=>String(s||'').replace(/\s+/g,' ').trim();
 if(location.protocol!=='https:'||!['www.facebook.com','web.facebook.com','facebook.com'].includes(location.hostname))return {stop:true,message:'Photo: открыта другая страница.'};
 if(/^\/(login|checkpoint|challenge|recover)/.test(location.pathname))return {stop:true,message:'Photo: требуется вход или проверка Facebook.'};
 const visible=e=>!!e&&e.getClientRects().length>0&&!e.closest('[hidden],[aria-hidden="true"]')&&getComputedStyle(e).visibility!=='hidden';
 const label=e=>norm(e.getAttribute('aria-label')||e.textContent).toLowerCase();
 const buttons=root=>[...root.querySelectorAll('button,a,[role="button"],[role="menuitem"],[tabindex="0"]')].filter(visible);
 const exact=(root,names)=>buttons(root).find(e=>names.some(n=>label(e)===n.toLowerCase()||norm(e.textContent).toLowerCase()===n.toLowerCase())&&!e.disabled&&e.getAttribute('aria-disabled')!=='true');
 const dialogs=[...document.querySelectorAll('[role="dialog"],[aria-modal="true"]')].filter(visible),dialog=dialogs.at(-1);
 const edit=exact(document,['Edit profile','Редактировать профиль']);
 const headings=[...document.querySelectorAll('h1,h2,[role="heading"]')].filter(visible).filter(e=>!e.closest('[role="dialog"],[role="banner"],[role="article"]'));
 const editRect=edit?.getBoundingClientRect();
 // Facebook uses h1, h2, role=heading or plain text for the name. The own-profile
 // Edit profile control is the anchor; a particular name tag is not required.
 const heading=editRect?headings.filter(e=>{const r=e.getBoundingClientRect();return r.left<editRect.left&&Math.abs(r.top-editRect.top)<160;}).sort((a,b)=>Math.abs(a.getBoundingClientRect().top-editRect.top)-Math.abs(b.getBoundingClientRect().top-editRect.top))[0]:null;
 const avatars=()=>{
  if(!edit)return [];
  const h=(heading||edit).getBoundingClientRect();
  const matches=[...document.querySelectorAll('img,svg,image')].filter(e=>{
   if(e.closest('[role="dialog"],[role="banner"],[role="navigation"],[role="article"]'))return false;
   const r=e.getBoundingClientRect();
   return r.width>=100&&r.width<=360&&r.height>=100&&r.height<=360&&Math.abs(r.width-r.height)<35&&r.left<h.right&&r.top<h.top+h.height&&r.top+r.height>h.top&&Math.abs((r.top+r.height/2)-(h.top+h.height/2))<180;
  });
  const concrete=matches.filter(e=>!matches.some(other=>other!==e&&e.contains(other)));
  // An image and its SVG decoration can describe the same avatar.
  return concrete.filter((e,i)=>!concrete.slice(0,i).some(other=>{
   const a=e.getBoundingClientRect(),b=other.getBoundingClientRect();
   return Math.abs(a.left-b.left)<4&&Math.abs(a.top-b.top)<4&&Math.abs(a.width-b.width)<4&&Math.abs(a.height-b.height)<4;
  }));
 };
 const source=e=>{const image=e?.matches('image')?e:e?.querySelector('image');return e?.getAttribute('src')||image?.getAttribute('href')||image?.getAttribute('xlink:href')||image?.getAttributeNS?.('http://www.w3.org/1999/xlink','href')||'';};
 const avatar=avatars();
 const click=(e,phase,message,extra={})=>{
  reveal(e);const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  if(x<0||y<0||x>=innerWidth||y>=innerHeight)return {message:'Photo: прокручиваем к кнопке…'};
  const top=document.elementFromPoint(x,y);if(!top||!(e.contains(top)||top.contains(e)))return {message:'Photo: кнопка перекрыта, ожидаем…'};
  return {pointer:{x,y},phase,message,...extra};
 };
 const editorPhoto=()=>{
  if(!dialog)return null;
   const headings=[...dialog.querySelectorAll('h1,h2,h3,h4,[role="heading"],span,div')].filter(visible);
   const photoTitle=/^(profile picture|profile photo|фото профиля|фотография профиля)$/i;
   const titles=headings.filter(e=>photoTitle.test(norm(e.textContent))&&!Array.from(e.children).some(c=>photoTitle.test(norm(c.textContent))));
   const candidates=[];
   for(const title of titles){
    for(let section=title.parentElement;section&&section!==dialog;section=section.parentElement){
     // Never borrow Edit from the cover photo, bio or the whole editor.
     if(/cover photo|cover picture|фото обложки|обложка/i.test(norm(section.textContent)))break;
     const actions=buttons(section).filter(e=>!e.disabled&&e.getAttribute('aria-disabled')!=='true'&&/^(edit|add|change|редактировать|изменить|добавить)$/i.test(label(e)));
     if(actions.length===1){candidates.push({target:actions[0],section});break;}
     if(actions.length>1)break;
    }
   }
   const unique=candidates.filter((c,i)=>!candidates.slice(0,i).some(p=>p.target===c.target));
   return unique.length===1?unique[0]:null;
 };
 const chooseNames=['Choose profile picture','Choose profile pictures','Select profile picture','Выбрать фото профиля','Выбрать фотографию профиля'];
 if(['avatar','choose','openDialog','editProfile'].includes(job.phase)){
  const upload=dialog&&exact(dialog,['Upload photo','Загрузить фото','Загрузить фотографию']);
  if(upload)return {phase:'upload',message:'Photo: выбираем фотографию…'};
  if(job.phase==='editProfile'){
   if(!dialog)return {message:'Photo: ожидаем окно Edit profile…'};
   const selected=editorPhoto();
   if(!selected)return {message:'Photo: в Edit profile ожидаем кнопку Edit/Add именно в разделе Profile picture…'};
   const {target,section}=selected;
   const old=[...section.querySelectorAll('img,image,svg')].map(source).find(Boolean)||job.before||'';
   return click(target,'openDialog','Photo: открываем Profile picture из редактора…',{before:old});
  }
  if(job.phase==='openDialog')return {message:'Photo: ожидаем окно выбора фотографии…'};
  const choose=exact(document,chooseNames);
  if(choose)return click(choose,'openDialog','Photo: открываем выбор фото…');
  if(job.phase==='choose')return {message:'Photo: ожидаем Choose profile picture…'};
  if(dialog)return {message:'Photo: поверх профиля открыто окно Facebook. Закрой его или дождись загрузки…'};
  if(!edit)return {message:'Photo: не найдена кнопка Edit profile на странице…'};
  const named=buttons(document).filter(e=>/^(edit|change|update|add) profile picture$|^(изменить|добавить|обновить) (фото|фотографию) профиля$/i.test(label(e))&&!e.closest('[role="banner"],[role="article"]'));
  let target=null;
  if(avatar.length===1){
   const r=avatar[0].getBoundingClientRect();
   let cameras=buttons(document).filter(e=>{
    if(e.closest('[role="dialog"],[role="banner"],[role="navigation"],[role="article"]')||e.disabled||e.getAttribute('aria-disabled')==='true')return false;
    const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
    const icon=e.querySelector('svg,img,i')&&!norm(e.textContent);
    return (named.includes(e)||icon)&&b.width>=20&&b.width<=70&&b.height>=20&&b.height<=70&&x>=r.left+r.width*0.55&&x<=r.right+25&&y>=r.top+r.height*0.55&&y<=r.top+r.height+25;
   });
   cameras=cameras.filter(e=>!cameras.some(other=>other!==e&&other.contains(e)));
   if(cameras.length===1)target=cameras[0];
  }
  if(!target&&named.length===1)target=named[0];
  if(!target&&avatar.length===1)target=avatar[0];
  if(!target)return click(edit,'editProfile',`Photo: прямой поиск аватара — ${avatar.length} кандидатов. Открываем Edit profile…`,{before:avatar.length===1?source(avatar[0]):''});
  return click(target,'choose','Photo: открываем меню фотографии…',{before:avatar.length===1?source(avatar[0]):''});
 }
 if(job.phase==='upload'){
  const upload=dialog&&exact(dialog,['Upload photo','Загрузить фото','Загрузить фотографию']);
  return upload?click(upload,'file','Photo: загружаем фотографию…'):{message:'Photo: ожидаем Upload Photo…'};
 }
 if(job.phase==='save'){
  if(!dialog)return {message:'Photo: ожидаем предпросмотр фотографии…'};
  const text=norm(dialog.textContent);
  if(/couldn't upload|could not upload|не удалось загрузить|unsupported file/i.test(text))return {stop:true,message:'Photo: Facebook не принял файл. Проверь фотографию.'};
  const crop=exact(dialog,['Crop photo','Обрезать фото','Обрезать фотографию']);
  const preview=[...dialog.querySelectorAll('img,canvas,svg image')].some(e=>{const r=e.getBoundingClientRect();return r.width>=100&&r.height>=100;});
  const save=exact(dialog,['Save','Сохранить']);
  if(save&&(crop||preview)&&!dialog.querySelector('[role="progressbar"],[aria-busy="true"]'))return click(save,'confirm','Photo: сохраняем фото профиля…');
  return {message:'Photo: ожидаем загрузку и кнопку Save…'};
 }
 if(job.phase==='confirm'){
  const notices=[...document.querySelectorAll('[role="status"],[role="alert"]')].filter(visible).map(e=>norm(e.textContent));
  if(notices.some(t=>/couldn't|could not|не удалось|ошибка/i.test(t)))return {stop:true,message:'Photo: Facebook сообщил об ошибке сохранения. Проверь страницу.'};
  const updated=notices.some(t=>/profile picture (was |has been )?(updated|saved)|фото(графия)? профиля (обновлен|сохранен)/i.test(t));
  const changed=!!job.before&&avatar.length===1&&!!source(avatar[0])&&source(avatar[0])!==job.before;
  const editorSection=editorPhoto()?.section;
  const editorChanged=!!job.before&&!!editorSection&&[...editorSection.querySelectorAll('img,image,svg')].some(e=>{const value=source(e);return value&&value!==job.before;});
  // Save may return to Edit profile. Confirm the photo section itself, not
  // an unrelated cover image or a still-open upload preview.
  if((!dialog&&edit&&(updated||changed))||(editorSection&&(updated||editorChanged)))return {done:true,message:'Photo: фотография профиля сохранена.'};
  return {message:'Photo: проверяем сохранение фотографии…'};
 }
 return {message:'Photo: ожидаем Facebook…'};
}
export const photoScript=job=>`(${photoStep.toString()})(${JSON.stringify({phase:job.phase,before:job.before})},${revealTarget.toString()})`;
