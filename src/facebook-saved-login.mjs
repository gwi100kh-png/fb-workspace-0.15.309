// Narrow support for Facebook's remembered-profile home screen.
function savedProfileStep({action='probe',password=''}){
 if(location.protocol!=='https:'||!(location.hostname==='facebook.com'||location.hostname.endsWith('.facebook.com'))||!['/','/login/','/login.php'].includes(location.pathname))return {kind:'none'};
 const visible=e=>!!e&&e.getClientRects().length>0&&!e.disabled&&e.getAttribute('aria-disabled')!=='true';
 const label=e=>(e.innerText||e.textContent||e.getAttribute('aria-label')||e.value||'').replace(/\s+/g,' ').trim();
 const buttons=[...document.querySelectorAll('button,[role="button"],input[type="submit"],a')].filter(visible);
 // Do not confuse a generic Continue/checkpoint with the saved-profile chooser.
 if(!buttons.some(e=>/^(use another profile|использовать другой профиль)$/i.test(label(e)))||!buttons.some(e=>/^(create new account|создать аккаунт|создать новый аккаунт)$/i.test(label(e))))return {kind:'none'};
 const passes=[...document.querySelectorAll('input[type="password"]')].filter(visible);
 if(passes.length===1){
  const pass=passes[0],scope=pass.closest('[role="dialog"],[aria-modal="true"],form')||pass.parentElement?.parentElement;
  if(!scope)return {kind:'none'};
  const logins=[...scope.querySelectorAll('button,[role="button"],input[type="submit"]')].filter(visible).filter(e=>/^(log in|login|войти)$/i.test(label(e)));
  if(logins.length!==1)return {kind:'none'};
  if(action==='fill'){
   if(!password)return {kind:'saved-password',ok:false};
   pass.focus();const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
   if(setter)setter.call(pass,password);else pass.value=password;
   pass.dispatchEvent(new Event('input',{bubbles:true}));pass.dispatchEvent(new Event('change',{bubbles:true}));
   return {kind:'saved-password',ok:pass.value===password};
  }
  if(action==='submit'){
   if(!password||pass.value!==password)return {kind:'saved-password',ok:false};
   logins[0].click();return {kind:'saved-password',ok:true};
  }
  return {kind:'saved-password'};
 }
 if(passes.length)return {kind:'none'};
 const next=buttons.filter(e=>/^(continue|продолжить)$/i.test(label(e)));
 if(next.length!==1)return {kind:'none'};
 if(action==='continue')next[0].click();
 return {kind:'saved-profile',ok:action==='continue'};
}
export const savedFacebookScript=(action='probe',password='')=>`(${savedProfileStep.toString()})(${JSON.stringify({action,password})})`;
