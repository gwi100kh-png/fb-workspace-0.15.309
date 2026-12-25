import {revealTarget} from './automation-viewport.mjs';
import {profileNameDOM} from './setup-profile-name.mjs';
export function bmEmail(data){
 const text=String(data||'');if(text.length>65536)throw Error('Слишком длинные данные аккаунта.');
 const parts=text.split(/\||----+|\t|\r?\n/);const full=/^\d{5,}$/.test(parts[0]?.trim());
 const source=full?parts.filter((_,i)=>i!==1).join('|'):text;
 const email=source.match(/[a-zA-Z0-9.!#$%&'*+/=?^_`{\}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?\.[a-zA-Z]{2,}/)?.[0];
 if(!email)throw Error('В данных аккаунта не найдена основная почта.');return email;
}
export function splitOwner(name){const words=String(name||'').trim().split(/\s+/).filter(Boolean);if(!words.length)throw Error('Имя аккаунта не найдено.');return {first:words[0],last:words.slice(1).join(' ')||words[0]};}
export function bmStep(job,readProfileName,reveal){
 const norm=s=>String(s||'').replace(/\s+/g,' ').trim();
 const allowed=['www.facebook.com','web.facebook.com','facebook.com','adsmanager.facebook.com','business.facebook.com'];
 if(location.protocol!=='https:'||!allowed.includes(location.hostname))return {stop:true,message:'BM: открыта другая страница.'};
 if(/\/(login|checkpoint|challenge)/.test(location.pathname))return {stop:true,message:'BM: требуется вход или проверка Facebook.'};
 const visible=e=>!!e&&e.getClientRects().length>0&&!e.closest('[hidden],[aria-hidden="true"]')&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden';
 const label=e=>norm(e.textContent||e.getAttribute('aria-label'));
 const controls=root=>[...root.querySelectorAll('button,[role="button"]')].filter(visible);
 const enabled=e=>!e.disabled&&!e.closest('[aria-disabled="true"]');
 const find=(root,re)=>controls(root).find(e=>enabled(e)&&(re.test(label(e))||re.test(norm(e.getAttribute('aria-label')))));
 const click=(e,phase,message)=>{reveal(e);const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);if(!h||!(h===e||e.contains(h)))return {message:'BM: ожидаем доступность кнопки…'};return {pointer:{x,y},phase,message};};
 if(job.phase==='owner'){
  if(!['www.facebook.com','web.facebook.com','facebook.com'].includes(location.hostname))return {stop:true,message:'BM: не открыта страница владельца.'};
  const owner=readProfileName();
  if(owner)return {owner,phase:'ads-wait',navigate:'https://adsmanager.facebook.com/adsmanager/manage/campaigns',message:'BM: открываем Ads Manager, затем ждём окно правил…'};
  return {message:'BM: ожидаем имя на странице Facebook-профиля…'};
 }
 const dialogs=[...document.querySelectorAll('[role="dialog"],[aria-modal="true"]')].filter(visible);
 // Optional Ads Manager policy gate, before any portfolio actions.
 // As in setup: exact interactive captions, policy text, native hit-tested click.
 if(['ads-wait','selector','menu','fill','ready','policy-prepare-accept','policy-prepare-done','policy-accept','policy-done'].includes(job.phase)){
  const policyRE=/non[-\u2010-\u2015 ]discrimination|advertising (?:polic(?:y|ies)|terms)|terms (?:and conditions|of (?:service|use))|недискриминац|условия реклам/i;
  const caption=e=>norm(e.innerText||e.textContent||e.value||e.getAttribute('aria-label'));
  const policyControls=root=>[...root.querySelectorAll('button,[role="button"],a,input[type="button"],input[type="submit"],[tabindex]')].filter(e=>visible(e)&&(e.matches('button,[role="button"],a,input')||e.tabIndex>=0));
  const scopes=dialogs.filter(d=>policyRE.test(label(d)));
  // Older Ads Manager modals may omit role=dialog. Start from the few
  // interactive I accept / Done controls, NOT from every div and span in the
  // enormous Ads Manager DOM (especially expensive with 5-10 FARM windows).
  if(!scopes.length){
   const candidates=[...document.querySelectorAll('button,[role="button"],a,input[type="button"],input[type="submit"],[tabindex]')]
    .filter(e=>visible(e)&&/^(I accept(?: the terms)?|Done)$/i.test(caption(e)));
   for(const control of candidates){
    for(let e=control.parentElement;e&&e!==document.body&&e!==document.documentElement;e=e.parentElement){
     const text=label(e);
     if(text.length>2000)break;
     if(policyRE.test(text)){scopes.push(e);break;}
    }
   }
  }
  if(scopes.length){
   const scope=scopes[scopes.length-1];
   const buttons=policyControls(scope);
   const accept=buttons.find(e=>/^I accept(?: the terms)?$/i.test(caption(e)));
   const done=buttons.find(e=>/^Done$/i.test(caption(e)));
   const target=accept||done,stage=accept?'accept':'done';
   if(!target||!enabled(target))return {message:'BM: ожидаем доступную кнопку в окне правил…'};
   if(job.phase==='policy-'+stage)return {message:'BM: ожидаем закрытие окна '+(accept?'I accept':'Done')+'…'};
   if(job.phase!=='policy-prepare-'+stage){reveal(target);return {phase:'policy-prepare-'+stage,message:'BM: найдена кнопка '+(accept?'I accept':'Done')+'…'};}
   return click(target,'policy-'+stage,'BM: '+(accept?'принимаем правила рекламы…':'закрываем подтверждение правил…'));
  }
  if(job.phase==='policy-accept'||job.phase==='policy-prepare-done')return {message:'BM: ожидаем подтверждение правил с кнопкой Done…'};
  if(job.phase.startsWith('policy-'))return {phase:'ads-wait',message:'BM: окно правил закрыто, проверяем готовность Ads Manager перед продолжением…'};
 }
 // document.readyState=complete is not enough for a React/SPA interface:
 // wait for visible Ads Manager content / account controls before starting the
 // additional five-second policy window. No BM form may open during this gate.
 if(job.phase==='ads-wait'){
  if(location.hostname!=='adsmanager.facebook.com'||document.readyState!=='complete')
   return {adsPending:true,message:'BM: ждём полной загрузки Ads Manager…'};
  const headings=[...document.querySelectorAll('h1,h2,[role="heading"]')];
  const readyHeading=headings.some(e=>visible(e)&&/^(Campaigns|Ad sets|Ads|Кампании|Группы объявлений|Объявления)$/i.test(label(e)));
  const readyAccount=readyHeading||[...document.querySelectorAll('button,[role="button"],[role="combobox"]')]
   .some(e=>visible(e)&&(/\b\d{5,}\b/.test(label(e))||/^(Select an ad account|Switch ad accounts|Выбрать рекламный аккаунт)$/i.test(norm(e.getAttribute('aria-label')))));
  if(!readyHeading&&!readyAccount)
   return {adsPending:true,message:'BM: ждём появления основных элементов Ads Manager…'};
  if(!job.adsReadyAt||Date.now()-job.adsReadyAt<5000)
   return {adsReady:true,message:'BM: интерфейс Ads Manager загружен, дополнительно ждём окно I accept (5 сек.)…'};
  return {phase:'selector',message:'BM: 5 секунд ожидания правил прошли, продолжаем…'};
 }
 const form=dialogs.find(d=>/Business portfolio name|Название бизнес-портфолио/i.test(label(d))&&d.querySelector('input'));
 if(job.phase==='selector'||job.phase==='menu'){
  if(form)return {phase:'fill',message:'BM: форма создания открыта…'};
  const create=[...document.querySelectorAll('[data-surface="/am/business_unified_scoping_selector/lib:scope_selector_create_biz_portfolio_button"]')].find(e=>visible(e)&&enabled(e))||find(document,/^(Create a business portfolio|Создать бизнес-портфолио)$/i);
  if(create)return click(create,'fill','BM: открываем форму…');
  if(job.phase==='menu')return {message:'BM: ожидаем Create a business portfolio…'};
  const act=new URL(location.href).searchParams.get('act');
  let candidates=controls(document).filter(e=>enabled(e)&&((act&&label(e).includes(act))||/^(Select an ad account|Switch ad accounts|Выбрать рекламный аккаунт)$/i.test(norm(e.getAttribute('aria-label')))));
  candidates=candidates.filter(e=>!candidates.some(c=>c!==e&&e.contains(c)));
  if(!candidates.length){
   // Some Ads Manager routes omit ?act. Locate the rendered ID in the
   // Campaigns heading row, excluding account IDs inside the table.
   const elements=[...document.querySelectorAll('h1,h2,span,div,[role="heading"]')].filter(visible);
   const titles=elements.filter(e=>/^(Campaigns|Кампании)$/i.test(label(e))&&!Array.from(e.children).some(c=>/^(Campaigns|Кампании)$/i.test(label(c))));
   const ids=elements.filter(e=>/^\d{6,}\s*(?:\([^)]*(?:\)|…|\.\.\.)?)?$/.test(label(e))&&label(e).length<100&&!Array.from(e.children).some(c=>label(c)===label(e)));
   const targets=[];
   for(const id of ids){
    const r=id.getBoundingClientRect();
    if(!titles.some(t=>{const h=t.getBoundingClientRect();return r.left>h.left+h.width&&Math.abs((r.top+r.height/2)-(h.top+h.height/2))<40;}))continue;
    let button=id.closest('button,[role="button"],[role="combobox"],[tabindex="0"]');
    if(!button)button=id;
    const b=button.getBoundingClientRect();
    if(visible(button)&&enabled(button)&&b.width<=550&&b.height<=90&&!button.closest('[role="row"],[role="dialog"],[role="menu"]'))targets.push(button);
   }
   candidates=[...new Set(targets)];
  }
  if(candidates.length===1)return click(candidates[0],'menu','BM: открываем список аккаунтов…');
  return {message:'BM: ожидаем переключатель рекламного аккаунта…'};
 }
 const field=(re)=>{
  if(!form)return null;
  for(const input of [...form.querySelectorAll('input')].filter(visible)){
   const labels=[input.getAttribute('aria-label'),input.getAttribute('placeholder'),...(input.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>document.getElementById(id)?.textContent),...([...form.querySelectorAll('label')].filter(l=>l.htmlFor===input.id||l.contains(input)).map(label))];
   if(labels.some(t=>re.test(norm(t))))return input;
   let p=input.parentElement;
   for(let i=0;p&&p!==form&&i<4;i++,p=p.parentElement){if(p.querySelectorAll('input').length!==1)break;if(re.test(label(p)))return input;}
  }return null;
 };
 if(job.phase==='fill'||job.phase==='ready'){
  if(!form)return {message:'BM: ожидаем форму создания…'};
  const entries=[[field(/^Business portfolio name|^Название бизнес-портфолио/i),job.name],[field(/^First name|^Имя$/i),job.first],[field(/^Last name|^Surname|^Фамилия/i),job.last],[field(/^Business email|^Рабочий электронный адрес|^Электронная почта компании/i),job.email]];
  if(entries.some(([e,v])=>!e||!v)||new Set(entries.map(([e])=>e)).size!==4)return {message:'BM: ожидаем четыре поля формы…'};
  if(job.phase==='fill'){
   for(const [e,value] of entries){if(e.value===value)continue;if(e.disabled||e.readOnly)return {message:'BM: поле пока недоступно…'};Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));e.blur();}
   return {phase:'ready',message:'BM: проверяем заполненные данные…'};
  }
  if(entries.some(([e,v])=>e.value!==v))return {phase:'fill',message:'BM: повторяем заполнение полей…'};
  const button=find(form,/^(Create|Создать)$/i);
  return button?click(button,'submitted','BM: отправляем создание…'):{message:'BM: ожидаем активную кнопку Create…'};
 }
 const assets=dialogs.find(d=>/What do you want to add into this business portfolio\?/i.test(label(d)));
 const people=dialogs.find(d=>/Add people to this business portfolio/i.test(label(d)));
 const review=dialogs.find(d=>/Review and confirm your business portfolio/i.test(label(d)));
 // Some accounts finish by redirecting straight to Business Settings.
 // Match the requested name and a portfolio ID in the same visible card.
 const settingsPage=location.hostname==='business.facebook.com'&&/^\/(?:latest\/)?settings(?:\/|$)/.test(location.pathname);
 // Business Suite Home also shows this onboarding card after Confirm.
 // Dismiss only the recognised tutorial, not an arbitrary dialog or Done button.
 if(location.hostname==='business.facebook.com'&&!settingsPage&&['submitted','people','review','confirming'].includes(job.phase)){
  const headings=[...document.querySelectorAll('h1,h2,h3,h4,div,span,strong')].filter(e=>visible(e)&&/^(Switch between your user profiles|Переключайтесь между своими профилями|Переключение между профилями)$/i.test(label(e)));
  if(headings.length){
   if(job.tipDismissed)return {message:'BM: ожидаем закрытие подсказки Business Suite…'};
   for(const heading of headings){
    for(let scope=heading.parentElement;scope&&scope!==document.body;scope=scope.parentElement){
     if(label(scope).length>1500||scope.querySelector('input,form'))break;
     const target=find(scope,/^(Done|Готово)$/i)||find(scope,/^(Close|Dismiss|Закрыть)$/i);
     if(target){
      const r=click(target,job.phase,'BM: закрываем подсказку Business Suite…');
      return r.pointer?{...r,tipDismissed:true}:r;
     }
    }
   }
   return {message:'BM: ожидаем кнопку Done или Close в подсказке Business Suite…'};
  }
 }
 if(settingsPage&&['submitted','people','review','confirming','settings-tip-wait'].includes(job.phase)){
  if(form||assets||people||review)return {message:'BM: ожидаем завершение формы создания…'};
  const names=[...document.querySelectorAll('h1,h2,h3,div,span,strong')].filter(e=>visible(e)&&label(e)===job.name);
  const verified=names.some(node=>{
   for(let e=node.parentElement,depth=0;e&&e!==document.body&&depth<4;e=e.parentElement,depth++){
    const t=label(e);
    if(t.length>1200)break;
    if(visible(e)&&/Business portfolio ID\s*:\s*\d{5,}/i.test(t)&&[...e.querySelectorAll('*')].some(c=>visible(c)&&/Business portfolio ID\s*:\s*\d{5,}/i.test(label(c))))return true;
   }return false;
  });
  if(!verified)return {message:'BM: проверяем название и ID созданного портфолио в настройках…'};
  const headings=[...document.querySelectorAll('h1,h2,h3,h4,div,span,strong')].filter(e=>visible(e)&&/^Switch between your user profiles$/i.test(label(e)));
  let tip=null;
  for(const heading of headings){
   for(let e=heading.parentElement;e&&e!==document.body;e=e.parentElement){
    if(label(e).length>1500)break;
    if(controls(e).some(c=>/^Done$/i.test(label(c)))){tip=e;break;}
   }if(tip)break;
  }
  if(tip){
   if(job.phase==='settings-tip-wait')return {message:'BM: ожидаем закрытие подсказки после Done…'};
   const done=find(tip,/^Done$/i);
   return done?click(done,'settings-tip-wait','BM: портфолио создано, закрываем подсказку Done…'):{message:'BM: ожидаем активную Done в подсказке…'};
  }
  if(headings.length||dialogs.length)return {message:'BM создан: '+job.name+'. Ожидаем закрытие дополнительного окна в настройках…'};
  return {done:true,message:'Готово. BM создан: '+job.name+'. Название и ID подтверждены в настройках.'};
 }
 if(job.phase==='settings-tip-wait')return {message:'BM: ожидаем возвращение в настройки созданного портфолио…'};
 if(job.phase==='people'||job.phase==='review'||job.phase==='confirming'||(job.phase==='submitted'&&assets)){
  const phase=job.phase;
  if(phase==='confirming'){
   if(review)return {message:'BM: ожидаем результат Confirm. Повторно не нажимаем…'};
   if(!dialogs.length)return {done:true,message:'Готово. BM создан и подтверждён: '+job.name};
   const t=dialogs.map(label).join(' ');
   if(/confirm your (business )?email|check your email/i.test(t))return {done:true,message:'BM подтверждён. Facebook просит подтвердить почту.'};
   return {message:'BM: ожидаем завершение подтверждения…'};
  }
  const panel=phase==='submitted'?assets:phase==='people'?people:review;
  if(!panel)return {message:'BM: ожидаем следующий экран настройки…'};
  if(phase==='people'&&[...panel.querySelectorAll('input')].some(e=>visible(e)&&e.type!=='checkbox'&&e.type!=='radio'&&norm(e.value)))return {stop:true,message:'BM: поле приглашения заполнено. Проверь его вручную перед продолжением.'};
  if(phase==='review'&&(!label(panel).includes(job.name)||!label(panel).toLowerCase().includes(job.email.toLowerCase())))return {stop:true,message:'BM: название или почта в итоговом окне не совпадают. Проверь данные.'};
  const button=find(panel,phase==='review'?/^(Confirm|Подтвердить)$/i:/^(Next|Далее)$/i);
  const next=phase==='submitted'?'people':phase==='people'?'review':'confirming';
  return button?click(button,next,phase==='review'?'BM: подтверждаем портфолио…':phase==='submitted'?'BM: Next — ресурсы…':'BM: Next — люди…'):{message:'BM: ожидаем активную кнопку '+(phase==='review'?'Confirm':'Next')+'…'};
 }
 if(job.phase==='submitted'){
  const alerts=[...document.querySelectorAll('[role="alert"]')].filter(visible).map(label);
  if(alerts.some(t=>/error|unable|couldn.t|limit|ошиб|не удалось|лимит/i.test(t)))return {stop:true,message:'BM: Facebook сообщил об ошибке. Проверь сообщение в форме; повторная отправка отключена.'};
  if(form)return {message:'BM: ожидаем результат Create. Повторно не нажимаем…'};
  const text=norm(document.body.textContent);
  if(/confirm your (business )?email|check your email|подтвердите.*почт|проверьте.*почт/i.test(text))return {done:true,message:'BM: Facebook просит подтвердить почту. Продолжи в открытом окне.'};
  const named=controls(document).some(e=>label(e)===job.name);
  if(!dialogs.length&&(named||/business portfolio (has been |was )?created|бизнес-портфолио создано/i.test(text)))return {done:true,message:'Готово. BM создан: '+job.name};
  return {message:'BM: запрос отправлен, ожидаем подтверждение создания…'};
 }
 return {stop:true,message:'BM: неизвестный этап.'};
}
export const bmScript=j=>`(${bmStep.toString()})(${JSON.stringify({phase:j.phase,adsReadyAt:j.adsReadyAt||0,tipDismissed:!!j.tipDismissed,name:j.name,first:j.first,last:j.last,email:j.email})},${profileNameDOM.toString()},${revealTarget.toString()})`;
