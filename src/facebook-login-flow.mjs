import {savedFacebookScript} from './facebook-saved-login.mjs';
// Facebook login screen detection. Operates only inside the selected Facebook webview.
// Shared resolver: probe and insertion MUST choose the same input on the same screen.
// Facebook's 2FA form sometimes labels the field with an adjacent <label> or a
// floating div, leaving name/placeholder/aria-label empty. Never infer a code
// input from an arbitrary page: require a Facebook 2FA screen and reject login fields.
const codeFieldResolver=String.raw`
 const find2faCodeInput=()=>{
  const bodyText=(document.body?.innerText||'').slice(0,12000);
  const isTwoFaPage=/\/(?:two_step_verification|two_factor)(?:\/|$)/i.test(location.pathname)||/go to your authentication app|enter the 6.digit code|enter your (?:login|security|confirmation) code|authentication app.*6.digit code/i.test(bodyText);
  if(!isTwoFaPage)return null;
  const visible=e=>!!e&&e.getClientRects().length>0;
  if([...document.querySelectorAll('input[type="password"]')].some(visible))return null;
  const candidates=[...document.querySelectorAll('input,textarea')].filter(e=>{
   if(!visible(e)||e.disabled||e.readOnly)return false;
   if(e.tagName.toLowerCase()==='textarea')return true;
   return !['hidden','submit','button','checkbox','radio','password','email','file','search'].includes((e.getAttribute('type')||'text').toLowerCase());
  });
  const description=e=>{
   const chunks=[e.getAttribute('aria-label'),e.getAttribute('placeholder'),e.getAttribute('name'),e.getAttribute('id'),e.getAttribute('autocomplete'),e.getAttribute('data-testid')];
   if(e.labels)chunks.push(...[...e.labels].map(l=>l.innerText||l.textContent||''));
   const parent=e.parentElement;
   if(parent){
    const near=(parent.innerText||parent.textContent||'').trim();
    if(near.length<140)chunks.push(near);
    const preceding=e.previousElementSibling;
    if(preceding){const t=(preceding.innerText||preceding.textContent||'').trim();if(t.length<80)chunks.push(t);}
   }
   return chunks.filter(Boolean).join(' ').trim();
  };
  const matches=candidates.filter(e=>/(?:code|otp|one.?time|verification|6.digit)/i.test(description(e)));
  if(matches.length===1)return matches[0];
  // Unique empty/unlabelled input on the *explicit* authenticator-code page.
  // This covers Facebook's floating 'Code' label, without guessing on generic checkpoints.
  if(candidates.length===1&&(/go to your authentication app/i.test(bodyText)||/\/two_step_verification\/two_factor(?:\/|$)/i.test(location.pathname)))return candidates[0];
  return null;
 };
`;

export const facebookLoginProbeScript=`(() => {
 const visible=e=>!!e&&e.getClientRects().length>0;
 if(document.readyState==='loading'||!document.body)return {kind:'waiting',reason:'page-loading'};
 const text=(document.body?.innerText||'').slice(0,18000);
 const remembered=${savedFacebookScript()};if(remembered.kind!=='none')return {kind:remembered.kind};
 // Facebook sometimes returns an expired authentication flow after Log in.
 // This is a restartable request error, not an unknown 2FA checkpoint.
 // Require the specific error explanation so a generic "Invalid request"
 // elsewhere on Facebook does not restart a legitimate verification step.
 if(/invalid request/i.test(text)&&/we could not validate your request|please try starting the flow from the beginning/i.test(text)&&['/two_step_verification','/two_factor','/checkpoint'].some(path=>location.pathname===path||location.pathname.startsWith(path+'/')))return {kind:'invalid-request'};
 const buttons=[...document.querySelectorAll('button,[role="button"],input[type="submit"]')].filter(visible);
 const label=e=>(e.innerText||e.getAttribute('aria-label')||e.value||'').trim().replace(/\\s+/g,' ');
 const find=re=>buttons.find(e=>re.test(label(e)));
 const email=document.querySelector('input[name="email"],input[id="email"],input[autocomplete="username"]');
 const password=document.querySelector('input[name="pass"],input[id="pass"],input[autocomplete="current-password"]');
 ${codeFieldResolver}
 const code=find2faCodeInput();
 if(email&&password&&visible(email)&&visible(password)&&find(/^(log in|login|войти|entrar|iniciar sesi[oó]n)$/i))return {kind:'login'};
 // The method picker can overlay a still-visible code input from the page
 // underneath it. The modal wins; never inject a TOTP code before a method
 // has been selected and the picker has gone away.
 if(/choose a way to confirm that it.s you/i.test(text)&&/authentication app/i.test(text))return {kind:'choose-app'};
 if(code&&find(/^continue$/i))return {kind:'code'};
 if(/check your notifications on another device/i.test(text)&&find(/try another way/i))return {kind:'choose-other'};
 if(/trust this device/i.test(text)&&find(/trust this device/i))return {kind:'trust'};
 if(location.hostname.endsWith('facebook.com')&&!/(login|two_step_verification|two_factor|checkpoint)/i.test(location.pathname)&&document.querySelector('[role="navigation"],a[aria-label="Facebook"]')&&!visible(password))return {kind:'done'};
 if(/go to your authentication app/i.test(text)||location.pathname.startsWith('/two_step_verification/two_factor'))return {kind:'waiting',reason:'2fa-input-loading'};
 if(/checkpoint|two_step_verification|two_factor/i.test(location.pathname))return {kind:'manual',message:'Facebook запрашивает дополнительную проверку, которую сценарий не распознал.'};
 return {kind:'waiting'};
})()`;
export function facebookLoginClickScript(target){
 const patterns={login:'^(?:log in|login|войти|entrar|iniciar sesi[oó]n)$',other:'try another way',continue:'^continue$',trust:'trust this device'};
 if(!Object.hasOwn(patterns,target))throw Error('Unknown login action');
 return `(() => {const re=new RegExp(${JSON.stringify(patterns[target])},'i');const buttons=[...document.querySelectorAll('button,[role="button"],input[type="submit"]')];const el=buttons.find(e=>e.getClientRects().length&&re.test((e.innerText||e.getAttribute('aria-label')||e.value||'').trim()));if(!el||el.disabled||el.getAttribute('aria-disabled')==='true')return false;el.click();return true;})()`;
}
// Resolve the *visible option row* first. Meta can draw the blue radio circle
// in a sibling branch of the actual <input>, or render it without any native
// input at all. In either case a checked input alone is not reliable evidence.
// All matching is constrained to the visible Choose a way... dialog.
const authenticatorPickerResolver=String.raw`
 const visible=e=>!!e&&typeof e.getClientRects==='function'&&e.getClientRects().length>0;
 const norm=s=>String(s||'').replace(/\s+/g,' ').trim();
 const getText=e=>norm(e?.innerText||e?.textContent||'');
 const bounds=e=>e&&typeof e.getBoundingClientRect==='function'?e.getBoundingClientRect():null;
 const isAuth=t=>/\bauthentication app\b/i.test(t);
 const isOther=t=>/notification on another device|approve the login from another device/i.test(t);
 const pickerHeading=[...document.querySelectorAll('h1,h2,h3,[role="heading"],div,span')]
  .find(e=>visible(e)&&/^choose a way to confirm that it.s you$/i.test(getText(e)));
 const modalCandidates=[...document.querySelectorAll('[role="dialog"],[aria-modal="true"]')].filter(visible);
 let root=pickerHeading?modalCandidates.find(e=>e===pickerHeading||e.contains?.(pickerHeading)):null;
 if(!root&&pickerHeading){
  for(let a=pickerHeading.parentElement,depth=0;a&&depth<12;a=a.parentElement,depth++){
   if([...a.querySelectorAll('button,[role="button"],input[type="submit"]')]
      .some(e=>visible(e)&&/^continue$/i.test(getText(e)||e.value||e.getAttribute?.('aria-label')))){
     root=a;break;
   }
  }
 }
 // No heading = no safe option selection, even if unrelated text appears on the page.
 const pickerOpen=!!pickerHeading||/choose a way to confirm that it.s you/i.test(document.body?.innerText||'')||modalCandidates.some(m=>[...m.querySelectorAll('label,[role="option"],div')].some(e=>/authentication app/i.test(getText(e)))&&[...m.querySelectorAll('button,[role="button"],input[type="submit"]')].some(e=>/^continue$/i.test(getText(e))));
 root=root||(pickerOpen?(modalCandidates[0]||document):null);
 const radioNodes=root?[...root.querySelectorAll('input[type="radio"],[role="radio"]')]:[];
 const matches=[];
 if(root){
  for(const e of [...root.querySelectorAll('label,[role="option"],[role="radio"],div,li'),...root.querySelectorAll('label,[role="option"],div')]){
   if(!visible(e))continue;
   const t=getText(e),b=bounds(e);
   if(!b||!isAuth(t)||isOther(t)||t.length>190||b.width<160||b.height<32||b.height>125)continue;
   // Never use a giant modal/page container: target a single option row.
   if(!matches.includes(e))matches.push(e);
  }
 }
 // Smallest option-shaped ancestor containing the title and its description.
 matches.sort((x,y)=>{
  const a=bounds(x),b=bounds(y);
  return Math.abs(a.height-66)-Math.abs(b.height-66)||a.width-b.width;
 });
 const row=matches[0]||null;
 const rb=bounds(row);
 const radioFromAncestry=radioNodes.filter(r=>{
  for(let a=r.parentElement,depth=0;a&&depth<7;a=a.parentElement,depth++){
   const t=getText(a);
   if(isAuth(t)&&!isOther(t)&&t.length<=240)return true;
  }
  return false;
 });
 // An unrelated portal may hold the radio separately from the text subtree.
 // In that case require a uniquely matching short label and geometric Y match.
 const matchingLabel=[...((root?.querySelectorAll('label,span,div,[role="option"]'))||[])]
  .filter(e=>isAuth(getText(e))&&!isOther(getText(e))&&getText(e).length<=120&&bounds(e));
 const proximityMatches=radioNodes.filter(r=>matchingLabel.some(l=>{
  const x=bounds(r),y=bounds(l);
  return x&&y&&x.width>0&&x.height>0&&y.height<=100&&Math.abs((x.top+x.bottom)/2-(y.top+y.bottom)/2)<32;
 }));
 const nearRadio=r=>{
  if(!rb||!r)return false;
  const box=bounds(r);
  if(box&&box.width>0&&box.height>0){
   const cy=(box.top+box.bottom)/2;
   return cy>=rb.top-10&&cy<=rb.bottom+10&&box.left>=rb.left+rb.width*0.45;
  }
  // Hidden native inputs may have no geometry; associate by containment.
  return row.contains?.(r)===true;
 };
 const nearbyRadios=radioNodes.filter(nearRadio);
 const matchedRadios=nearbyRadios.length?nearbyRadios:(radioFromAncestry.length===1?radioFromAncestry:proximityMatches.length===1?proximityMatches:[]);
 const isChecked=r=>r?.checked===true||r?.getAttribute?.('aria-checked')==='true'||r?.getAttribute?.('data-state')==='checked';
 const checkByRadio=matchedRadios.some(isChecked);
 const visualRadioSelected=()=>{
  if(!rb||typeof document.elementsFromPoint!=='function'||typeof getComputedStyle!=='function')return false;
  const cy=(rb.top+rb.bottom)/2;
  const sx=rb.right-Math.min(34,Math.max(14,rb.width*0.045));
  const nodes=document.elementsFromPoint(sx,cy)||[];
  const blue=str=>{
   const m=/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(str||'');
   if(!m)return false;
   const r=+m[1],g=+m[2],b=+m[3];
   return b>140&&b>r+55&&b>g+30;
  };
  for(const node of nodes){
   if(!visible(node))continue;
   const box=bounds(node);
   if(!box||box.width>65||box.height>65||box.width<4||box.height<4)continue;
   if(box.left<rb.left+rb.width*0.7||box.top<rb.top-5||box.bottom>rb.bottom+5)continue;
   const style=getComputedStyle(node);
   if(blue(style.backgroundColor)||blue(style.borderColor)||blue(style.color)&&node.tagName?.toLowerCase()==='svg')return true;
   // The painted blue indicator may be inside a styled wrapper.
   for(const child of node.querySelectorAll?.('*')||[]){
    const cb=bounds(child);
    if(cb&&cb.width<=48&&cb.height<=48&&cb.width>=4&&cb.height>=4){
     const cs=getComputedStyle(child);
     if(blue(cs.backgroundColor)||blue(cs.borderColor)||blue(cs.fill))return true;
    }
   }
  }
  return false;
 };
 const selected=!!(row||matchedRadios.length)&&(checkByRadio||(!!row&&visualRadioSelected()));
 const choosePoint=()=>{
  if(!pickerOpen||!rb)return null;
  // Click the centre of the text/action row, never the small painted circle.
  const x=rb.left+Math.min(rb.width-60,Math.max(65,rb.width*0.52)),y=(rb.top+rb.bottom)/2;
  if(x<0||y<0||x>=innerWidth||y>=innerHeight)return null;
  const hit=document.elementFromPoint?.(x,y);
  if(hit&&hit!==row&&!row.contains?.(hit))return null;
  return {x,y};
 };
 const continueButton=()=>{
  if(!root)return null;
  const bs=[...root.querySelectorAll('button,[role="button"],input[type="submit"]')]
   .filter(e=>visible(e)&&/^continue$/i.test(getText(e)||e.value||e.getAttribute?.('aria-label'))&&
    !e.disabled&&e.getAttribute?.('aria-disabled')!=='true');
  return bs.length===1?bs[0]:null;
 };
`;
export const facebookLoginAppSelectedScript=`(() => {${authenticatorPickerResolver}return selected;})()`;
export const facebookLoginAppPointScript=`(() => {${authenticatorPickerResolver}
 if(selected)return {selected:true};
 if(!pickerOpen||matchedRadios.length!==1)return null;
 const b=bounds(matchedRadios[0]);
 if(!b||b.width<5||b.height<5)return null;
 const x=(b.left+b.right)/2,y=(b.top+b.bottom)/2;
 if(x<0||y<0||x>=innerWidth||y>=innerHeight)return null;
 return {x,y};
})()`;
export const facebookLoginAppRowPointScript=`(() => {${authenticatorPickerResolver}
 if(selected)return {selected:true};
 return choosePoint();
})()`;
export const facebookLoginContinuePointScript=`(() => {${authenticatorPickerResolver}
 if(!selected)return null;
 const button=continueButton(),b=bounds(button);
 if(!b||b.width<20||b.height<20)return null;
 const x=(b.left+b.right)/2,y=(b.top+b.bottom)/2;
 if(x<0||y<0||x>=innerWidth||y>=innerHeight)return null;
 const hit=document.elementFromPoint?.(x,y);
 if(hit&&hit!==button&&!button.contains?.(hit))return null;
 return {x,y};
})()`;
// This intentionally returns only structural, non-secret diagnostics.
export const facebookLoginAppDiagnosticScript=`(() => {${authenticatorPickerResolver}
 return {pickerOpen,optionFound:!!row,radioCandidates:matchedRadios.length,selected,
  nativeChecked:checkByRadio,visualChecked:!!row&&visualRadioSelected(),
  rowClickable:!!choosePoint(),continueFound:!!continueButton()};
})()`;
export const facebookLoginModalContinueClickScript=`(() => {${authenticatorPickerResolver}
 if(!selected)return false;
 const button=continueButton();
 if(!button||typeof button.click!=='function')return false;
 button.click();
 return true;
})()`;
export const facebookLoginChooseAppScript=`(() => {${authenticatorPickerResolver}
 if(selected)return true;
 if(!pickerOpen)return false;
 if(row&&typeof row.click==='function'){row.click();return true;}
 if(matchedRadios.length===1&&typeof matchedRadios[0].click==='function'){matchedRadios[0].click();return true;}
 return false;
 return true;
})()`;
export function facebookLoginCodeScript(code){
 if(!/^\d{6}$/.test(code))throw Error('Invalid TOTP code');
 return `(() => {${codeFieldResolver}const el=find2faCodeInput();if(!el)return false;const proto=el.tagName.toLowerCase()==='textarea'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;const setter=Object.getOwnPropertyDescriptor(proto,'value')?.set;if(!setter)return false;setter.call(el,${JSON.stringify(code)});el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return el.value===${JSON.stringify(code)};})()`;
}
