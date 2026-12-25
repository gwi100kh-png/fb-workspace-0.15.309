export function nameFields(data){
 if(!data||typeof data.profileId!=='string')throw Error('Выбери профиль.');
 const result={profileId:data.profileId};
 for(const key of ['first','last']){
  if(typeof data[key]!=='string'||!data[key].trim()||data[key].trim().length>80||/[\u0000-\u001f\u007f]/.test(data[key]))throw Error('Введи имя и фамилию, до 80 символов каждое.');
  result[key]=data[key].trim();
 }
 return {profileId:result.profileId,first:result.first,last:result.last};
}
// Runs synchronously in the selected Accounts Center tab. No cookies or private APIs.
export function nameStep(job){
 const stop=message=>({stop:true,message});
 if(location.protocol!=='https:'||location.hostname!=='accountscenter.facebook.com')return stop('Открыта другая страница. Смена имени остановлена.');
 const id=location.pathname.match(/^\/profiles\/(\d+)(?:\/|$)/)?.[1];
 if(job.target&&id!==job.target)return stop('Профиль в Центре аккаунтов изменился. Смена имени остановлена.');
 const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
 const norm=s=>(s||'').replace(/\s+/g,' ').trim();
 const dialogs=[...document.querySelectorAll('[role="dialog"]')].filter(visible);
 const root=dialogs.at(-1)||document.querySelector('main,[role="main"]')||document.body;
 const all=selector=>[...root.querySelectorAll(selector)].filter(visible);
 const text=e=>norm(e.getAttribute('aria-label')||e.innerText||e.textContent);
 const buttons=()=>all('button,[role="button"],a');
 const button=names=>{const found=buttons().filter(e=>names.includes(text(e))&&!e.disabled&&e.getAttribute('aria-disabled')!=='true');return found.length===1?found[0]:null;};
 if(all('input[type="password"]').length)return stop('Facebook запросил пароль. Продолжи в открытой вкладке; пароль приложение не читает.');
 if(!id){
  if(job.phase==='selecting')return {message:'Открываем первый личный профиль…'};
  if(!/^\/profiles\/?$/.test(location.pathname))return stop('Не найден список Profiles. Проверь открытую страницу.');
  const nodes=all('*');
  const leaves=names=>nodes.filter(e=>names.includes(norm(e.textContent))&&![...e.children].some(c=>names.includes(norm(c.textContent))));
  const headings=leaves(['Profiles','Профили']);
  const order=new Map(nodes.map((e,index)=>[e,index]));
  const after=(a,b)=>order.has(a)&&order.has(b)&&order.get(b)>order.get(a);
  const candidates=[];
  for(const heading of headings){
   const end=leaves(['Pages you manage','Pages','Страницы, которыми вы управляете','Страницы','Personal details','Личная информация']).find(e=>after(heading,e));
   for(const label of nodes.filter(e=>norm(e.textContent)==='Facebook')){
    const row=label.closest('a,button,[role="button"],[role="link"]');
    if(!row||!root.contains(row)||!visible(row)||row.disabled||row.getAttribute('aria-disabled')==='true')continue;
    if(!after(heading,row)||(end&&!after(row,end)))continue;
    const href=row.getAttribute('href')||'';
    if(/\/pages(?:\/|\?|$)/i.test(href)||/Facebook Page|Страница Facebook/i.test(row.textContent||''))continue;
    if(!candidates.includes(row))candidates.push(row);
   }
  }
  candidates.sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top||a.getBoundingClientRect().left-b.getBoundingClientRect().left);
  if(candidates.length){candidates[0].click();return {phase:'selecting',message:'Выбран первый личный профиль из Profiles…'};}
  return {message:'Ожидаем первый личный профиль в разделе Profiles. Pages пропускаются.'};
 }
 if(!job.target){
  if(!all('*').some(e=>text(e)==='Facebook'))return {message:'Открой карточку личного профиля Facebook в Центре аккаунтов.'};
  return {target:id,phase:'open',message:'Профиль выбран. Открываем настройку имени…'};
 }
 const inputName=e=>{
  const labels=[e.getAttribute('aria-label'),e.getAttribute('placeholder'),...Array.from(e.labels||[],l=>l.textContent)];
  for(const ref of (e.getAttribute('aria-labelledby')||'').split(/\s+/))if(ref)labels.push(document.getElementById(ref)?.textContent);
  const parent=e.parentElement;if(parent?.querySelectorAll('input').length===1)labels.push(parent.textContent);
  return labels.map(norm);
 };
 const inputs=all('input').filter(e=>['text',''].includes(e.type)&&!e.disabled&&!e.readOnly);
 const field=names=>{const found=inputs.filter(e=>inputName(e).some(n=>names.includes(n)));return found.length===1?found[0]:null;};
 const first=field(['First name','Имя']),last=field(['Last name','Surname','Фамилия']),middle=field(['Middle name','Второе имя','Отчество']);
 if(job.phase==='open'){
  if(first&&last){
   const set=(e,value)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));};
   set(first,job.first);set(last,job.last);
   return {phase:'filled',full:[job.first,middle?.value,job.last].filter(Boolean).join(' '),message:'Имя и фамилия заполнены. Проверяем форму…'};
  }
  const name=button(['Name','Имя']);if(name){name.click();return {phase:'form',message:'Открываем форму имени…'};}
 }
 if(job.phase==='form'&&first&&last)return {phase:'open',message:'Форма имени найдена…'};
 if(job.phase==='filled'){
  if(!first||!last||first.value!==job.first||last.value!==job.last)return stop('Facebook не принял заполнение. Проверь поля в открытой вкладке.');
  const review=button(['Review change','Review Change','Проверить изменения','Просмотреть изменения']);
  if(review){review.click();return {phase:'review',message:'Проверяем новое имя перед сохранением…'};}
 }
 if(job.phase==='review'){
  if(all('[role="alert"]').some(e=>text(e)))return stop('Facebook показал сообщение. Проверь его в открытой вкладке.');
  const radios=[...new Set(all('[role="radio"],input[type="radio"]').map(e=>e.closest?.('[role="radio"]')||e))];
  const optionLabels=e=>{
   const labels=[text(e),...Array.from(e.labels||[],l=>norm(l.textContent))];
   for(const ref of (e.getAttribute('aria-labelledby')||'').split(/\s+/))if(ref)labels.push(norm(document.getElementById(ref)?.textContent));
   let parent=e.parentElement;
   for(let depth=0;parent&&parent!==root&&depth<3;depth++,parent=parent.parentElement){
    const controls=[...parent.querySelectorAll('[role="radio"],input[type="radio"]')];
    if(controls.some(other=>other!==e&&!e.contains(other)))break;
    labels.push(norm(parent.textContent));
   }
   return labels;
  };
  const matching=radios.filter(e=>optionLabels(e).includes(job.full));
  if(radios.length){
   if(matching.length!==1)return stop('Выбери порядок имени и фамилии в Facebook и заверши сохранение.');
   const choice=matching[0];if(!(choice.checked||choice.getAttribute('aria-checked')==='true'||choice.querySelector?.('input[type="radio"]:checked'))){choice.click();return {message:'Выбран порядок имени и фамилии…'};}
  }else if(!all('*').some(e=>norm(e.textContent)===job.full))return {message:'Ожидаем подтверждение имени от Facebook…'};
  // Do not approve syncing changes to other Meta profiles.
  if(all('input[type="checkbox"],[role="checkbox"]').length)return stop('Facebook предлагает дополнительные настройки. Проверь и подтверди их в открытой вкладке.');
  const save=button(['Done','Готово','Save changes','Save Changes','Сохранить изменения']);
  if(save){save.click();return stop('Нажата кнопка «'+text(save)+'». Проверь результат в Facebook: он может запросить подтверждение.');}
 }
 return {message:'Ожидаем форму Facebook. Если появился запрос или ограничение, продолжи в этой вкладке.'};
}
export function nameScript(job){return `(${nameStep.toString()})(${JSON.stringify(job)})`;}
