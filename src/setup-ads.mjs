// Runs inside the Ads Manager frame. Returns a target, never clicks it.
export function adsDOM(step, name = '') {
 const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
 const text = e => norm(e.getAttribute('aria-label') || e.innerText || e.textContent || e.getAttribute('placeholder'));
 const visible = e => {
  const r=e.getBoundingClientRect(), s=getComputedStyle(e);
  return e.isConnected && r.width>0 && r.height>0 && s.display!=='none' && s.visibility!=='hidden' && !e.closest('[hidden],[aria-hidden="true"]');
 };
 const enabled = e => !e.disabled && e.getAttribute('aria-disabled')!=='true';
 const all = (selector, root=document) => [...root.querySelectorAll(selector)].filter(visible);
 const buttons = root => all('button,[role="button"],a', root);
 const dialogs = all('[role="dialog"],[aria-modal="true"]');
 const friendRE = /enter a friend|search and select a user|friend/i;
 const fields = root => all('input:not([type="hidden"]),textarea,[contenteditable="true"],[role="combobox"]',root)
  .filter(e=>enabled(e) && !e.readOnly && (e.matches('input,textarea,[contenteditable="true"]') || e.querySelector('input,[contenteditable="true"]')));
 const description = e => norm([e.getAttribute('placeholder'),e.getAttribute('aria-label'),
  ...(e.labels ? [...e.labels].map(l=>l.textContent) : []),
  ...(e.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean).map(id=>document.getElementById(id)?.textContent)
 ].join(' '));
 const friendField = root => {
  const candidates=fields(root);
  const named=candidates.find(e=>friendRE.test(description(e)));
  const role=buttons(root).find(e=>/^ad account (advertiser|admin|analyst)$/i.test(text(e)));
  const beside=role && candidates.find(e=>{
   const a=e.getBoundingClientRect(),b=role.getBoundingClientRect();
   return a.width>40 && Math.abs((a.top+a.height/2)-(b.top+b.height/2))<40 && a.right<=b.left+12;
  });
  const el=named||beside;
  return el?.matches('input,textarea,[contenteditable="true"]') ? el : el?.querySelector('input,[contenteditable="true"]');
 };
 const dialog=dialogs.find(e=>/add people|enter a friend|search and select a user/i.test(text(e)) || friendField(e));
 // Some versions render this UI without role=dialog. Require a visible field
 // and the role control, not a stray phrase anywhere in document.body.
 const looseField=!dialog && friendField(document);
 const looseRole=!dialog && buttons(document).find(e=>/^ad account (advertiser|admin|analyst)$/i.test(text(e)));
 const open=!!dialog || !!(looseField && looseRole);
 const root=dialog||document;
 const point = (target, exact=false) => {
  const el=exact ? target : target?.closest('button,[role="button"],[role="option"],[role="menuitem"]')||target;
  if(!el || !visible(el) || !enabled(el))return {wait:true};
  el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
  const r=el.getBoundingClientRect();
  const x=(Math.max(0,r.left)+Math.min(innerWidth,r.right))/2;
  const y=(Math.max(0,r.top)+Math.min(innerHeight,r.bottom))/2;
  const hit=document.elementFromPoint(x,y);
  if(x<0 || y<0 || x>=innerWidth || y>=innerHeight || !hit || !(el===hit || el.contains(hit)))return {wait:true,hint:'элемент перекрыт'};
  return {pointer:{x,y}};
 };
 // Only dismiss the specific informational ad-blocker warning, never arbitrary OK buttons.
 if(step==='adblock-state'||step==='adblock-ok'){
  const heading=all('h1,h2,h3,h4,[role="heading"],div,span').find(e=>/^turn off ad blocker$/i.test(text(e)));
  if(!heading)return {done:true,present:false};
  let scope=heading.closest('[role="dialog"],[aria-modal="true"]');
  if(!scope){
   for(let el=heading.parentElement;el&&el!==document.body;el=el.parentElement){
    if(buttons(el).filter(b=>/^ok$/i.test(text(b))).length===1){scope=el;break;}
   }
  }
  const ok=scope&&buttons(scope).find(e=>/^ok$/i.test(text(e))&&enabled(e));
  if(step==='adblock-state')return {done:false,present:true};
  return {present:true,...(ok?point(ok,true):{wait:true})};
 }
 const roleRE=/^ad account (advertiser|admin|analyst)$/i;
 const roleControl=()=>buttons(root).find(e=>roleRE.test(text(e)) && !e.closest('[role="listbox"],[role="menu"],[role="option"],[role="menuitem"]'));
 const roleOptions=()=>{
  const control=roleControl();
  if(!control)return [];
  const box=control.getBoundingClientRect();
  // Legacy FB menus use <a>/<li>, often in a portal outside the dialog.
  // Locate rows beneath THIS control; ignore Admin labels behind the modal.
  return all('a,li,button,[role="option"],[role="menuitem"],[role="menuitemradio"],div,span').filter(e=>{
   if(!roleRE.test(text(e)) || e===control || control.contains(e) || e.contains(control))return false;
   const r=e.getBoundingClientRect();
   return r.bottom>box.top && r.top>=box.top-40 && r.top<box.bottom+220 && r.right>box.left-16 && r.left<box.right+16 && r.height<90;
  }).sort((a,b)=>a.contains(b)?1:b.contains(a)?-1:a.getBoundingClientRect().height-b.getBoundingClientRect().height);
 };
 const roleValue=()=>{const control=roleControl();return control && /^ad account admin$/i.test(text(control));};
 const closeButton=scope=>buttons(scope).find(e=>/^close$|^done$|^закрыть$|^готово$/i.test(text(e)));
 // Legacy "Person Added" windows do not always declare role=dialog.
 const successHeadings=all('h1,h2,h3,h4,strong,div,span').filter(e=>/^person added$/i.test(norm(e.innerText||e.textContent)));
 const successScopes=[...dialogs];
 for(const heading of successHeadings){
  for(let e=heading.parentElement;e && e!==document.body && e!==document.documentElement;e=e.parentElement){
   if(closeButton(e)){successScopes.push(e);break;}
  }
 }
 const successDialog=successScopes.find(e=>closeButton(e) && !friendField(e) &&
  !/could not|couldn't|unable|failed|error|не удалось|ошибк/i.test(norm(e.innerText||e.textContent)) &&
  /person added|has been added to your ad account|assigned|success|добавлен|назначен/i.test(norm(e.innerText||e.textContent)));
 const successVisible=!!successDialog || successHeadings.length>0;
 const confirm = () => buttons(root).find(e=>/^confirm$|^assign$|^назначить$|^подтвердить$/i.test(text(e)));
 const listed = () => {
  const heading=all('h1,h2,h3,div,span').find(e=>/^ad account roles$/i.test(text(e)));
  // Keep the lookup out of the Add people dialog and suggestion menus.
  const nodes=all('div,span,td,a');
  return !!name && nodes.some(e=>!e.closest('[role="dialog"],[aria-modal="true"],[role="listbox"],[role="option"]') && !open && !successVisible &&
   (text(e).toLowerCase()===name.toLowerCase() || text(e).toLowerCase().startsWith(name.toLowerCase()+' ')) &&
   (heading || /ad account (admin|advertiser|analyst)/i.test(document.body.innerText||'')));
 };
 if(step==='confirmed')return {done:!!successDialog || (!dialogs.length && listed())};
 if(step==='closed')return {done:!open && !successVisible && !dialogs.length};
 if(step==='close')return successDialog ? point(closeButton(successDialog),true) : {done:!open && !successVisible && !dialogs.length,hint:successVisible?'Person Added виден, ищу Close':''};
 if(step==='dialog')return {done:open};
 if(step==='already'||step==='assigned')return {done:!dialogs.length && listed()?'already':false};
 if(step.startsWith('policy')) {
  const policyText=all('h1,h2,h3,h4,p,div,span').some(e=>{
   const t=norm(e.innerText||e.textContent);
   return t.length<500 && /non[-\u2011\u2013 ]discrimination|thanks for accepting/i.test(t);
  });
  // "By clicking I accept" contains a second label in explanatory text.
  // Only interactive controls are eligible, never an arbitrary matching span.
  const controls=all('button,[role="button"],a,input[type="button"],input[type="submit"],[tabindex]')
   .filter(e=>enabled(e) && (e.matches('button,[role="button"],a,input') || e.tabIndex>=0));
  const caption=e=>norm(e.innerText||e.textContent||e.value||e.getAttribute('aria-label'));
  const accept=policyText && controls.find(e=>/^i accept$/i.test(caption(e)));
  const done=policyText && controls.find(e=>/^done$/i.test(caption(e)));
  const target=accept||done;
  if(target){
   const stage=accept?'accept':'done';
   if(step==='policy-state')return {stage};
   if(step==='policy-clicked')return {stage,done:target.getAttribute('data-fw-policy-click')==='1'};
   if(step==='policy-prepare'){
    target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    return {stage,done:true};
   }
   // Measure after the separate scroll/settle step. Never scroll and click at
   // coordinates measured before the modal finishes moving.
   const r=target.getBoundingClientRect();
   const x=(Math.max(0,r.left)+Math.min(innerWidth,r.right))/2;
   const y=(Math.max(0,r.top)+Math.min(innerHeight,r.bottom))/2;
   const hit=document.elementFromPoint(x,y);
   if(x<0||y<0||x>=innerWidth||y>=innerHeight||!hit||!(hit===target||target.contains(hit)))return {stage,wait:true,hint:'кнопка правил перекрыта'};
   target.setAttribute('data-fw-policy-click','0');
   if(target.__fwPolicyClick)target.removeEventListener('click',target.__fwPolicyClick,true);
   target.__fwPolicyClick=e=>target.setAttribute('data-fw-policy-click',e.isTrusted?'1':'0');
   target.addEventListener('click',target.__fwPolicyClick,{capture:true,once:true});
   return {stage,pointer:{x,y}};
  }
  if(policyText)return {stage:'waiting',wait:true,hint:'окно правил ещё открыто, доступная кнопка не найдена'};
  const add=buttons(document).find(e=>/^add people$/i.test(text(e)));
  return add ? {stage:'clear',done:'clear'} : {stage:'absent',wait:true};
 }
 if(step==='add') {
  if(open)return {done:true};
  const label=all('div,span').find(e=>norm(e.textContent)==='Add people' && e.children.length===0);
  const button=label?.closest('[role="button"],button')||buttons(document).find(e=>/^add people$/i.test(text(e)));
  return point(button||label);
 }
 if(!open && !['close','closed'].includes(step))return {wait:true,hint:'окно Add people не найдено'};
 if(['field-click','field-clicked','field-blur','field','focused','typed'].includes(step)) {
  const input=friendField(root);
  if(!input)return {wait:true,hint:'нет доступного поля Enter a friend'};
  if(step==='field-blur'){input.blur();return {done:true};}
  if(step==='field-clicked')return {done:document.activeElement===input && input.getAttribute('data-fw-trusted-field-click')==='1'};
  if(step==='field-click'){
   input.setAttribute('data-fw-trusted-field-click','0');
   if(input.__fwClickListener)input.removeEventListener('click',input.__fwClickListener,true);
   input.__fwClickListener=e=>input.setAttribute('data-fw-trusted-field-click',e.isTrusted?'1':'0');
   input.addEventListener('click',input.__fwClickListener,{capture:true,once:true});
   return point(input,true);
  }
  if(step==='typed')return {done:norm(input.value??input.textContent)===norm(name)};
  if(step==='focused')return {done:document.activeElement===input};
  input.scrollIntoView({block:'center',behavior:'instant'});
  input.focus({preventScroll:true});
  if(document.activeElement!==input)return {wait:true,hint:'поле не получило фокус'};
  if(typeof input.select==='function')input.select();
  else { const selection=getSelection(),range=document.createRange();range.selectNodeContents(input);selection.removeAllRanges();selection.addRange(range); }
  return {done:true};
 }
 if(step==='role-ready')return {done:!!roleValue() && roleOptions().length===0};
 if(step==='role') {
  const options=roleOptions();
  const admin=options.find(e=>/^ad account admin$/i.test(text(e)));
  if(admin)return point(admin,true);
  if(roleValue() && !options.length)return {done:true};
  if(options.length)return {wait:true,hint:'меню роли открыто, Admin ещё не найден'};
  return point(roleControl(),true);
 }
 if(step==='picked') {
  const input=friendField(root), value=norm(input?.value??input?.textContent).toLowerCase();
  const chips=all('[data-testid],[role="button"],span,div',root).filter(e=>!input?.contains(e) && !e.contains(input) &&
   !e.closest('[role="option"],[role="listbox"]') && text(e).toLowerCase().includes(name.toLowerCase()) && text(e).length<120);
  const remove=buttons(root).some(e=>/remove|удалить/i.test(text(e)));
  return {done:!!name && !!confirm() && enabled(confirm()) && (value!==name.toLowerCase() || (chips.length>0 && remove))};
 }
 if(step==='suggestions'||step==='pick') {
  const input=friendField(root);
  if(!input || !name)return {wait:true};
  const box=input.getBoundingClientRect();
  const rows=all('[role="option"],li,a,div,span').filter(e=>{
   const t=text(e).toLowerCase(),r=e.getBoundingClientRect();
   return e!==input && !e.contains(input) && t.includes(name.toLowerCase()) && t.length<160 &&
    r.width>80 && r.height>16 && r.height<100 && r.top>=box.bottom-4 && r.top<box.bottom+320 &&
    r.right>box.left && r.left<box.right;
  }).sort((a,b)=>text(a).length-text(b).length);
  const option=rows.find(e=>/california|australia|,/.test(text(e).toLowerCase())||e.querySelector('img'))||rows[0];
  if(step==='suggestions')return {done:!!option};
  return point(option,true);
 }
 if(step==='confirm')return point(confirm());
 return {wait:true};
}
export function adsScript(step,name) {return `(${adsDOM.toString()})(${JSON.stringify(step)},${JSON.stringify(name||'')})`;}
