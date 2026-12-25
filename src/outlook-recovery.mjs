// In-page actions for Outlook recovery email workflow.
// Only return an address or a one-time code to the main process; never log them.
const allow=(host)=>host==='smvmail.com'||host==='www.smvmail.com';
function visible(e){if(!e)return false;const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!e.disabled;}
function label(e){return String(e.innerText||e.value||e.textContent||e.getAttribute('aria-label')||'').trim();}
function button(text){return [...document.querySelectorAll('button,input[type="submit"],[role="button"]')].filter(visible).find(e=>text.test(label(e)));}
function candidateAddress(){
 const candidates=[...document.querySelectorAll('input')].filter(visible).map(e=>e.value||'');
 const matched=candidates.find(v=>/^[a-z0-9._+%-]+@smvmail\.com$/i.test(v.trim()));
 return matched?matched.trim():null;
}
export function smvGenerateAddress(){
 if(!allow(location.hostname))return {error:'wrong-host'};
 const generate=button(/generate (a )?random address/i);
 if(!generate)return {error:'generate-button-missing'};
 generate.click();return {clicked:true};
}
export function smvReadAddress(){if(!allow(location.hostname))return {error:'wrong-host'};return {address:candidateAddress()};}
export function smvCopyAddress(){
 if(!allow(location.hostname))return {error:'wrong-host'};
 const copy=button(/^copy( address)?$/i);
 if(!copy)return {status:'not-found'};
 copy.click();return {status:'copied'};
}
export function smvOpenInbox(){
 if(!allow(location.hostname))return {error:'wrong-host'};
 const open=button(/^(view|open) inbox$/i);
 if(!open)return {error:'view-inbox-missing'};
 open.click();return {clicked:true};
}
export function smvReadMicrosoftCode(){
 if(!allow(location.hostname))return {status:'wrong-host'};
 const subject=/personal microsoft account security code|microsoft account security code/i;
 // The SMVMail inbox uses clickable DIV rows. Restrict clicks to a subject
 // element inside the inbox and let the DOM click bubble to React's row handler.
 const main=document.querySelector?.('main')||document.body||document;
 const all=[...(main?.querySelectorAll?.('*')||document.querySelectorAll('*'))];
 const nodes=(all.length?all:[...document.querySelectorAll('a,button,[role="button"],li,article,tr,[role="row"]')]).filter(visible);
 const subjectLeaves=nodes.filter(e=>subject.test(label(e))&&!Array.from(e.children||[]).some(c=>subject.test(label(c))));
 const leaf=subjectLeaves.sort((a,b)=>label(a).length-label(b).length)[0];
 // Opened message detail must be separate from the inbox-list subject.
 // Only read a code from a message body, never the inbox preview or the page.
 const bodySelectors='[role="dialog"],article,.email-body,.message-body,[class*="message-content"],[class*="email-content"],[class*="mail-body"],[class*="mail-content"]';
 const bodyElements=[...document.querySelectorAll(bodySelectors)].filter(visible);
 const detail=bodyElements.find(e=>/microsoft/i.test(label(e))&&/security code|verification code/i.test(label(e))&&/\b\d{6}\b/.test(label(e)));
 if(detail){
  const content=label(detail);
  const match=content.match(/(?:security|verification|confirmation|one.time)\s*code\s*(?:is|:|—|-)??\s*([0-9]{6})\b/i)
   ||content.match(/\b([0-9]{6})\b(?=[\s\S]{0,140}(?:security|verification)\s*code)/i);
  return match?{status:'code',code:match[1]}:{status:'waiting-code'};
 }
 if(!leaf)return {status:'waiting-mail'};
 const row=leaf.closest?.('a,button,[role="button"],[role="row"],tr,li,article')||leaf;
 const href=row.getAttribute?.('href');
 if(href){try{if(new URL(href,location.href).hostname!==location.hostname)return {status:'manual-mail'};}catch{return {status:'manual-mail'};}}
 // Do not keep clicking every 2.5s while a message is being opened.
 // Dataset is attached to the leaf to survive repeated probes on the same row.
 const now=Date.now();
 const last=Number(leaf.dataset?.fbOpenAttempt||0);
 if(!last||now-last>12000){
  if(leaf.dataset)leaf.dataset.fbOpenAttempt=String(now);
  (row===leaf?leaf:row).click();
  return {status:'opening-mail'};
 }
 return {status:'waiting-open'};
}
export function microsoftRecoveryStep(address){
 if(location.hostname!=='account.live.com')return {status:'wrong-host'};
 const content=(document.body?.innerText||'').toLowerCase();
 if(/let.s prove you.re human|press and hold|your account has been locked/.test(content))return {status:'human'};
 const codeInputs=[...document.querySelectorAll('input')].filter(visible).filter(e=>/code|otc|verification/i.test([e.id,e.name,e.autocomplete,e.placeholder,e.getAttribute('aria-label')].join(' ')));
 if(codeInputs.length)return {status:'code-input'};
 const inputs=[...document.querySelectorAll('input[type="email"],input[type="text"]')].filter(visible);
 const recovery=inputs.find(e=>!/search|loginfmt/i.test([e.id,e.name,e.placeholder].join(' ')));
 if(recovery&&address){
  const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
  setter?.call(recovery,address);recovery.dispatchEvent(new Event('input',{bubbles:true}));recovery.dispatchEvent(new Event('change',{bubbles:true}));
  const next=button(/^(next|continue|send code|verify)$/i);
  if(!next)return {status:'address-filled'};
  next.click();return {status:'address-submitted'};
 }
 const add=button(/^add email$/i);
 if(add){add.click();return {status:'opened-add-email'};}
 return {status:'waiting-recovery'};
}
export function microsoftInsertCode(code){
 if(location.hostname!=='account.live.com'||!/^\d{4,8}$/.test(code))return {status:'invalid'};
 const inputs=[...document.querySelectorAll('input')].filter(visible);
 const field=inputs.find(e=>/code|otc|verification/i.test([e.id,e.name,e.autocomplete,e.placeholder,e.getAttribute('aria-label')].join(' ')));
 if(!field)return {status:'no-code-field'};
 const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
 setter?.call(field,code);field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));
 const submit=button(/^(next|verify|continue|submit)$/i);
 if(!submit)return {status:'code-filled'};
 submit.click();return {status:'code-submitted'};
}
const helpers=`const allow=${allow.toString()};${visible.toString()};${label.toString()};${button.toString()};${candidateAddress.toString()};`;
const exec=(fn,arg)=>`(()=>{${helpers};return (${fn.toString()})(${arg===undefined?'':JSON.stringify(arg)});})()`;
export const smvGenerateScript=exec(smvGenerateAddress);
export const smvReadScript=exec(smvReadAddress);
export const smvCopyScript=exec(smvCopyAddress);
export const smvInboxScript=exec(smvOpenInbox);
export const smvCodeScript=exec(smvReadMicrosoftCode);
export const microsoftRecoveryScript=(address)=>exec(microsoftRecoveryStep,address);
export const microsoftCodeScript=(code)=>exec(microsoftInsertCode,code);
