export function webmailProvider(url){
 try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)return null;
  if(['mail.com','www.mail.com','login.mail.com'].includes(u.hostname))return 'mail';
  if(['gmx.com','www.gmx.com','login.gmx.com'].includes(u.hostname))return 'gmx';
 }catch{}return null;
}
export function parseWebmailCredentials(line,provider){
 if(typeof line!=='string'||line.length>65536||/[\r\n]/.test(line))throw Error('Вставь данные одного аккаунта одной строкой.');
 if(!['mail','gmx'].includes(provider))throw Error('Неизвестная почта.');
 const separator=/\||----+|\t/.test(line)?/\||----+|\t+/:line.includes(',')?/,/:/\s+/;
 const parts=line.trim().split(separator);
 const mailDomains=new Set(('mail.com email.com post.com accountant.com activist.com adexec.com alumni.com archaeologist.com bartender.net chef.net chemist.com collector.org columnist.com comic.com hairdresser.net consultant.com contractor.net counsellor.com diplomats.com dr.com engineer.com financier.com fireman.net gardener.com geologist.com graphic-designer.com graduate.org legislator.com lobbyist.com minister.com musician.org optician.com orthodontist.net pediatrician.com photographer.net physicist.net politician.com priest.com programmer.net registerednurses.com repairman.com secretary.net socialworker.net sociologist.com songwriter.net webname.com hackermail.com acdcfan.com angelic.com discofan.com elvisfan.com hiphopfan.com kissfans.com madonnafan.com metalfan.com ninfan.com ravemail.com reggaefan.com californiamail.com dallasmail.com nycmail.com sanfranmail.com usa.com africamail.com australiamail.com berlin.com brazilmail.com chinamail.com dublin.com dutchmail.com englandmail.com europe.com arcticmail.com europemail.com germanymail.com irelandmail.com israelmail.com italymail.com koreamail.com mexicomail.com moscowmail.com munich.com asia.com polandmail.com safrica.com scotlandmail.com spainmail.com swedenmail.com swissmail.com torontomail.com atheist.com disciples.com muslim.com protestant.com reborn.com reincarnate.com religious.com saintly.com cutey.com dbzmail.com doramail.com galaxyhit.com hilarious.com iname.com 2trom.com innocent.com keromail.com myself.com toothfairy.com toke.com tvstar.com uymail.com artlover.com cheerful.com execs.com techie.com').split(' '));
 const isAddress=value=>/^[^\s@|,;]+@[^\s@|,;]+\.[^\s@|,;]+$/.test(value);
 const matchesDomain=value=>{
  if(!isAddress(value))return false;
  const host=value.split('@')[1].toLowerCase();
  return provider==='mail'?mailDomains.has(host):/^gmx\.(?:com|us|net|de|at|ch|co\.uk|fr|es|it|org|info|biz|eu|li)$/.test(host);
 };
 // In full account records field 2 is the Facebook password, not a mailbox.
 const fullRecord=parts.length>2&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parts[0].trim());
 const matches=[];
 for(let index=0;index<parts.length;index++){
  if(fullRecord&&index===1)continue;
  const email=parts[index].trim();
  if(isAddress(email)){
   if(matchesDomain(email))matches.push({email,index});
   index++; // Never treat the next field (mail password) as another address.
  }
 }
 if(matches.length!==1)throw Error(matches.length?'Найдено несколько адресов этой почты. Оставь один адрес с паролем.':`В строке не найден адрес ${provider==='mail'?'почты mail.com (включая email.com и другие её домены)':'почты GMX'}. Проверь адрес и разделители.`);
 const {email,index}=matches[0];const password=parts[index+1]||'';
 if(!password.trim())throw Error('Сразу после адреса почты должен быть указан пароль почты.');
 return {email,password};
}
export function fillWebmailDOM(credentials,provider,verifyOnly=false){
 const hosts=provider==='mail'?['mail.com','www.mail.com','login.mail.com']:provider==='gmx'?['gmx.com','www.gmx.com','login.gmx.com']:[];
 if(location.protocol!=='https:'||!hosts.includes(location.hostname))return {error:'Открой страницу входа выбранной почты.'};
 const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return !e.disabled&&!e.readOnly&&r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&!e.closest('[hidden],[aria-hidden="true"]');};
 const directPassword=document.querySelector('input#login-password');
 const passwords=directPassword&&visible(directPassword)?[directPassword]:[...document.querySelectorAll('input[type="password"]')].filter(visible);
 if(passwords.length!==1)return {error:'Открой одну форму Log in и повтори «Заполнить».'};
 const password=passwords[0],scope=password.closest('form')||document;
 const directEmail=scope.querySelector('input#login-email');
 const logins=directEmail&&visible(directEmail)?[directEmail]:[...scope.querySelectorAll('input[type="email"],input[name="username"],input[name="email"],input[name="login"],input[autocomplete="username"],input#login-email,input#login-username,input[placeholder="Email address"]')].filter(visible);
 if(logins.length!==1)return {error:'Поле адреса почты не найдено однозначно. Открой форму Log in.'};
 if(verifyOnly)return {done:logins[0].value===credentials.email&&password.value===credentials.password,error:'Сайт очистил или заменил поля. Открой форму Log in и повтори заполнение.'};
 if(!credentials.email||!credentials.password)return {error:'Нет адреса или пароля почты.'};
 const set=(el,value)=>{el.focus();const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;if(setter)setter.call(el,value);else el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};
 set(logins[0],credentials.email);logins[0].blur?.();set(password,credentials.password);password.blur?.();
 return {done:logins[0].value===credentials.email&&password.value===credentials.password};
}
export const webmailFillScript=(credentials,provider,verifyOnly=false)=>`(${fillWebmailDOM.toString()})(${JSON.stringify(credentials)},${JSON.stringify(provider)},${JSON.stringify(verifyOnly)})`;
