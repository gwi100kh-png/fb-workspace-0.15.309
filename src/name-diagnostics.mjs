// Read-only structural report. No input values, cookies, query strings or free-form page text.
export function inspectNameScreen(full=''){
 if(location.protocol!=='https:'||location.hostname!=='accountscenter.facebook.com')return {screen:'outside-accounts-center'};
 const norm=s=>(s||'').replace(/\s+/g,' ').trim();
 const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
 const known=new Set(['Profiles','Профили','Pages','Pages you manage','Страницы','Страницы, которыми вы управляете','Facebook','Facebook Page','Name','Имя','First name','Last name','Middle name','Фамилия','Второе имя','Review change','Review Change','Проверить изменения','Просмотреть изменения','Preview your new name','Done','Готово','Save changes','Save Changes','Сохранить изменения']);
 const label=e=>{const s=norm(e.getAttribute('aria-label')||e.innerText||e.textContent);return known.has(s)?s:'[other]';};
 const shape=e=>({tag:e.tagName,role:e.getAttribute('role'),tabindex:e.getAttribute('tabindex'),visible:visible(e),label:label(e)});
 const chain=e=>{const result=[];for(let i=0;e&&i<6;i++,e=e.parentElement)result.push(shape(e));return result;};
 const nodes=[...document.querySelectorAll('*')].filter(visible);
 const dialogs=[...document.querySelectorAll('[role="dialog"]')].filter(visible);
 const root=dialogs.at(-1)||document.querySelector('main,[role="main"]')||document.body;
 const radios=[...root.querySelectorAll('[role="radio"],input[type="radio"]')].filter(visible);
 const screen=/^\/profiles\/?$/.test(location.pathname)?'profiles-list':/^\/profiles\/\d+\/name\/?$/.test(location.pathname)?'name-form':/^\/profiles\/\d+\/?$/.test(location.pathname)?'profile-card':'other';
 return {screen,ready:document.readyState,dialogs:dialogs.length,mains:document.querySelectorAll('main,[role="main"]').length,scope:shape(root),
  headings:nodes.filter(e=>known.has(norm(e.textContent))&&['Profiles','Профили','Pages','Pages you manage'].includes(norm(e.textContent))).slice(0,20).map(e=>({inScope:root.contains(e),chain:chain(e)})),
  facebookLabels:nodes.filter(e=>norm(e.textContent)==='Facebook').slice(0,12).map(e=>({inScope:root.contains(e),chain:chain(e)})),
  controls:[...root.querySelectorAll('button,a,[role="button"],[role="link"]')].filter(visible).slice(0,50).map(shape),
  radios:radios.map(e=>({chain:chain(e),checked:!!e.checked||e.getAttribute('aria-checked')==='true',matchesDesired:!!full&&[norm(e.textContent),norm(e.getAttribute('aria-label')),...Array.from(e.labels||[],l=>norm(l.textContent)),norm(e.parentElement?.textContent)].includes(full)})),
  inputs:[...root.querySelectorAll('input')].filter(visible).map(e=>({tag:e.tagName,type:e.type,label:known.has(e.getAttribute('aria-label'))?e.getAttribute('aria-label'):'[other]',disabled:!!e.disabled}))};
}
export function diagnosticsScript(full){return `(${inspectNameScreen.toString()})(${JSON.stringify(full||'')})`;}
