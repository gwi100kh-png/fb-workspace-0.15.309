import {decodeSecret} from './totp.mjs';
import {parseFacebookCookies,cookieFieldEnd} from './cookie-import.mjs';

function normalizeSecret(value){
 const clean=value.replace(/[\s-]/g,'').toUpperCase();
 if(clean.length<16||clean.length>128||!/^[A-Z2-7]+=*$/.test(clean))return '';
 try{const bytes=decodeSecret(clean);bytes.fill(0);return clean.replace(/=+$/,'');}catch{return '';}
}
const emailPattern=/^[^\s@|,;]+@[^\s@|,;]+\.[^\s@|,;]+$/;
const groupedPattern=/\b[A-Z2-7]{4}(?:[ -]+[A-Z2-7]{4}){3,31}(?=\s|$)/gi;

// Some account exports use login:password:BASE32_SECRET:BASE64_COOKIE_HEADER.
// Only recognise this layout when the leading login and 2FA field are
// unambiguous. In particular, ':' also appears inside ordinary cookie values.
const colonLogin=/^(?:\d{5,20}|[^\s:@|]+@[^\s:@|]+\.[^\s:@|]+)$/;
const cookieStart=/^(?:Cookie:\s*)?(?:dpr|datr|sb|wd|c_user|xs|fr|locale|pas|wl_cbv|fbl_st)\s*=/i;
function decodeCookieExport(value){
 const trimmed=value.trim();
 if(cookieStart.test(trimmed)||trimmed.startsWith('[')||trimmed.startsWith('{'))return trimmed;
 // Do not silently decode arbitrary data: accept only canonical Base64
 // whose decoded content is recognisably a Facebook Cookie header or JSON.
 if(trimmed.length<16||trimmed.length>65536||trimmed.length%4!==0||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(trimmed))return '';
 try{
  const decoded=atob(trimmed);
  if(decoded.length>65536||/[\x00-\x08\x0b-\x1f\x7f]/.test(decoded))return '';
  if(cookieStart.test(decoded)||decoded.startsWith('[')||decoded.startsWith('{'))return decoded;
 }catch{}
 return '';
}
// A colon record may contain Facebook credentials, a grouped 2FA key,
// Outlook credentials and optionally cookies:
// login:fb-password:2FA:outlook@email:mail-password:cookie-export.
// Do not treat the Outlook address and password as part of the cookies.
function parseColonRemainder(tail){
 const initial=tail.trim();
 const firstColon=initial.indexOf(':');
 const firstField=(firstColon<0?initial:initial.slice(0,firstColon)).trim();
 if(!emailPattern.test(firstField))return {email:'',backupEmail:'',mailPassword:'',cookiesText:decodeCookieExport(initial)||initial};
 if(firstColon<0)return {email:firstField,backupEmail:'',mailPassword:'',cookiesText:''};
 const rest=initial.slice(firstColon+1);
 // The suffix is a cookie block only if its *whole content* is recognised.
 // Thus colons inside Facebook passwords or cookie values remain intact.
 let cookieOffset=-1;
 for(let at=rest.indexOf(':');at!==-1;at=rest.indexOf(':',at+1)){
  if(decodeCookieExport(rest.slice(at+1))){cookieOffset=at+1;break;}
 }
 const mailFields=cookieOffset<0?rest:cookieOffset===0?'':rest.slice(0,cookieOffset-1);
 const cookieField=cookieOffset<0?'':rest.slice(cookieOffset);
 // Support an optional second email, but preserve ':' in the first
 // password (common for generated passwords).
 let mailPassword=mailFields,backupEmail='';
 const backupMatch=/(?:^|:)([^:@\s]+@[^:@\s]+\.[^:@\s]+)(?::|$)/g;
 for(const match of mailFields.matchAll(backupMatch)){
  const leading=mailFields.slice(0,match.index);
  if(!leading)continue;
  backupEmail=match[1];
  mailPassword=leading;
  break;
 }
 return {email:firstField,backupEmail,mailPassword,cookiesText:cookieField?(decodeCookieExport(cookieField)||cookieField):''};
}
export function parseColonRow(text){
 const first=text.indexOf(':');
 if(first<1||!colonLogin.test(text.slice(0,first)))return null;
 const second=text.indexOf(':',first+1);
 const login=text.slice(0,first).trim();
 if(second<0)return {login,password:text.slice(first+1),secret:'',cookiesText:'',email:'',backupEmail:'',mailPassword:''};
 // Look for the secret first; the password itself may contain colons.
 for(let start=second;start>=first+1;start=text.indexOf(':',start+1)){
  if(start<0)break;
  const end=text.indexOf(':',start+1);
  const potential=end<0?text.slice(start+1):text.slice(start+1,end);
  const secret=normalizeSecret(potential);
  if(!secret)continue;
  const trailing=end<0?'':text.slice(end+1);
  return {login,password:text.slice(first+1,start),secret,...parseColonRemainder(trailing)};
 }
 // Accept login:password:cookie-header without 2FA.
 const cookiesText=decodeCookieExport(text.slice(second+1));
 if(cookiesText)return {login,password:text.slice(first+1,second),secret:'',cookiesText,email:'',backupEmail:'',mailPassword:''};
 if(text[second+1]===':'){
  const cookiesWithoutKey=decodeCookieExport(text.slice(second+2));
  if(cookiesWithoutKey)return {login,password:text.slice(first+1,second),secret:'',cookiesText:cookiesWithoutKey,email:'',backupEmail:'',mailPassword:''};
 }
 // No 2FA: recognise the unambiguous Facebook-password:mail-address:mail-password layout.
 const remainder=text.slice(second+1);
 const emailHead=remainder.slice(0,remainder.indexOf(':')<0?undefined:remainder.indexOf(':'));
 if(emailPattern.test(emailHead))return {login,password:text.slice(first+1,second),secret:'',...parseColonRemainder(remainder)};
 throw Error('Данные Facebook: не удалось распознать поля после разделителей «:».');
}

// Keep explicit field boundaries and empty fields. Protect grouped 2FA before
// splitting whitespace; never reinterpret the explicit password as an email/key.
export function parseFacebookData(input,{allowInvalidCookies=false}={}){
 /** @type {{login:string,password:string,email:string,backupEmail:string,secret:string,cookiesText:string,cookieWarning?:boolean}} */
 const result={login:'',password:'',email:'',backupEmail:'',secret:'',cookiesText:''};
 if(input===undefined||input==='')return result;
 if(typeof input!=='string'||input.length>65536)throw Error('Данные Facebook: не более 64 КБ текста.');
 const validateCookies=value=>{try{parseFacebookCookies(value);return true;}catch(error){if(!allowInvalidCookies)throw error;result.cookieWarning=true;return false;}};
 const text=input.trim();if(!text)return result;
 if(/[\r\n]/.test(text))throw Error('Данные Facebook: вставь один аккаунт одной строкой.');
 if(/^[\[{]/.test(text)||/^(?:Cookie:\s*)?[\w-]+\s*=/.test(text)){
  const valid=validateCookies(text);const end=cookieFieldEnd(text);result.cookiesText=valid?(/^[\[{]/.test(text)||end<0?text:text.slice(0,end).trim()):'';return result;
 }
 const colon=parseColonRow(text);
 if(colon){
  result.login=colon.login;result.password=colon.password.trim();result.secret=colon.secret;result.email=colon.email||'';result.backupEmail=colon.backupEmail||'';
  if(colon.cookiesText){result.cookiesText=colon.cookiesText;if(!validateCookies(result.cookiesText))result.cookiesText='';}
  return result;
 }
 let accountPart=text;
 const marker=/(?:\||----+|,|\s)\s*(?=(?:Cookie:\s*)?(?:datr|sb|wd|c_user|xs|fr|locale|pas|wl_cbv|fbl_st)\s*=)/i.exec(text);
 if(marker){
  accountPart=text.slice(0,marker.index);
  result.cookiesText=text.slice(marker.index+marker[0].length).trim();
  // A pipe followed by another named field marks the end of the cookie field.
  const end=cookieFieldEnd(result.cookiesText);
  if(end>=0)result.cookiesText=result.cookiesText.slice(0,end).trim();
  if(!validateCookies(result.cookiesText))result.cookiesText='';
  // This export has no login/password fields: m is a format marker.
  if(accountPart.trim()==='m'){return result;}
  if(end>=0)accountPart+='|'+text.slice(marker.index+marker[0].length+end+1);
 }
 const hasStrong=/\||----+|\t/.test(accountPart);
 const split=hasStrong?/\||----+|\t+/:accountPart.includes(',')?/,/:/\s+/;
 let parts=accountPart.split(split).map(x=>x.trim());
 if(!hasStrong&&!accountPart.includes(',')){
  // Compact only recognised grouped keys, leaving the first two tokens intact.
  const head=/^(\S+)\s+(\S+)(?:\s+([\s\S]*))?$/.exec(accountPart);
  if(head){const tail=(head[3]||'').replace(groupedPattern,m=>normalizeSecret(m)||m);parts=[head[1],head[2],...tail.split(/\s+/).filter(Boolean)];}
 }
 result.login=parts[0]||'';
 result.password=parts[1]||'';
 // Common mixed dump: login|password ABCD EFGH ...|email.
 // Split a trailing grouped key only when a nonempty password precedes it.
 const suffix=/^(.+?)\s+([A-Z2-7]{4}(?:[ -]+[A-Z2-7]{4}){3,31})$/i.exec(result.password);
 if(suffix&&normalizeSecret(suffix[2])){result.password=suffix[1];result.secret=normalizeSecret(suffix[2]);}
 const candidates=parts.slice(2);
 for(const [offset,field] of candidates.entries()){
  if(!field)continue;
  if(emailPattern.test(field)){
   if(!result.email)result.email=field;else if(!result.backupEmail)result.backupEmail=field;
   continue;
  }
  // Fields immediately after an email are mail passwords, even if Base32-like.
  const index=offset+2;
  if(index>2&&emailPattern.test(parts[index-1]))continue;
  const key=normalizeSecret(field);
  if(key){if(result.secret&&result.secret!==key)throw Error('Найдено несколько ключей 2FA. Оставь один ключ для аккаунта.');result.secret=key;}
 }
 return result;
}
