// Self-contained synchronous DOM step, serialized into the selected Facebook tab.
export function groupStep(job){
 const norm=s=>(s||'').replace(/\s+/g,' ').trim();
 const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
 const all=(selector,root=document)=>[...root.querySelectorAll(selector)].filter(visible);
 const text=e=>norm(e.getAttribute('aria-label')||e.innerText||e.textContent);
 const controls=root=>all('button,[role="button"],a',root);
 const named=(e,names)=>names.includes(text(e))||names.includes(norm(e.innerText||e.textContent));
 const button=(names,root)=>{const list=controls(root).filter(e=>named(e,names)&&!e.disabled&&!e.closest('[disabled],[aria-disabled="true"]'));const clean=list.filter(e=>!list.some(o=>o!==e&&e.contains(o)));return clean.length===1?clean[0]:null;};
 const pause=message=>({pause:true,message});
 const pointer=(e,phase,message,extra={})=>{
  e.scrollIntoView?.({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();
  const l=Math.max(0,r.left),t=Math.max(0,r.top),rr=Math.min(window.innerWidth,r.right),b=Math.min(window.innerHeight,r.bottom);
  if(rr<=l||b<=t)return {message:'Ожидаем доступную кнопку…'};
  const x=(l+rr)/2,y=(t+b)/2,hit=document.elementFromPoint(x,y);
  if(!hit||!(e===hit||e.contains(hit)))return {message:'Кнопка перекрыта. Ожидаем форму…'};
  return {phase,pointer:{x,y},message,...extra};
 };
 const jsClick=e=>{e.scrollIntoView?.({block:'center',behavior:'instant'});e.click();e.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));};
 const canonical=value=>{try{const u=new URL(value,location.href);if(u.protocol!=='https:'||!['www.facebook.com','web.facebook.com','facebook.com'].includes(u.hostname))return null;const id=u.pathname.match(/^\/groups\/([\w.-]+)\/?$/)?.[1];return id&&!['feed','discover','joins','create','search','notifications'].includes(id)?'https://www.facebook.com/groups/'+id+'/':null;}catch{return null;}};
 const search=location.pathname==='/search/groups/';
 const skipping=['group-skip','group-skip-wait'].includes(job.phase);
 if(!skipping&&search&&job.query!==undefined&&new URLSearchParams(location.search).get('q')!==job.query)return {returnSearch:true,message:'Поиск изменился. Возвращаемся к результатам групп…'};
 if(!skipping&&!search&&canonical(location.href)!==job.groupUrl)return {returnSearch:true,message:'Открылась другая группа. Возвращаемся к результатам поиска…'};
 const dialog=all('[role="dialog"]').at(-1);
 const closeDialog=()=>button(['Not now','Не сейчас','Close','Закрыть','Cancel','Отмена'],dialog)||all('[aria-label="Close"],[aria-label="Закрыть"],[aria-label="Not now"]',dialog)[0]||all('div[role="button"],button',dialog).find(e=>/^(×|x|close|закрыть)$/i.test(text(e)));
 if(job.phase==='group-skip'){
  if(dialog){const close=closeDialog();if(close)jsClick(close);return {phase:'group-skip-wait',message:'Закрываем плашку, попытка 1…'};}
  return {skipped:true,message:'Плашка закрыта. Группа пропущена.'};
 }
 if(job.phase==='group-skip-wait'){
  const tries=(job.skipTries||1)+1;
  if(dialog&&tries<=4){const close=closeDialog();if(close)jsClick(close);return {phase:'group-skip-wait',skipTries:tries,message:'Закрываем плашку, попытка '+tries+'…'};}
  return {skipped:true,message:dialog?'Плашка не закрылась после нескольких попыток. Группа пропущена.':'Плашка закрыта. Группа пропущена.'};
 }
 if(dialog){
  if(!job.groupUrl)return {phase:'group-skip',message:'Неожиданная форма. Сначала закрываем плашку…'};
  const dialogText=norm(dialog.innerText||dialog.textContent);
  const title=all('h1,h2,h3,[role="heading"],span,div',dialog).some(e=>named(e,['Participant questions','Membership questions','Вопросы участникам','Вопросы для вступления','Вопросы для участников']))||/participant questions|membership questions|вопросы участникам|вопросы для вступления/i.test(dialogText);
  if(!title&&!/agree to the group rules|согласен с правилами|соглашаюсь с правилами/i.test(dialogText))return {phase:'group-skip',message:'Незнакомая форма. Сначала закрываем плашку…'};
  const memberKnown=job.memberKnown||/you.re now a member of this public group/i.test(dialogText);
  if(job.phase==='group-rules-done')return {phase:'group-skip',message:'Форма не пройдена. Закрываем плашку и пропускаем группу…',memberKnown};
  const checks=all('input[type="checkbox"],[role="checkbox"]',dialog).map(e=>e.closest('[role="checkbox"]')||e).filter((e,i,a)=>a.indexOf(e)===i);
  const agreement=e=>{
   const names=[text(e),...Array.from(e.labels||[],l=>norm(l.textContent))];
   for(const ref of (e.getAttribute('aria-labelledby')||'').split(/\s+/))if(ref)names.push(norm(document.getElementById(ref)?.textContent));
   let p=e.parentElement;for(let i=0;i<4&&p&&p!==dialog;i++,p=p.parentElement)names.push(norm(p.textContent));
   return names.some(n=>/agree to the group rules|согласен с правилами|соглашаюсь с правилами/i.test(n));
  };
  const rules=checks.filter(agreement);
  if(!rules.length&&checks.length)rules.push(checks[0]);
  const rule=rules[0]||all('span,div,label',dialog).find(e=>/agree to the group rules|согласен с правилами|соглашаюсь с правилами/i.test(text(e)));
  if(!rule)return {phase:'group-skip',message:'Галочка согласия не найдена. Закрываем плашку и пропускаем группу…'};
  const checked=rule&&(rule.checked||rule.getAttribute('aria-checked')==='true'||!!rule.querySelector('input:checked'));
  if(rule&&!checked){jsClick(rule);return {phase:'group-rules-check',message:'Ставим галочку согласия с правилами…',memberKnown};}
  if(job.phase==='group-rules-check'&&!checked)return {phase:'group-skip',message:'Галочку не удалось отметить. Закрываем плашку и пропускаем группу…'};
  const submit=button(['Submit','Отправить'],dialog)||controls(dialog).find(e=>named(e,['Submit','Отправить'])&&!e.disabled);
  if(submit&&!submit.disabled&&submit.getAttribute('aria-disabled')!=='true'){jsClick(submit);return {phase:'group-rules-wait',message:'Отправляем подтверждение правил…',rulesSubmitted:true,memberKnown};}
  if(job.rulesSubmitted||job.phase==='group-rules-wait'||job.phase==='group-rules-check')return {phase:'group-rules-done',message:'Форма не закрылась после Submit. Пропускаем группу…',memberKnown};
  return {phase:'group-rules-done',message:'Не удалось отправить форму. Пропускаем группу…',memberKnown};
 }
 const root=document.querySelector('[role="main"],main')||document.body;
 const joinNames=['Join','Join group','Join Group','Вступить','Вступить в группу'];
 const joinedNames=['Visit','Joined','Вы участник','Вы вступили','Участник','Перейти'];
 const pendingNames=['Requested','Request sent','Cancel request','Cancel Request','Pending','Отменить запрос','Отменить заявку','Запрос отправлен','Заявка отправлена'];
 const cards=()=>{
  const result=[];
  for(const a of all('a[href]',root)){
   const url=canonical(a.href||a.getAttribute('href')),name=text(a);if(!url||!name||name.length>180||result.some(c=>c.url===url))continue;
   let p=a.parentElement;
   for(let i=0;p&&i<12;i++,p=p.parentElement){
    const urls=new Set([...p.querySelectorAll('a[href]')].map(e=>canonical(e.href||e.getAttribute('href'))).filter(Boolean));
    if(urls.size>1)break;
    if(controls(p).some(e=>named(e,[...joinNames,...joinedNames,...pendingNames]))){result.push({url,name,root:p});break;}
   }
  }return result;
 };
 if(job.phase==='group-search'){
  if(!search)return pause('Верни страницу поиска групп.');
  const items=cards().filter(c=>button(joinNames,c.root)).map(c=>({url:c.url,name:c.name,description:norm(c.root.innerText||c.root.textContent).slice(0,1800)}));
  return {items,message:'Собираем группы из поиска…'};
 }
 if(job.phase==='group-scroll'){window.scrollBy(0,Math.max(500,window.innerHeight*.8));return {phase:'group-search',message:'Загружаем результаты…'};}
 if(job.phase==='group-rewind'){window.scrollTo(0,0);return {phase:'group-card',message:'Находим выбранную карточку в поиске…'};}
 let card=search?cards().find(c=>c.url===job.groupUrl)?.root:root;
 if(!card){if(job.phase==='group-card')window.scrollBy(0,Math.max(500,window.innerHeight*.7));return {message:'Ожидаем карточку выбранной группы…'};}
 const participation=job.rulesSubmitted?'submitted':undefined;
 if(button(pendingNames,card))return {groupResult:'pending',participation,message:'Заявка отправлена.'};
 if(button(joinedNames,card))return {groupResult:'joined',participation,message:'Вступление подтверждено.'};
 if(['group-card','group-open'].includes(job.phase)){
  const join=button(joinNames,card)||controls(card).find(e=>named(e,joinNames)&&!e.disabled);
  if(join)return pointer(join,'group-confirm','Нажимаем Join в выбранной карточке…');
 }
 const waits=(job.waitTicks||0)+1;
 if(waits>=3)return {phase:'group-skip',waitTicks:0,message:'Результат вступления не подтверждён. Пропускаем группу…'};
 return {waitTicks:waits,message:'Ожидаем результат вступления. Если не изменится — пропустим сами.'};
}
