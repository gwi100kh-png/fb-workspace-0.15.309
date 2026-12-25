const fail=message=>{throw Error(message);};
const facebookHost=host=>host==='facebook.com'||host.endsWith('.facebook.com');

// Recognised export metadata terminates the cookie field. Do not split arbitrary
// pipes: they are legal in raw cookie values.
export function cookieFieldEnd(text){
 return text.search(/\|(?=\s*(?:Mozilla\/|EAA|\[FBAN\/|[^\s|]+@|(?:datr|c_user|xs)=))/);
}

// Parse everything before touching a new, isolated session. Never echo secrets in errors.
export function parseFacebookCookies(input,now=Date.now()/1000){
 if(input===undefined||input==='')return [];
 if(typeof input!=='string'||input.length>65536)fail('Cookies: вставь текст размером не более 64 КБ.');
 let text=input.trim();if(!text)return [];
 // A single account record may prefix the cookie header with unrelated credentials.
 // Extract only the header; never retain, interpret or report prefix fields.
 if(!text.startsWith('[')&&!text.startsWith('{')&&text.includes('|')&&!/^(?:Cookie:\s*)?[!#$%&'*+.^_`~0-9A-Za-z-]+\s*=/.test(text)){
  if(/[\r\n]/.test(text))fail('Cookies: вставь данные одного аккаунта, одной строкой.');
  const marker=/\|\s*(?=(?:Cookie:\s*)?(?:datr|sb|wd|c_user|xs|fr|locale|pas|wl_cbv|fbl_st)\s*=)/i.exec(text);
  if(!marker)fail('Cookies: в строке аккаунта не найден блок cookies.');
  text=text.slice(marker.index+marker[0].length);
 }

 const end=cookieFieldEnd(text);
 if(!text.startsWith('[')&&!text.startsWith('{')&&end>=0)text=text.slice(0,end).trim();

 let entries;
 if(text.startsWith('[')||text.startsWith('{')){
  let data;try{data=JSON.parse(text);}catch{fail('Cookies: неверный JSON.');}
  entries=Array.isArray(data)?data:data?.cookies;
  if(!Array.isArray(entries))fail('Cookies: нужен JSON-массив или объект с массивом cookies.');
 }else{
  entries=text.replace(/^Cookie:\s*/i,'').split(';').map(s=>s.trim()).filter(Boolean).map(part=>{
   const at=part.indexOf('=');if(at<=0)fail('Cookies: ожидается строка name=value; name=value.');
   const name=part.slice(0,at).trim();
   if(/^(domain|path|expires|max-age|secure|httponly|samesite)$/i.test(name))fail('Cookies: вставь заголовок Cookie или JSON, а не Set-Cookie.');
   return {name,value:part.slice(at+1),domain:'.facebook.com',path:'/',secure:true,httpOnly:name==='xs'};
  });
 }
 if(!entries.length||entries.length>150)fail('Cookies: допустимо от 1 до 150 записей.');
 const seen=new Set();
 return entries.map((c,index)=>{
  const bad=()=>fail(`Cookies: проверь запись №${index+1}. Нужны корректные данные Facebook.`);
  if(!c||typeof c!=='object'||typeof c.name!=='string'||! /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(c.name)||typeof c.value!=='string'||/[\x00-\x20\x7f;]/.test(c.value)||c.name.length+c.value.length>4096)bad();
  for(const key of ['secure','httpOnly','hostOnly','session'])if(c[key]!==undefined&&typeof c[key]!=='boolean')bad();
  if(c.partitionKey!==undefined||c.partitioned===true)fail(`Cookies: разделённая cookie №${index+1} не поддерживается.`);
  let source;
  if(c.url!==undefined){try{source=new URL(c.url);}catch{bad();}if(!['https:','http:'].includes(source.protocol)||source.username||source.password||!facebookHost(source.hostname))bad();}
  const domain=c.domain??source?.hostname??'.facebook.com';
  if(typeof domain!=='string')bad();
  const host=domain.replace(/^\./,'').toLowerCase();
  if(!/^[a-z0-9.-]+$/.test(host)||!facebookHost(host)||host.includes('..'))bad();
  if(source&&source.hostname!==host&&!source.hostname.endsWith('.'+host))bad();
  const path=c.path??'/';if(typeof path!=='string'||!path.startsWith('/')||/[\x00-\x20\x7f;?#]/.test(path))bad();
  const sameSites={unspecified:'unspecified',no_restriction:'no_restriction',none:'no_restriction',lax:'lax',strict:'strict'};
  const siteKey=c.sameSite===undefined?'unspecified':String(c.sameSite).toLowerCase();if(!Object.hasOwn(sameSites,siteKey))bad();const sameSite=sameSites[siteKey];
  const secure=c.secure??true;if(sameSite==='no_restriction'&&!secure)bad();
  const hostOnly=c.hostOnly??!domain.startsWith('.');
  const cookie={url:`${secure?'https':'http'}://${host}${path}`,name:c.name,value:c.value,path,secure,httpOnly:c.httpOnly??false,sameSite};
  if(!hostOnly)cookie.domain='.'+host;
  const expiry=c.expirationDate??c.expires;
  if(c.session!==true&&expiry!==undefined&&expiry!==-1){
   if(typeof expiry!=='number'||!Number.isFinite(expiry)||expiry<=now)fail(`Cookies: срок записи №${index+1} истёк или указан неверно.`);
   cookie.expirationDate=expiry;
  }
  if(c.name.startsWith('__Secure-')&&!secure)bad();
  if(c.name.startsWith('__Host-')&&(!secure||!hostOnly||path!=='/'))bad();
  const key=host+'\n'+path+'\n'+c.name;if(seen.has(key))return null;seen.add(key);
  return cookie;
 }).filter(Boolean);
}

export async function installCookiesInNewSession(ses,cookies){
 try{
  for(const cookie of cookies)await ses.cookies.set(cookie);
  await ses.cookies.flushStore();
 }catch{
  try{await ses.clearStorageData({storages:['cookies']});await ses.cookies.flushStore();}
  catch{throw Error('Импорт cookies не завершён, очистка новой сессии не удалась. Профиль не создан.');}
  const error=Error('Не удалось импортировать cookies. Новая сессия очищена, профиль не создан.');
  error.code='COOKIE_IMPORT_ROLLED_BACK';throw error;
 }
}

// Existing profiles must never use the new-session importer, which clears on failure.
export async function mergeCookiesInSession(ses,cookies){
 const key=c=>(c.domain||new URL(c.url).hostname).replace(/^\./,'').toLowerCase()+'\n'+(c.path||'/')+'\n'+c.name;
 const existing=await ses.cookies.get({});
 const previous=new Map(existing.map(c=>[key(c),c]));
 const touched=[];
 try{
  for(const cookie of cookies){
   const old=previous.get(key(cookie));
   // Electron includes HttpOnly cookies in write access only if httpOnly is true.
   // Header imports carry no attributes: never downgrade an existing HttpOnly cookie.
   const update={...cookie,httpOnly:!!(cookie.httpOnly||old?.httpOnly)};
   touched.push(update);await ses.cookies.set(update);
  }
  await ses.cookies.flushStore();
 }catch{
  let failed=false;
  for(const cookie of touched.reverse()){
   try{
    const old=previous.get(key(cookie));
    if(old){
     const restored={url:`${old.secure?'https':'http'}://${old.domain.replace(/^\./,'')}${old.path||'/'}`,name:old.name,value:old.value,path:old.path||'/',secure:old.secure,httpOnly:old.httpOnly,sameSite:old.sameSite};
     if(!old.hostOnly)restored.domain=old.domain;
     if(old.expirationDate!==undefined)restored.expirationDate=old.expirationDate;
     // Expire only the exact imported scope when undoing an HttpOnly upgrade.
     if(cookie.httpOnly&&!old.httpOnly)await ses.cookies.set({...cookie,expirationDate:1});
     await ses.cookies.set(restored);
    }else await ses.cookies.set({...cookie,expirationDate:1});
   }catch{failed=true;}
  }
  try{await ses.cookies.flushStore();}catch{failed=true;}
  throw Error(failed?'Не удалось завершить добавление cookies. Часть изменений могла сохраниться; повтори загрузку.':'Не удалось добавить cookies. Прежние cookies восстановлены.');
 }
}


// Tolerance is restricted to a brand-new profile, never existing-profile append.
export async function cookiesForNewProfile(ses,text){
 let cookies;
 try{cookies=parseFacebookCookies(text);}catch{return 'Некорректные cookies';}
 if(!cookies.length)return 'Cookies отсутствуют';
 try{await installCookiesInNewSession(ses,cookies);return '';}
 catch(error){if(error.code==='COOKIE_IMPORT_ROLLED_BACK')return 'Cookies не загрузились; сессия очищена';throw error;}
}
