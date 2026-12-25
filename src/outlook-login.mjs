import {parseColonRow} from './facebook-data.mjs';
export const OUTLOOK_URL='https://outlook.live.com/mail/?prompt=select_account&culture=ru-ru&country=ru';
export function isMicrosoftLogin(url){try{const u=new URL(url);return u.protocol==='https:'&&['login.live.com','login.microsoftonline.com','outlook.live.com','account.live.com'].includes(u.hostname);}catch{return false;}}
export function parseMailCredentials(line){
 if(typeof line!=='string'||line.length>65536||/[\r\n]/.test(line))throw Error('Вставь данные одного аккаунта одной строкой.');
 // Reuse the Facebook colon-row boundaries so the two login buttons read
 // the *same* Outlook address and password from this account export.
 // Cookie validation is intentionally irrelevant to filling the email form.
 if(!/\||----+|\t/.test(line)&&line.includes(':')){
  let colon;
  try{colon=parseColonRow(line.trim());}
  catch{throw Error('Не удалось распознать почтовые данные в строке аккаунта. Проверь адрес Outlook и разделители.');}
  if(colon){
   const email=colon.email||(/^[^\s@]+@(hotmail|outlook|live|msn)\.com$/i.test(colon.login)?colon.login:'');
   if(!email||! /^[^\s@|]+@(hotmail|outlook|live|msn)\.com$/i.test(email))throw Error('Первый адрес почты должен быть Hotmail/Outlook.');
   return {email,password:colon.email?colon.mailPassword:colon.password,backupEmail:colon.backupEmail||''};
  }
 }
 const separator=/\||----+|\t/.test(line)?/\||----+|\t+/:line.includes(',')?/,/:/\s+/;
 const parts=line.trim().split(separator);
 const isEmail=value=>/^[^\s@|,;]+@[^\s@|,;]+\.[^\s@|,;]+$/.test(value);
 const emails=[];
 for(let index=0;index<parts.length;index++){
  // An address-looking password is still a password.
  if(index===1&&!isEmail(parts[0].trim()))continue;
  const email=parts[index].trim();
  if(isEmail(email)){emails.push({email,index});index++;}
 }
 const primary=emails[0];
 if(!primary||!/^[^\s@|]+@(hotmail|outlook|live|msn)\.com$/i.test(primary.email))throw Error('Первый адрес почты должен быть Hotmail/Outlook.');
 if(emails.length>2)throw Error('В строке больше двух адресов почты. Оставь основной и резервный.');
 return {email:primary.email,password:parts[primary.index+1]||'',backupEmail:emails[1]?.email||''};
}
export function fillMailDOM(credentials){
 // Recheck after navigation, before touching any fields.
 if(location.protocol!=='https:'||!['login.live.com','login.microsoftonline.com','outlook.live.com','account.live.com'].includes(location.hostname))return {error:'Открой страницу входа Microsoft.'};
 const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return !e.disabled&&!e.readOnly&&r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&!e.closest('[hidden],[aria-hidden="true"]');};
 const find=selector=>[...document.querySelectorAll(selector)].find(visible);
 const recovery=[...document.querySelectorAll('h1,h2,h3,[role="heading"],div,span')].some(e=>visible(e)&&/^(add an email address|verify your email|verify your email address|confirm your email|подтвердите адрес электронной почты|подтвердите свою электронную почту|подтверждение адреса электронной почты|добавьте адрес электронной почты|добавить адрес электронной почты)$/i.test((e.innerText||e.textContent||'').replace(/\s+/g,' ').trim()));
 if(location.hostname==='account.live.com'&&!recovery)return {error:'Для этой страницы Microsoft заполнение не предусмотрено.'};
 const pass=recovery?null:find('input[type="password"]');
 const email=find('input[name="loginfmt"],input[name="login"],input[type="email"],input[autocomplete="username"],input#i0116');
 const recoveryCandidates=recovery?[...document.querySelectorAll('input[type="email"],input[name="EmailAddress"],input#EmailAddress,input[type="text"],input:not([type])')].filter(visible):[];
 const target=recovery?(recoveryCandidates.length===1?recoveryCandidates[0]:null):pass||email;
 if(!target)return {error:'Поле входа не найдено. Дождись загрузки страницы Microsoft.'};
 const value=recovery?credentials.backupEmail:pass?credentials.password:credentials.email;
 if(!value||!value.trim())return {error:recovery?'В данных нет резервной почты. Укажи второй адрес после основного адреса и его пароля.':'После адреса почты не указан пароль.'};
 const shown=[...document.querySelectorAll('#displayName,#userDisplayName,[data-testid="identityBanner"]')].map(e=>e.textContent.trim()).find(t=>/^[^\s@]+@[^\s@]+$/.test(t));
 if((pass||recovery)&&shown&&shown.toLowerCase()!==credentials.email.toLowerCase())return {error:'На странице выбрана другая почта. Сначала выбери нужный аккаунт Microsoft.'};
 target.focus();
 const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
 if(setter)setter.call(target,value);else target.value=value;
 target.dispatchEvent(new Event('input',{bubbles:true}));target.dispatchEvent(new Event('change',{bubbles:true}));
 return {done:target.value===value,field:recovery?'recovery-email':pass?'password':'email'};
}
export const mailFillScript=credentials=>`(${fillMailDOM.toString()})(${JSON.stringify(credentials)})`;
