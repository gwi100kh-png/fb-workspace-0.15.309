// Conservative, page-local Outlook sign-in classifier and action helper.
// Human verification and recovery-email confirmation are deliberately manual.
export const OUTLOOK_FLOW_HOSTS=new Set(['outlook.live.com','login.live.com','login.microsoftonline.com','login.microsoft.com','account.live.com']);
export function classifyOutlookPage({host,text='',hasPassword=false,hasEmail=false,hasCode=false,buttons=[]}){
 if(!OUTLOOK_FLOW_HOSTS.has(host))return 'outside';
 const content=String(text).toLowerCase().replace(/\s+/g,' ');
 if(/this site is temporarily unavailable|temporarily unavailable due to maintenance|этот сайт временно недоступен/.test(content))return 'unavailable';
 if(/your account has been locked|let.s prove you.re human|press and hold|press again|keep going|account has been blocked|ваша учетная запись заблокирована|докажите, что вы человек/.test(content))return 'human';
 if(/your account has been unblocked|account has been unlocked|учетная запись разблокирована/.test(content))return 'unblocked';
 if(/we.re updating our terms|we are updating our terms|updated the microsoft services agreement|обновляем (наши )?условия/.test(content))return 'terms';
 if(/create a passkey|save a passkey|set up a passkey|setting up your passkey|use passkeys|создать ключ доступа|создание ключа доступа/i.test(content))return 'passkey';
 if(/stay signed in|keep me signed in|оставаться в системе|не выходить из системы/i.test(content))return 'stay-signed-in';
 if(/enter (your |the )?(verification )?code|verification code|security code|введите код|код подтверждения/.test(content)||hasCode)return 'code';
 if(/add (an? )?email|add email|verify your email|verify your email address|добавьте адрес электронной почты|подтвердите адрес электронной почты/.test(content))return 'recovery';
 if(host==='outlook.live.com'&&/inbox|входящие|new mail|новое сообщение/.test(content))return 'complete';
 if(hasPassword)return 'password';
 if(hasEmail)return 'email';
 if(buttons.some(s=>/^(sign in|войти|next|далее|weiter)$/i.test(s))&&host==='outlook.live.com')return 'landing';
 return 'waiting';
}
// Runs only on approved Microsoft hosts; no input values are returned.
export function outlookPageProbe(){
 const host=location.hostname;
 if(!['outlook.live.com','login.live.com','login.microsoftonline.com','login.microsoft.com','account.live.com'].includes(host))return {host,kind:'outside'};
 const visible=e=>{if(!e)return false;const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden';};
 const body=(document.body?.innerText||'').slice(0,12000);
 const text=[...document.querySelectorAll('h1,h2,h3,[role="heading"],button,[role="button"]')].filter(visible).map(e=>(e.innerText||e.textContent||'').trim()).filter(Boolean).join(' ').slice(0,4000);
 const password=[...document.querySelectorAll('input[type="password"]')].find(visible);
 const email=[...document.querySelectorAll('input[name="loginfmt"],input#i0116,input[type="email"],input[autocomplete="username"]')].find(visible);
 const code=[...document.querySelectorAll('input[name="otc"],input[autocomplete="one-time-code"]')].find(visible);
 const buttons=[...document.querySelectorAll('button,input[type="submit"],[role="button"]')].filter(visible).map(e=>(e.innerText||e.value||e.getAttribute('aria-label')||'').trim()).filter(Boolean).slice(0,40);
 return {host,text:(text+' '+body).slice(0,10000),hasPassword:!!password,hasEmail:!!email,hasCode:!!code,buttons};
}
export function outlookSubmitNext(){
 if(!['login.live.com','login.microsoftonline.com','login.microsoft.com'].includes(location.hostname))return false;
 const visible=e=>{if(!e)return false;const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&!e.disabled;};
 const items=[...document.querySelectorAll('#idSIButton9,button[type="submit"],input[type="submit"],button')].filter(visible);
 const next=items.find(e=>/^(next|далее|sign in|войти|weiter)$/i.test((e.innerText||e.value||'').trim()));
 if(!next)return false;
 next.click();return true;
}
// Only clicks the ordinary Next button on the Microsoft updated-terms notice.
// Re-check the heading at click-time, and never act on a human challenge.
export function outlookAcceptTermsNext(){
 if(location.hostname!=='account.live.com')return false;
 const heading=[...document.querySelectorAll('h1,h2,[role="heading"]')].map(e=>(e.textContent||'').trim()).join(' ').toLowerCase();
 if(!/we.re updating our terms|we are updating our terms/.test(heading))return false;
 const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!e.disabled;};
 const candidates=[...document.querySelectorAll('button,input[type="submit"],[role="button"]')].filter(visible);
 const next=candidates.find(e=>/^(next|далее)$/i.test((e.innerText||e.value||e.textContent||'').trim()));
 if(!next)return false;
 next.click();return true;
}
export function outlookUnblockedContinue(){
 if(location.hostname!=='account.live.com')return false;
 const heading=[...document.querySelectorAll('h1,h2,[role="heading"]')].map(e=>(e.textContent||'').trim()).join(' ').toLowerCase();
 if(!/your account has been unblocked|account has been unlocked/.test(heading))return false;
 const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&!e.disabled;};
 const next=[...document.querySelectorAll('button,input[type="submit"],[role="button"]')].filter(visible).find(e=>/^(continue|продолжить)$/i.test((e.innerText||e.value||e.textContent||'').trim()));
 if(!next)return false;
 next.click();return true;
}
export const outlookTermsScript=`(${outlookAcceptTermsNext.toString()})()`;
export const outlookUnblockedScript=`(${outlookUnblockedContinue.toString()})()`;
export const outlookProbeScript=`(${outlookPageProbe.toString()})()`;
export const outlookSubmitScript=`(${outlookSubmitNext.toString()})()`;

// Dismiss optional passkey enrollment only; do not interact with a security challenge.
export function outlookDismissPasskey(){
 if(!['account.live.com','login.live.com','login.microsoftonline.com','login.microsoft.com'].includes(location.hostname))return false;
 const text=(document.body?.innerText||'').toLowerCase();
 if(!/create a passkey|save a passkey|set up a passkey|setting up your passkey|use passkeys|создать ключ доступа/.test(text))return false;
 const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&!e.disabled;};
 const candidates=[...document.querySelectorAll('button,input[type="button"],input[type="submit"],[role="button"]')].filter(visible);
 const cancel=candidates.find(e=>/^(cancel|not now|skip|maybe later|отмена|не сейчас|пропустить)$/i.test((e.innerText||e.value||e.textContent||'').trim()));
 if(!cancel)return false;
 cancel.click();return true;
}
export function outlookStaySignedInYes(){
 if(!['account.live.com','login.live.com','login.microsoftonline.com','login.microsoft.com'].includes(location.hostname))return false;
 const text=(document.body?.innerText||'').toLowerCase();
 if(!/stay signed in|keep me signed in|оставаться в системе|не выходить из системы/.test(text))return false;
 const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&!e.disabled;};
 const yes=[...document.querySelectorAll('button,input[type="submit"],[role="button"]')].filter(visible).find(e=>/^(yes|да)$/i.test((e.innerText||e.value||e.textContent||'').trim()));
 if(!yes)return false;
 yes.click();return true;
}
export const outlookPasskeyScript=`(${outlookDismissPasskey.toString()})()`;
export const outlookStayScript=`(${outlookStaySignedInYes.toString()})()`;

// Recover from Microsoft's generic maintenance/error page via its visible ordinary Sign in link.
// No action is taken on human verification screens.
export function outlookUnavailableSignIn(){
 if(location.hostname!=='account.live.com')return false;
 const content=(document.body?.innerText||'').toLowerCase();
 if(!/this site is temporarily unavailable|temporarily unavailable due to maintenance|этот сайт временно недоступен/.test(content))return false;
 const visible=e=>{const r=e.getBoundingClientRect(),style=getComputedStyle(e);return r.width>0&&r.height>0&&style.visibility!=='hidden'&&style.display!=='none';};
 const link=[...document.querySelectorAll('a[href]')].filter(visible).find(e=>/^(sign in|войти)$/i.test((e.innerText||e.textContent||'').trim())&&/^https:\/\/(?:login\.live\.com|login\.microsoftonline\.com|login\.microsoft\.com|account\.live\.com)(?:[/:?#]|$)/i.test(e.href));
 if(!link)return false;
 link.click();return true;
}
export const outlookUnavailableScript=`(${outlookUnavailableSignIn.toString()})()`;
