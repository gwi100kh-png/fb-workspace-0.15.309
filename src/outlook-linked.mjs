// Linked recovery mailbox: page-local actions, scoped to the owning profile.
function linkedMicrosoftAction({email,address,code}){
 if(location.protocol!=='https:'||!['login.live.com','login.microsoftonline.com','login.microsoft.com','account.live.com'].includes(location.hostname))return {status:'wrong-host'};
 const text=(document.body?.innerText||document.body?.textContent||'');
 if(/press and hold|prove you.re human|account has been locked/i.test(text))return {status:'manual'};
 const shown=[...document.querySelectorAll('#displayName,#userDisplayName,[data-testid="identityBanner"]')].map(e=>(e.textContent||'').trim()).find(t=>/^[^\s@]+@[^\s@]+$/.test(t));
 if(shown&&shown.toLowerCase()!==email.toLowerCase())return {status:'wrong-account'};
 const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&!e.disabled&&!e.readOnly;};
 const label=e=>(e.innerText||e.value||e.textContent||'').trim();
 const buttons=[...document.querySelectorAll('button,input[type="submit"],[role="button"]')].filter(visible);
 const inputs=[...document.querySelectorAll('input')].filter(visible);
 const put=(e,value)=>{e.focus();const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;if(set)set.call(e,value);else e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));};
 if(code){
  if(!/^\d{6}$/.test(code)||!/enter (?:your |the )?(?:verification )?code|введите код/i.test(text))return {status:'no-code-field'};
  if(/incorrect|expired|invalid code|неверный|ист[её]к/i.test(text))return {status:'rejected'};
  const digits=inputs.filter(e=>e.getAttribute('maxlength')==='1'&&['text','tel','number',''].includes(e.type||''));
  if(digits.length===6){for(let i=0;i<6;i++)put(digits[i],code[i]);}
  else{
   const field=inputs.find(e=>/otc|code|verification/i.test([e.id,e.name,e.autocomplete,e.placeholder,e.getAttribute('aria-label')].join(' ')));
   if(!field)return {status:'no-code-field'};put(field,code);
  }
  const next=buttons.find(e=>/^(next|verify|continue|submit|далее|подтвердить|weiter)$/i.test(label(e)));
  if(next)next.click();
  return {status:'code-submitted'}; // Six-box forms submit automatically.
 }
 if(!/verify your email|confirm your email|подтвердите.*почт/i.test(text))return {status:'waiting'};
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))return {status:'missing-address'};
 // A visible masked domain must agree with the saved recovery address.
 const masked=text.match(/[a-z0-9._+-]*\*+[a-z0-9._+*-]*@([a-z0-9.-]+\.[a-z]{2,})/i);
 if(masked&&masked[1].toLowerCase()!==address.split('@')[1].toLowerCase())return {status:'wrong-address'};
 const fields=inputs.filter(e=>['email','text',''].includes(e.type||'')&&!/search|loginfmt/i.test([e.id,e.name].join(' ')));
 if(fields.length!==1)return {status:'missing-field'};
 put(fields[0],address);
 const send=buttons.find(e=>/^(send code|send|отправить код|отправить|code senden|senden)$/i.test(label(e)));
 if(!send)return {status:'address-filled'};
 send.click();return {status:'address-submitted'};
}
function fboxAction({address,poll}){
 if(location.protocol!=='https:'||!['fviainboxes.com','www.fviainboxes.com'].includes(location.hostname))return {status:'wrong-host'};
 const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&!e.disabled;};
 const label=e=>(e.innerText||e.textContent||e.value||'').trim();
 const parts=String(address||'').trim().split('@');
 const username=parts[0],domain=(parts[1]||'').toLowerCase();
 const domains=['fviainboxes.com','fviadropinbox.com','fviamail.work','dropinboxes.com'];
 if(parts.length!==2||!username||!domains.includes(domain))return {status:'unsupported-domain'};
 const fields=[...document.querySelectorAll('input')].filter(visible);
 const field=fields.find(e=>/enter your username/i.test(e.placeholder||''));
 if(!field)return {status:'missing-field'};
 const domainLabel=e=>label(e).toLowerCase().replace(/^@/,'').trim();
 const selects=[...document.querySelectorAll('select')].filter(visible);
 const select=selects.find(e=>[...e.options].some(o=>domains.includes(domainLabel(o))));
 const option=select?[...select.options].find(o=>domainLabel(o)===domain):null;
 const selected=select?([...select.options].find(o=>o.selected)||[...select.options].find(o=>o.value===select.value)):null;
 const trigger=select?null:[...document.querySelectorAll('[role="combobox"],button,[role="button"]')].filter(visible).find(e=>domains.includes(domainLabel(e))&&!e.closest('[role="listbox"]'));
 const currentDomain=selected?domainLabel(selected):trigger?domainLabel(trigger):'';
 if(field.value!==username||currentDomain!==domain){
  // Trigger the site's paste handler with a full email, without a shared OS clipboard.
  // A synthetic paste has no browser default insertion, so explicitly check its result
  // on the next tick; never assume the handler accepted it.
  if(field.dataset.outlookPasteAddress!==address){
   field.dataset.outlookPasteAddress=address;field.focus();
   try{
    const data=new DataTransfer();data.setData('text/plain',address);
    field.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
   }catch{}
   return {status:'pasting'};
  }
  if(currentDomain!==domain){
   if(select&&option){
    const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value')?.set;
    if(set)set.call(select,option.value);else select.value=option.value;
    select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));
    return {status:'selecting-domain'};
   }
   if(trigger){
    const choices=[...document.querySelectorAll('[role="option"],[role="listbox"] button')].filter(visible);
    const choice=choices.find(e=>domainLabel(e)===domain);
    if(choice){choice.click();return {status:'selecting-domain'};}
    if(trigger.getAttribute('aria-expanded')!=='true')trigger.click();
    return {status:'selecting-domain'};
   }
   return {status:'domain-unconfirmed'};
  }
  if(field.value!==username){
   const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
   field.focus();if(set)set.call(field,username);else field.value=username;
   field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));
   return {status:'filled'};
  }
 }
 // Read only an opened Microsoft message for this recipient, not page-wide digits.
 const nodes=[...document.querySelectorAll('body *')].filter(visible);
 const details=nodes.filter(e=>{
  const t=label(e);return /account-security-noreply@accountprotection\.microsoft\.com/i.test(t)&&/your single.use code/i.test(t);
 }).sort((a,b)=>label(a).length-label(b).length);
 for(const detail of details){
  const t=label(detail);
  // Recipient can live inside an iframe and be absent from the header DOM.
  // The mailbox was already verified above; reject an explicit mismatched greeting.
  const recipient=t.match(/\bHi\s+([^\s@,]+@[^\s@,]+\.[a-z]{2,})/i);
  if(recipient&&recipient[1].toLowerCase()!==address.toLowerCase())continue;
  const match=t.match(/(?:single.use|security|verification) code(?:\s+is)?\s*[:：-]?\s*(\d{6})\b/i);
  // Fbox's copy chip can be an A/SPAN/DIV, with the icon in a separate child.
  const chips=[...detail.querySelectorAll('*')].filter(visible).map(e=>label(e).replace(/[📋📄\uFE0F\u200B-\u200F\uFEFF\s]/gu,''))
   .filter(t=>/^\d{6}$/.test(t));
  const codes=[...new Set([...(match?[match[1]]:[]),...chips])];
  if(codes.length===1)return {status:'code',code:codes[0]};
 }
 // An opened message may still be loading its body/code. Never refresh it away.
 if(details.length)return {status:'waiting-code'};
 const subjects=nodes.filter(e=>/^your single.use code$/i.test(label(e))&&!Array.from(e.children).some(c=>/^your single.use code$/i.test(label(c))));
 const rows=[];
 for(const subject of subjects){
  let row=subject;
  for(let i=0;i<8&&row&&row!==document.body;i++,row=row.parentElement){
   if(/account-security-noreply/i.test(label(row))&&!/account-security-noreply@accountprotection/i.test(label(row))){rows.push(row);break;}
  }
 }
 rows.sort((a,b)=>(a.getBoundingClientRect().top||0)-(b.getBoundingClientRect().top||0));
 const row=rows[0];
 if(row){
  const link=row.closest('a[href]');if(link){try{if(new URL(link.href,location.href).hostname!==location.hostname)return {status:'manual-mail'};}catch{return {status:'manual-mail'};}}
  const last=Number(row.dataset.outlookOpen||0);
  if(!last||Date.now()-last>12000){row.dataset.outlookOpen=String(Date.now());row.click();return {status:'opening-mail'};}
  return {status:'waiting-open'};
 }
 if(subjects.length)return {status:'manual-mail'};
 if(poll){
  const get=[...document.querySelectorAll('button,[role="button"],input[type="submit"]')].filter(visible).find(e=>/^get email$/i.test(label(e)));
  if(!get)return {status:'missing-button'};get.click();return {status:'polling'};
 }
 return {status:'waiting-mail'};
}
export const linkedMicrosoftScript=data=>`(${linkedMicrosoftAction.toString()})(${JSON.stringify(data)})`;
export const fboxScript=data=>`(${fboxAction.toString()})(${JSON.stringify(data)})`;
export class LinkedOutlookRecovery{
 /** @param {{email:string,backupEmail:string}} credentials @param {{now?:()=>number,active?:()=>boolean}} options */
 constructor(credentials,{now=()=>Date.now(),active=()=>true}={}){this.credentials=credentials;this.now=now;this.active=active;this.sent=false;this.submitted=false;this.lastPoll=null;this.started=null;this.mailFound=false;}
 async step(kind,wc,getMailbox){
  if(!this.active())return 'Остановлено.';
  const {email,backupEmail:address}=this.credentials;
  if(this.submitted)return 'Код отправлен. Ждём следующий экран; при ошибке Microsoft потребуется ручное действие.';
  if(!this.sent&&kind!=='code'){
   const r=await wc.executeJavaScript(linkedMicrosoftScript({email,address}));
   if(r?.status==='address-submitted'){this.sent=true;this.started=this.now();}
   if(!this.active())return 'Остановлено.';
   if(r?.status!=='address-submitted')return 'Не удалось подтвердить сохранённый адрес ('+(r?.status||'нет ответа')+'). Проверь поле Microsoft вручную.';
   this.sent=true;this.started=this.now();return 'Код запрошен. Открываем Fbox для сохранённой резервной почты…';
  }
  if(!this.sent){this.sent=true;this.started=this.now();}
  if(this.now()-this.started>120000)return 'Письмо не найдено за 2 минуты. Проверь адрес и Fbox вручную; повторного запроса кода нет.';
  const mailbox=await getMailbox();if(!this.active())return 'Остановлено.';
  if(!mailbox||mailbox.isDestroyed())return 'Вкладка Fbox недоступна.';
  if(mailbox.isLoading())return 'Ожидаем загрузку Fbox…';
  const poll=!this.mailFound&&this.lastPoll===null;
  const r=await mailbox.executeJavaScript(fboxScript({address,poll}));
  if(r?.status==='polling')this.lastPoll=this.now();
  if(['opening-mail','waiting-open','waiting-code','manual-mail','code'].includes(r?.status))this.mailFound=true;
  if(!this.active())return 'Остановлено.';
  if(r?.status==='code'&&/^\d{6}$/.test(r.code||'')){
   if(kind!=='code')return 'Письмо найдено. Ожидаем поле кода в HOT…';
   const put=await wc.executeJavaScript(linkedMicrosoftScript({email,address,code:r.code}));
   if(put?.status==='code-submitted')this.submitted=true;
   if(!this.active())return 'Остановлено.';
   if(put?.status==='code-submitted'){return 'Код из Fbox введён. Возвращаемся в HOT…';}
   return 'Не удалось ввести код ('+(put?.status||'нет ответа')+'). Проверь HOT вручную.';
  }
  if(r?.status==='opening-mail')return 'Открываем верхнее письмо Microsoft в Fbox…';
  if(r?.status==='waiting-code')return 'Письмо открыто, но код пока не удалось прочитать. Get Email не нажимаем.';
  if(this.mailFound&&!['wrong-host','missing-field','manual-mail'].includes(r?.status))return 'Письмо выбрано. Проверяем содержимое без обновления списка.';
  if(['wrong-host','missing-field','missing-button','manual-mail','unsupported-domain','domain-unconfirmed'].includes(r?.status))return 'Fbox требует ручного действия ('+r.status+').';
  return 'Get Email нажат один раз. Ожидаем автообновление входящих Fbox…';
 }
}
