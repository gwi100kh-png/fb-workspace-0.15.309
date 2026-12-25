import {groupStep} from './group-dom.mjs';
// A synchronous, single-action DOM step. No cookies, credentials, or private APIs.
export function geoStep(job,groups){
 const stop=message=>({stop:true,message});
 if(location.protocol!=='https:'||!['www.facebook.com','web.facebook.com','facebook.com'].includes(location.hostname))return stop('Открыта другая страница. Автоматизация остановлена.');
 const norm=s=>(s||'').replace(/\s+/g,' ').trim();
 const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
 const text=e=>norm(e.getAttribute('aria-label')||e.innerText||e.textContent);
 const all=(selector,root=document)=>[...root.querySelectorAll(selector)].filter(visible);
 const controls=(root=document)=>all('button,[role="button"],a,[role="menuitem"],[role="tab"],[tabindex="0"]',root);
 const button=(names,root=document)=>{const list=controls(root).filter(e=>(names.includes(text(e))||names.includes(norm(e.innerText||e.textContent)))&&!e.disabled&&!e.closest('[aria-disabled="true"],[disabled]'));const unique=list.filter(e=>!list.some(other=>other!==e&&e.contains(other)));return unique.length===1?unique[0]:null;};
 const click=e=>{e.scrollIntoView?.({block:'center'});e.click();};
 const pointer=(e,phase,message)=>{
  e.scrollIntoView?.({block:'center',behavior:'instant'});
  const r=e.getBoundingClientRect();
  const left=Math.max(0,r.left),right=Math.min(window.innerWidth,r.right),top=Math.max(0,r.top),bottom=Math.min(window.innerHeight,r.bottom);
  if(right<=left||bottom<=top)return {message:'Ожидаем видимую строку или кнопку…'};
  const x=(left+right)/2,y=(top+bottom)/2;
  const hit=document.elementFromPoint(x,y);
  if(!hit||!(e===hit||e.contains(hit)))return {message:'Элемент перекрыт. Ожидаем завершение обновления формы…'};
  return {phase,pointer:{x,y},message};
 };
 if(/\/checkpoint|\/login|\/auth_platform\//.test(location.pathname)||all('input[type="password"]').length)return stop('Facebook запросил вход или подтверждение. Заверши его вручную.');
 const dialogs=all('[role="dialog"]'),dialog=dialogs.at(-1);
 const messages=[...dialogs,...all('[role="alert"]')].map(e=>norm(e.innerText||e.textContent)).join(' ');
 if(all('iframe[src*="captcha"],input[name*="captcha"]').length||/temporarily blocked|try again later|you.re temporarily restricted|временно заблокирован|попробуйте позже/i.test(messages))return stop('Facebook показал проверку или ограничение. Дальнейшие действия остановлены.');
 if(job.phase.startsWith('group-'))return groups(job);
 const profileKey=()=>{
  if(location.pathname==='/profile.php')return new URLSearchParams(location.search).get('id');
  const first=location.pathname.split('/').filter(Boolean)[0];
  const blocked=['me','groups','search','pages','settings','home.php','people','directory_personal_details','about','friends','photos','videos','reels'];
  return first&&!blocked.includes(first)&&/^[a-zA-Z0-9._-]+$/.test(first)?first:null;
 };
 if(job.phase==='owner'){
  const key=profileKey();
  if(!key||!button(['Edit profile','Редактировать профиль']))return {message:'Ожидаем собственный личный профиль…'};
  if(!all('a,[role="tab"]').some(e=>['Friends','Друзья'].includes(text(e))))return {message:'Проверяем, что открыт личный профиль, а не страница…'};
  return {phase:'details-open',owner:key,message:'Личный профиль найден. Открываем Personal details через вкладки Facebook…'};
 }
 if(/content isn.t available|этот материал сейчас недоступен/i.test(document.body?.innerText||'')){
  return {navigate:'https://www.facebook.com/me',phase:'owner',message:'Страница недоступна. Открываем свой профиль…'};
 }
 const city=job.city;
 const labels={current:['Current city','Current City','Current city or town','Current town/city','Текущий город','Город проживания','Место проживания'],hometown:['Hometown','Home town','Home Town','Родной город']};
 const addLabels={current:['Add current city','Добавить текущий город','Добавить город проживания'],hometown:['Add home town','Add hometown','Добавить родной город']};
 const headings={current:['Location','Место проживания','Current city','Current City','Текущий город'],hometown:['Hometown','Home town','Home Town','Родной город']};
 const leaf=(names)=>all('span,div,h1,h2,h3,label').filter(e=>names.includes(norm(e.textContent))&&![...e.children].some(c=>names.includes(norm(c.textContent))));
 const field=kind=>{
  const inputs=all('input').filter(e=>!e.disabled&&!e.readOnly&&['text','search',''].includes(e.type||'')&&!e.closest('[role="banner"],[role="navigation"],[role="search"]'));
  const matches=inputs.filter(e=>{
   const names=[e.getAttribute('aria-label'),e.getAttribute('placeholder'),...Array.from(e.labels||[],l=>l.textContent)];
   for(const ref of (e.getAttribute('aria-labelledby')||'').split(/\s+/))if(ref)names.push(document.getElementById(ref)?.textContent);
   let parent=e.parentElement;
   for(let i=0;i<8&&parent;i++,parent=parent.parentElement){if(parent.querySelectorAll('input').length!==1)break;names.push(parent.textContent);}
   return names.some(n=>[...labels[kind],...headings[kind]].includes(norm(n)));
  });if(matches.length===1)return matches[0];if(matches.length>1)return null;
  // Some Facebook variants label the editor only with its section heading.
  // Never fall back to an arbitrary page input (the other combobox is search).
  const root=section(kind);if(!root)return null;
  const scoped=inputs.filter(e=>root.contains(e));
  const has=names=>controls(root).some(e=>names.includes(text(e))||names.includes(norm(e.innerText||e.textContent)));
  return scoped.length===1&&has(['Save','Save changes','Сохранить','Сохранить изменения'])&&has(['Cancel','Отмена'])?scoped[0]:null;
 };
 // Find a section without crossing into Hometown / Birthday / Work.
 const section=kind=>{
  const candidates=leaf(headings[kind]);
  for(const heading of candidates){
   let parent=heading.parentElement,fallback=null;
   for(let i=0;i<14&&parent;i++,parent=parent.parentElement){
    const t=norm(parent.textContent);
    const foreign=kind==='current'?['Hometown','Home town','Родной город','Birthday','Date of birth','Дата рождения']:['Birthday','Date of birth','Дата рождения','Location','Место проживания'];
    if(foreign.some(s=>t.includes(s)))break;
    if(parent.querySelector('input')||t.toLowerCase().includes(city.name.toLowerCase()))return parent;
    if(controls(parent).length)fallback=parent;
   }
   if(fallback)return fallback;
  }return null;
 };
 const countryTerms=job.country==='US'
  ?[/\bunited states\b/i,/\busa\b/i]
  :[/\baustralia\b/i,/австралия/i];
 const countryOk=t=>countryTerms.some(re=>re.test(t))||t.includes(city.region.toLowerCase());
 const placeMatches=value=>{
  const t=norm(value).toLowerCase(),name=city.name.toLowerCase();
  return (t===name||t.startsWith(name+','))&&countryOk(t);
 };
 const legacySaved=kind=>{
  const sk=new URLSearchParams(location.search).get('sk')||'';
  const about=location.pathname==='/profile.php'?/^(about(?:_|$)|directory_personal_details$)/.test(sk):/\/(about(?:_|\/|$)|directory_personal_details)/.test(location.pathname);
  if(!about)return false;
  const root=document.querySelector('main,[role="main"]');if(!root)return false;
  const pattern=kind==='current'?/^(?:Lives in|Жив[её]т в|Проживает в)\s+(.+)$/i:/^(?:From|Родом из)\s+(.+)$/i;
  const excluded='[role="article"],[role="feed"],[role="dialog"],form';
  const rows=all('span,div,p',root).filter(e=>!e.closest(excluded)&&!e.querySelector(excluded)).map(e=>norm(e.innerText||e.textContent)).filter(t=>t.length<240);
  return rows.some(t=>{const m=t.match(pattern);return m&&placeMatches(m[1]);});
 };
 const saved=kind=>{if(field(kind))return false;if(legacySaved(kind))return true;const root=section(kind);if(!root)return false;const t=norm(root.textContent).toLowerCase();return t.includes(city.name.toLowerCase())&&countryOk(t);};
 const kind=job.phase.startsWith('hometown')?'hometown':'current';
 const title=kind==='current'?'Текущий город':'Родной город';
 // Saving a place may insert an optional Feed publication prompt.
 // Decline only inside that identified prompt, never an arbitrary "No".
 if(!job.phase.startsWith('group-')){
  const prompts=leaf(['Share on Feed now?','Поделиться в Ленте сейчас?','Поделиться в ленте сейчас?']);
  for(const heading of prompts){
   let root=heading.parentElement;
   for(let depth=0;root&&depth<8;depth++,root=root.parentElement){
    if(root===document.body||root.matches('main,[role="main"]'))break;
    const no=button(['No','Нет'],root),share=button(['Share','Поделиться'],root);
    if(no&&share)return {...pointer(no,job.phase,'Закрываем предложение публикации кнопкой No…'),declineShare:true};
   }
  }
 }
 if(job.phase==='details-open'||job.phase==='details-about'||job.phase==='details-wait'){
  if(section('current')||field('current')||button(addLabels.current))return {phase:'current-open',message:'Раздел городов найден. Открываем редактор…'};
  const personal=button(['Personal details','Личная информация','Личные данные'])||button(['Places lived','Места проживания']);
  if(personal&&personal.getAttribute('aria-selected')!=='true'&&job.phase!=='details-wait'){click(personal);return {phase:'details-wait',message:'Открываем Personal details…'};}
  if(job.phase==='details-open'){
   const about=button(['About','Информация']);if(about){click(about);return {phase:'details-about',message:'Открываем About → Personal details…'};}
  }
  return {message:'Ожидаем Personal details или Places lived…'};
 }
 const advance=()=>kind==='current'?{phase:'hometown-open',message:'Текущий город сохранён. Заполняем родной город…'}:{phase:'verify',message:'Родной город сохранён. Проверяем оба поля…'};
 if(job.phase===kind+'-places'){
  if(section(kind)||field(kind)||button(addLabels[kind]))return {phase:kind+'-open',message:'Places lived открыт. Проверяем нужное поле…'};
  return {message:'Ожидаем редактор Places lived…'};
 }
 if(job.phase==='verify'){
  if(saved('current')&&saved('hometown'))return {locationsDone:true,message:'Оба города сохранены: '+city.name+'.'};
  const main=document.querySelector('main,[role="main"]');
  const t=norm(main?.textContent||'').toLowerCase();
  const name=city.name.toLowerCase();
  const count=(t.match(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'g'))||[]).length;
  if(!field('current')&&!field('hometown')&&count>=1)return {locationsDone:true,message:'Город найден на странице: '+city.name+'.'};
  const personal=button(['Personal details','Личная информация','Личные данные']);
  if(personal&&personal.getAttribute('aria-selected')!=='true'){click(personal);return {message:'Открываем Personal details для проверки…'};}
  return {message:'Проверяем сохранённые города…'};
 }
 if(job.phase===kind+'-open'){
  if(saved(kind))return advance();
  if(field(kind))return {phase:kind+'-type',message:'Поле «'+title+'» открыто…'};
  const direct=button(addLabels[kind])||button(labels[kind]);if(direct){click(direct);return {phase:kind+'-type',message:'Открываем «'+title+'»…'};}
  const root=section(kind);
  if(root){
   const edit=button(['Edit','Редактировать','Edit current city','Edit current town/city','Edit hometown','Edit home town','Изменить город проживания','Изменить родной город'],root);
   if(edit){click(edit);return {phase:kind+'-type',message:'Редактируем «'+title+'»…'};}
   const menu=button(['Options','More options','Действия','Ещё','Еще'],root);
   if(menu){click(menu);return {phase:kind+'-menu',message:'Открываем действия поля…'};}
  }
  const places=button(['Places lived','Места проживания']);
  if(!root&&places&&places.getAttribute('aria-selected')!=='true'){click(places);return {phase:kind+'-places',message:'Открываем Places lived для редактирования существующего города…'};}
  return {message:'Ищем поле «'+title+'»…'};
 }
 if(job.phase===kind+'-menu'){
  const menu=all('[role="menu"]').at(-1);const edit=menu&&button(['Edit','Редактировать','Edit current city','Edit current town/city','Edit hometown','Edit home town'],menu);
  if(edit){click(edit);return {phase:kind+'-type',message:'Открываем редактор города…'};}
 }
 if(job.phase===kind+'-type'){
  const input=field(kind);if(!input)return {message:'Ожидаем поле «'+title+'»…'};
  const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
  if(!setter)return stop('Не удалось заполнить поле города.');
  input.focus();setter.call(input,city.name);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
  return {phase:kind+'-choose',message:'Ищем '+city.name+', '+city.region+'…'};
 }
 if(job.phase===kind+'-choose'){
  const options=all('[role="option"],[role="listbox"] [role="button"],[role="listbox"] li');
  const matches=options.filter(e=>{
   const t=text(e).toLowerCase(),name=city.name.toLowerCase();
   return (t===name||t.startsWith(name+','))&&countryOk(t);
  }).filter((e,i,a)=>!a.some((other,j)=>i!==j&&e.contains(other)));
  if(matches.length){matches.sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top);return pointer(matches[0],kind+'-selected','Нажимаем первую подходящую строку города…');}
  return {message:'Ожидаем подсказку с городом и страной/штатом…'};
 }
 if(job.phase===kind+'-selected'){
  const input=field(kind);
  if(!input)return {message:'Ожидаем редактор после выбора города…'};
  if(all('[role="listbox"],[role="option"]').length||input.getAttribute('aria-expanded')==='true')return {message:'Ожидаем, пока Facebook примет выбор и закроет список…'};
  if(input.value.trim().toLowerCase().split(',')[0]!==city.name.toLowerCase())return stop('Facebook не подтвердил выбранный город.');
  return {phase:kind+'-save',message:'Facebook принял выбор. Ищем Save…'};
 }
 if(job.phase===kind+'-save'){
  const input=field(kind);if(!input)return {message:'Ожидаем выбранный город в поле…'};
  if(!input.value.toLowerCase().includes(city.name.toLowerCase()))return stop('Выбранный город изменился. Сохранение остановлено.');
  let root=input.parentElement;
  if(all('[role="listbox"],[role="option"]').length)return {phase:kind+'-choose',message:'Сначала выбираем город из списка…'};
  for(let i=0;i<18&&root;i++,root=root.parentElement){
   const save=button(['Save','Save changes','Сохранить','Сохранить изменения'],root);
   if(save&&all('input',root).length===1){click(save);return pointer(save,kind+'-saved','Нажимаем Save и проверяем сохранение «'+title+'»…');}
  }
  return {message:'Ожидаем активную Save в редакторе города…'};
 }
 if(job.phase===kind+'-saved'){
  if(saved(kind))return advance();
  const root=section(kind)||document.querySelector('main,[role="main"]');
  const t=norm(root?.textContent||'').toLowerCase();
  if(!field(kind)&&t.includes(city.name.toLowerCase()))return advance();
  return {message:'Ожидаем подтверждение сохранения «'+title+'»…'};
 }
 return {message:'Ожидаем форму Facebook…'};
}
export function geoScript(job){return `(${geoStep.toString()})(${JSON.stringify(job)},${groupStep.toString()})`;}
