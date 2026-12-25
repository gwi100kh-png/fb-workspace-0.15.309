import {revealTarget} from './automation-viewport.mjs';
// One observed UI action per tick; no fixed coordinates, tokens or private APIs.
export function fpStep(job,reveal){
 const stop=message=>({stop:true,message});
 if(location.protocol!=='https:'||!['www.facebook.com','web.facebook.com','facebook.com','m.facebook.com'].includes(location.hostname))return stop('Открыта другая страница. Создание FP остановлено.');
 if(/\/(login|checkpoint|challenge)(?:\/|\.|$)/i.test(location.pathname))return stop('Facebook требует вход или проверку. Заверши её вручную.');
 const norm=s=>(s||'').replace(/\s+/g,' ').trim();
 const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden'&&!e.closest('[hidden],[aria-hidden="true"]');
 const enabled=e=>!e.disabled&&e.getAttribute('aria-disabled')!=='true';
 const dialogs=[...document.querySelectorAll('[role="dialog"]')].filter(visible);
 const root=dialogs.at(-1)||document;
 const all=selector=>[...root.querySelectorAll(selector)].filter(visible);
 const text=e=>norm(e.textContent);
 const label=e=>norm(e.getAttribute('aria-label')||e.getAttribute('value')||e.textContent);
 const button=names=>{
  const hits=all('button,[role="button"],input[type="button"],input[type="submit"],a[role="link"],a[href]')
   .filter(e=>enabled(e)&&names.some(n=>label(e).toLowerCase()===n.toLowerCase()));
  // Facebook sometimes nests a role=button inside a native button: this is
  // one visible control, not an ambiguous pair of equally named buttons.
  const distinct=hits.filter(e=>!hits.some(other=>other!==e&&other.contains?.(e)));
  const native=distinct.filter(e=>e.tagName==='BUTTON'||e.tagName==='INPUT');
  return native.length===1?native[0]:distinct.length===1?distinct[0]:null;
 };
 const click=(e,phase,message)=>{reveal(e);e.click();return {phase,message};};
 const wait=message=>({message});
 const labels=e=>{
  const list=[e.getAttribute('aria-label'),e.getAttribute('placeholder'),...Array.from(e.labels||[],l=>l.textContent)];
  for(const id of (e.getAttribute('aria-labelledby')||'').split(/\s+/))if(id)list.push(document.getElementById(id)?.textContent);
  let p=e.parentElement;
  for(let i=0;p&&i<3;i++,p=p.parentElement){if(p.querySelectorAll('input,textarea,[contenteditable="true"]').length!==1)break;list.push(p.textContent);}
  return list.map(norm);
 };
 const field=re=>{const found=all('input,textarea').filter(e=>enabled(e)&&!e.readOnly&&labels(e).some(s=>re.test(s)));return found.length===1?found[0]:null;};
 const name=field(/^(Page name|Название Страницы|Название страницы)(?:\s*\((required|обязательно)\))?$/i);
 const category=field(/^(Category|Search category|Категория)(?:\s*\((required|обязательно)\))?$/i);
 const set=(e,value)=>{e.focus({preventScroll:true});const proto=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));};
 const hasHeading=re=>all('h1,h2,h3,[role="heading"]').some(e=>re.test(text(e)));
 const screenText=norm(root.body?.innerText||root.body?.textContent||root.textContent);
 const stage=Number(screenText.match(/(?:Step|Шаг)\s+([1-5])\s+(?:of|из)\s+5/i)?.[1]||0);
 const alerts=all('[role="alert"]').filter(e=>/error|couldn.t|unable|not allowed|try again|ошиб|не удалось|запрещ|повторите/i.test(text(e)));
 if(alerts.length)return ['creating','transition-check'].includes(job.phase)
  ?{stop:true,skipFarmAction:true,message:'FP не создано: Facebook показал ошибку после Create Page.'}
  :stop('Facebook показал ошибку. Проверь сообщение в рабочей вкладке.');
 const findPublicRadio=()=>{
  const radios=all('[role="radio"],input[type="radio"]');
  const publicRadio=radios.filter(e=>{
   if(labels(e).some(s=>/^Public Page\b|^Общедоступная страница\b|^Публичная страница\b/i.test(s)))return true;
   let p=e.parentElement;
   for(let i=0;p&&i<4;i++,p=p.parentElement){if(p.querySelectorAll('[role="radio"],input[type="radio"]').length!==1)break;if(/Public Page|Общедоступная страница|Публичная страница/i.test(text(p)))return true;}
   return false;
  });
  return publicRadio;
 };
 if(job.phase==='open'){
  if(name&&category)return {phase:'form',message:'Форма создания FP открыта.'};
  if(all('[role="radio"],input[type="radio"]').length)return {phase:'choose',message:'Выбираем Public Page…'};
  const create=button(['Create Page','Create a Page','Создать Страницу','Создать страницу']);
  return create?click(create,'choose','Открываем создание страницы…'):wait('Ожидаем кнопку Create Page…');
 }
 if(job.phase==='choose'){
  if(name&&category)return {phase:'form',message:'Форма создания FP открыта.'};
  const publicRadio=findPublicRadio();
  if(publicRadio.length===1){const e=publicRadio[0];if(e.checked||e.getAttribute('aria-checked')==='true')return {phase:'choice',message:'Public Page выбрана.'};return click(e,'choice','Выбрана Public Page…');}
  if(button(['Get started','Начать']))return {phase:'intro',message:'Открыт экран начала создания.'};
  return wait('Ожидаем выбор Public Page…');
 }
 if(job.phase==='choice'){
  const checked=findPublicRadio().some(e=>e.checked||e.getAttribute('aria-checked')==='true');
  const next=button(['Next','Далее']);return checked&&next?click(next,'intro','Public Page → Next…'):wait('Ожидаем подтверждение выбора Public Page…');
 }
 if(job.phase==='intro'){
  if(name&&category)return {phase:'form',message:'Форма создания FP открыта.'};
  const start=button(['Get started','Начать']);return start?click(start,'form','Нажали Get Started. Ждём форму…'):wait('Ожидаем Get Started…');
 }
 const popularBlog=()=>{
  if(!category||!labels(category).some(s=>/^Search category$/i.test(s)))return null;
  const box=category.getBoundingClientRect();
  const matches=all('button,[role="button"],[role="option"]')
   .filter(e=>enabled(e)&&/^Personal blog$/i.test(text(e)))
   .filter(e=>{const r=e.getBoundingClientRect();return r.left<box.right&&r.right>box.left&&r.top>=box.top&&r.top<box.bottom+600;});
  return matches.length===1?matches[0]:null;
 };
 if(job.phase==='form'){
  if(!name||!category)return wait('Ожидаем поля Page name и Category…');
  set(name,job.name);
  if(popularBlog())return {phase:'category',categoryMode:'popular',message:'Название заполнено. Выбираем Personal blog…'};
  set(category,'blog');return {phase:'category',message:'Название заполнено. Ищем категорию blog…'};
 }
 if(job.phase==='category'){
  if(!name||!category||name.value!==job.name)return stop('Форма или название изменились до выбора категории. Проверь рабочую вкладку.');
  if(job.categoryMode==='popular'){
   const option=popularBlog();
   if(!option){set(category,'blog');return {phase:'category',categoryMode:'search',message:'Ищем категорию blog в поле поиска…'};}
   reveal(option);
   const r=option.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);
   if(!hit||!(hit===option||option.contains(hit)))return wait('Ожидаем доступность Personal blog…');
   return {pointer:{x,y},phase:'category-check',category:'Personal blog',message:'Выбираем популярную категорию Personal blog…'};
  }
  const drawn=e=>{
   const r=e.getBoundingClientRect(),style=getComputedStyle(e);
   return r.width>0&&r.height>0&&style.display!=='none'&&style.visibility!=='hidden'&&!e.closest('[hidden]');
  };
  // Category dropdowns may be portals outside the dialog, or aria-hidden while
  // remaining visually interactive. Scope by live geometry, not ARIA ancestry.
  const box=category.getBoundingClientRect();
  const below=e=>{const r=e.getBoundingClientRect();return r.top>=box.top&&r.top<=box.bottom+600&&r.right>box.left&&r.left<box.right;};
  const names=/^(Blogger|Personal blog|Social Media Agency|Writing Service|Local service|Shopping & retail|Блогер|Личный блог)$/i;
  const nodes=[...document.querySelectorAll('[role="option"],button,[role="button"],div,span,li,a,strong')];
  let options=nodes.filter(e=>drawn(e)&&enabled(e)&&below(e)&&names.test(text(e))&&!Array.from(e.children).some(child=>drawn(child)&&names.test(text(child))));
  if(!options.length)options=nodes.filter(e=>e.getAttribute('role')==='option'&&drawn(e)&&enabled(e)&&below(e));
  options.sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top);
  if(options.length){
   const option=options[0];reveal(option);
   const r=option.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   const hit=document.elementFromPoint(x,y);
   if(!hit||!(hit===option||option.contains(hit)||hit.contains(option)))return wait('Первый вариант перекрыт. Ожидаем открытый список категорий…');
   return {pointer:{x,y},phase:'category-check',category:text(option),message:'Нажимаем первый вариант категории…'};
  }
  return wait('Не найден видимый пункт категории. Ожидаем список под Category…');
 }
 if(job.phase==='category-check'){
  if(!name||name.value!==job.name)return stop('Форма изменилась после выбора категории.');
  const create=button(['Create Page','Create a Page','Создать Страницу','Создать страницу']);
  const selected=all('div,span,button').some(e=>text(e)===job.category&&!e.closest('[role="listbox"],[role="option"]'));
  if(selected&&create&&(!category||category.value.toLowerCase()!=='blog')&&category?.getAttribute('aria-invalid')!=='true')return {phase:'ready',message:'Категория принята. Проверяем создание…'};
  return wait('Проверяем, что категория выбрана и Create Page стала активной…');
 }
 if(job.phase==='ready'||job.phase==='submit'){
  if(!name||name.value!==job.name)return stop('Название страницы изменилось или не сохранилось. Проверь форму.');
  const create=button(['Create Page','Create a Page','Создать Страницу','Создать страницу']);
  if(job.phase==='ready')return create?{phase:'submit',message:'Форма готова. Создаём FP…'}:wait('Ожидаем принятие категории и активную Create Page…');
  return create?click(create,'creating','Create Page нажата. Ждём подтверждения создания…'):stop('Create Page недоступна. Проверь форму перед повторным запуском.');
 }
 // Leaving Create Page confirms only that onboarding may start. It never
 // marks FARM as successful: the final Done must be pressed and its resulting
 // page change observed before reporting "Создано".
 const onboardingControls=()=>({
  next:button(['Next','Далее','Continue','Продолжить']),
  skip:button(['Skip','Пропустить']),
  done:button(['Done','Готово','Finish','Завершить'])
 });
 const screenKey=JSON.stringify([
  location.pathname,stage,
  all('h1,h2,h3,[role="heading"]').slice(0,8).map(text),
  stage?'':screenText.slice(0,1300)
 ]);
 const managedPage=()=>{
  if(/\/pages\/creation/.test(location.pathname)||name||category||dialogs.length)return false;
  const rendered=e=>e.getClientRects().length>0&&!e.closest('[hidden]')&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden';
  const elements=[...document.querySelectorAll('h1,h2,h3,div,span,strong,a,button,[role="heading"],[role="button"]')]
   .filter(e=>rendered(e)&&!e.closest('[role="dialog"],[aria-modal="true"],[role="alert"],[role="article"],[role="feed"]'));
  const named=elements.some(e=>text(e)===job.name);
  const manager=elements.some(e=>/^(Manage Page|Управление Страницей|Управление страницей)$/i.test(text(e)));
  const dashboard=elements.some(e=>/^(Creator Dashboard|Professional dashboard|Профессиональная панель|Панель автора)$/i.test(text(e)));
  const editor=elements.some(e=>e.matches('button,a,[role="button"]')&&/^(Edit|Edit Page|Редактировать|Редактировать страницу)$/i.test(label(e)));
  return named&&manager&&(dashboard||editor);
 };
 if(job.phase==='creating'||job.phase==='transition-check'){
  // The actual Facebook wizard is authoritative. When Step 1 of 5 / Next
  // is already visible, never let a stale Create Page form or the 5-second
  // watchdog reject the page. Still do not report success until final Done.
  const wizardControls=onboardingControls();
  if(stage>=1&&(wizardControls.next||wizardControls.skip||wizardControls.done||hasHeading(/finish setting up your page|завершите настройку страницы|настройка страницы/i))){
   return job.phase==='creating'
    ?{phase:'transition-check',message:`Следующий экран ФП найден (шаг ${stage}/5). Подтверждаем переход…`}
    :{phase:`onboard${stage}`,transitioned:true,message:`Мастер настройки ФП открыт (шаг ${stage}/5). Продолжаем Next / Skip / Done…`};
  }
  const failure=/couldn.t create (?:your )?page|cannot create (?:a )?page|unable to create (?:a )?page|failed to create (?:a )?page|something went wrong|please try again later|не удалось создать страниц|ошибка создания страниц|попробуйте позже/i;
  if(failure.test(screenText))return {stop:true,skipFarmAction:true,message:'FP не создано: Facebook отклонил Create Page.'};
  const creationButtons=['Create Page','Create a Page','Создать Страницу','Создать страницу'];
  const onCreationForm=!!name||!!category||all('button,[role="button"]').some(e=>creationButtons.some(n=>label(e).toLowerCase()===n.toLowerCase()));
  if(onCreationForm)return job.phase==='transition-check'
   ?{phase:'creating',formStillOpen:true,message:'Форма Create Page снова видна. Ждём перехода или ошибку…'}
   :{formStillOpen:true,message:'Create Page нажата. Ожидаем перехода на следующий экран…'};
  const contentRegion=all('main,[role="main"],[role="dialog"],article,section').some(e=>text(e).length>=12);
  const screenHeading=all('h1,h2,h3,[role="heading"]').some(e=>text(e).length>=8&&!e.closest('header,nav,[role="navigation"]'));
  if(!contentRegion&&!screenHeading)return wait('Ожидаем загрузки следующего экрана после Create Page…');
  // Wait for two rendered observations so a transient loading shell cannot
  // be mistaken for successful creation. Never submit Create Page twice.
  const controls=onboardingControls();
  // Observe the next screen twice, then continue the setup wizard.
  // The FP result stays unconfirmed until Done advances away from the wizard.
  if(job.phase==='creating')return {phase:'transition-check',message:'Форма создания закрылась. Переходим к настройке ФП…'};
  if(managedPage()&&!controls.next&&!controls.skip&&!controls.done)
   return wait('Facebook открыл страницу без мастера настройки. Требуется подтверждение завершения FP.');
  return {phase:'onboard1',transitioned:true,message:'Начинаем настройку: нажимаем Next / Skip / Done…'};
 }
 if(/^onboard[1-9][0-9]*$/.test(job.phase)){
  const controls=onboardingControls();
  if(managedPage()&&!controls.next&&!controls.skip&&!controls.done)
   return wait('Открылась готовая страница до Done. Ждём подтверждения завершения FP.');
  // When Electron loses a Next click response during SPA navigation, the
  // visible wizard step (if present) keeps our phase aligned with Facebook.
  const step=stage||Number(job.phase.slice('onboard'.length));
  const same=job.lastScreen===screenKey;
  // Only retry an onboarding button when the same step has remained on screen
  // for at least 5 seconds; never keep clicking on every 800 ms poll.
  if(same&&(Date.now()-Number(job.lastClickAt||Date.now()))<5000)
   return wait('Ожидаем следующий экран после Next / Skip…');
  if(same&&Number(job.lastClickRetries||0)>=2)
   return stop('Настройка FP не переключилась после повторных Next / Skip. Проверь вкладку.');
  const action=step===3?(controls.skip||controls.next):(controls.next||controls.skip);
  if(action&&step<5)return {
   ...click(action,`onboard${step+1}`,`Настройка ФП: шаг ${step}, нажата ${label(action)}…`),
   lastScreen:screenKey,lastClickAt:Date.now(),lastClickRetries:same?Number(job.lastClickRetries||0)+1:0
  };
  if(controls.done){
   // Done is clicked once. Success is written only AFTER a subsequent screen
   // change; a click without navigation is not a successful FARM result.
   return {phase:'press-done',doneScreen:screenKey,donePath:location.pathname,message:'Найдена финальная Done. Завершаем настройку…'};
  }
  if(action)return {...click(action,`onboard${step+1}`,`Настройка ФП: нажата ${label(action)}…`),
   lastScreen:screenKey,lastClickAt:Date.now(),lastClickRetries:same?Number(job.lastClickRetries||0)+1:0};
  return wait('Ждём Next, Skip или финальную Done…');
 }
 if(job.phase==='press-done'){
  const done=onboardingControls().done;
  if(!done)return {phase:'press-done',message:'Ожидаем активную финальную Done…'};
  return {...click(done,'done-pending','Нажата финальная Done. Ожидаем обновление страницы…'),
   doneClicked:true,doneScreen:job.doneScreen||screenKey,donePath:job.donePath||location.pathname};
 }
 if(job.phase==='done-pending'||job.phase==='done-confirm'){
  const controls=onboardingControls();
  if(controls.done&&screenKey===job.doneScreen)
   return {phase:'done-pending',message:'Done нажата. Ждём обновления последнего экрана…'};
  const contentReady=all('main,[role="main"],article,section').some(e=>text(e).length>=12)
   ||all('h1,h2,h3,[role="heading"]').some(e=>text(e).length>=8);
  const changed=screenKey!==job.doneScreen;
  const newPath=!!job.donePath&&location.pathname!==job.donePath;
  const wizardGone=!name&&!category&&(newPath||(!controls.done&&!controls.next&&!controls.skip));
  if(managedPage()&&changed)return {done:true,created:true,message:`FP создано: ${job.name}. Done завершена, страница обновилась.`};
  if(changed&&wizardGone&&contentReady){
   if(job.phase==='done-confirm'&&job.confirmScreen===screenKey)
    return {done:true,created:true,message:`FP создано: ${job.name}. Done завершена, страница обновилась.`};
   return {phase:'done-confirm',confirmScreen:screenKey,message:'Done завершена. Подтверждаем переход на обновлённую страницу…'};
  }
  return {phase:'done-pending',message:'Ожидаем обновление страницы после Done…'};
 }
 return stop('Неизвестный шаг создания FP.');
}
export const fpScript=job=>`(${fpStep.toString()})(${JSON.stringify(job)},${revealTarget.toString()})`;
