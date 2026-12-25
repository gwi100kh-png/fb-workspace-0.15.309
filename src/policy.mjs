import {parseProxy} from './proxy.mjs';
export const MAX_PROFILES=2000;
import {validFingerprint, buildFingerprint, getDefaultPreset, getGeoDefaults} from './fingerprint.mjs';

export function webURL(value) {
  if (typeof value !== 'string' || value.length > 8192) return null;
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null; } catch { return null; }
}
export function validConfig(data) {
  if(!data||data.version!==1||!Array.isArray(data.profiles)||data.profiles.length>MAX_PROFILES)return false;
  if(data.pageZoomMode!==undefined&&!['normal','large'].includes(data.pageZoomMode))return false;
  if(!(data.fast===undefined||typeof data.fast==='boolean')||!validSavedProxies(data.savedProxies)||!(data.sleepEnabled===undefined||typeof data.sleepEnabled==='boolean')||!(data.sleepMinutes===undefined||[1,5,15].includes(data.sleepMinutes)))return false;
  if(!data.profiles.every(p=>p&&typeof p==='object'&&typeof p.id==='string'&&/^[a-f0-9-]{36}$/.test(p.id)&&typeof p.name==='string'&&p.name.trim().length>0&&p.name.length<=60&&validStoredProxy(p.proxy)&&validTabs(p)&&(p.geo===undefined||p.geo===''||/^[A-Z]{2}$/.test(p.geo))&&(p.gender===undefined||['','female','male'].includes(p.gender))&&(p.note===undefined||(typeof p.note==='string'&&p.note.length<=1000))&&(p.group===undefined||typeof p.group==='string'&&p.group.length<=40)&&(p.color===undefined||['blue','green','amber','purple','rose','gray'].includes(p.color))&&(p.fingerprint===undefined||validFingerprint(p.fingerprint))&&(p.useFingerprint===undefined||typeof p.useFingerprint==='boolean')))return false;
  if(new Set(data.profiles.map(p=>p.id)).size!==data.profiles.length)return false;
  const tabIds=data.profiles.flatMap(p=>Array.isArray(p.tabs)?p.tabs.map(t=>t.id):[]);
  if(new Set(tabIds).size!==tabIds.length)return false;
  return data.active===null||data.profiles.some(p=>p.id===data.active);
}

export function profileFields(data) {
 if (!data || typeof data.name !== 'string' || !data.name.trim() || data.name.trim().length > 60 || typeof data.note !== 'string' || data.note.length > 1000 || typeof data.geo !== 'string' || !['','female','male'].includes(data.gender)) throw Error('Проверь название, гео, пол и заметку.');
 const geo=data.geo.trim().toUpperCase();
 if(geo && !/^[A-Z]{2}$/.test(geo)) throw Error('Гео: две латинские буквы, например AU.');

 let fingerprint;
 try {
   const presetId = (data.fingerprint && data.fingerprint.preset) || data.fingerprintPreset || getDefaultPreset().id;
   const geoDefaults = getGeoDefaults(geo);
   const overrides = {};
   // Prefer explicit user values, then geo defaults
   if (typeof data.fingerprintTimezone === 'string' && data.fingerprintTimezone.trim()) overrides.timezone = data.fingerprintTimezone;
   else if (geoDefaults) overrides.timezone = geoDefaults.tz;
   if (typeof data.fingerprintAcceptLanguage === 'string' && data.fingerprintAcceptLanguage.trim()) overrides.acceptLanguage = data.fingerprintAcceptLanguage;
   else if (geoDefaults) overrides.acceptLanguage = geoDefaults.accept;
   if (Array.isArray(data.fingerprintLanguages) && data.fingerprintLanguages.length) overrides.languages = data.fingerprintLanguages;
   else if (geoDefaults) overrides.languages = geoDefaults.langs;
   if (data.fingerprint && typeof data.fingerprint === 'object') {
     if (data.fingerprint.timezone && !overrides.timezone) overrides.timezone = data.fingerprint.timezone;
     if (data.fingerprint.acceptLanguage && !overrides.acceptLanguage) overrides.acceptLanguage = data.fingerprint.acceptLanguage;
     if (Array.isArray(data.fingerprint.languages) && data.fingerprint.languages.length && !overrides.languages) overrides.languages = data.fingerprint.languages;
   }
   fingerprint = buildFingerprint(presetId, overrides);
   if (!validFingerprint(fingerprint)) throw Error('Некорректная маска браузера.');
 } catch (e) {
   throw Error(e instanceof Error ? e.message : 'Некорректная маска браузера.');
 }

 return {name:data.name.trim(),geo,gender:data.gender,note:data.note, group:typeof data.group==='string'?data.group.slice(0,40):'', fingerprint, useFingerprint:!!data.useFingerprint};
}
export function profileSearchNames(query){
 if(!/[\r\n]/.test(query))return null;
 const seen=new Set();
 return query.split(/\r\n|[\r\n]/).map(s=>s.trim()).filter(name=>{
  const key=name.toLocaleLowerCase();if(!key||seen.has(key))return false;seen.add(key);return true;
 });
}
export function missingProfileNames(profiles,query){
 const available=new Set(profiles.map(p=>p.name.trim().toLocaleLowerCase()));
 return (profileSearchNames(query)||[]).filter(name=>!available.has(name.toLocaleLowerCase()));
}
export function filterProfiles(profiles, query, geo, gender) {
 const q=query.trim().toLocaleLowerCase(),names=profileSearchNames(query);
 const order=names?new Map(names.map((name,index)=>[name.toLocaleLowerCase(),index])):null;
 const result=profiles.filter(p=>(!q || (order?order.has(p.name.trim().toLocaleLowerCase()):p.name.toLocaleLowerCase().includes(q))) && (geo==='all' || (p.geo||'')===geo) && (gender==='all' || (p.gender||'')===gender));
 if(order)result.sort((a,b)=>order.get(a.name.trim().toLocaleLowerCase())-order.get(b.name.trim().toLocaleLowerCase()));
 return result;
}

// Preserve a desktop viewport; the feed still scrolls vertically.
export function fitZoom(width, height) {
 return Math.max(0.25, Math.min(1, width / 1440, height / 900));
}

function validTabs(profile){
 if(!profile||typeof profile!=='object')return false;
 if(profile.tabs===undefined)return profile.selectedTab===undefined;
 if(!Array.isArray(profile.tabs)||!profile.tabs.length)return false;
 const okPin=v=>v===undefined||v===true||v==='outlook'||v==='backup'||v==='mail'||v==='gmx';
 return profile.tabs.every(t=>t && typeof t.id==='string' && /^[a-f0-9-]{36}$/.test(t.id) && okPin(t.pinned) && typeof t.title==='string' && t.title.length<=200 && !!webURL(t.url)) && new Set(profile.tabs.map(t=>t.id)).size===profile.tabs.length && profile.tabs.some(t=>t.id===profile.selectedTab);
}

function validStoredProxy(proxy){
 if(proxy===undefined)return true;
 try{
  const parsed=parseProxy(proxy);
  return !!parsed && parsed.server===proxy.server && typeof proxy.username==='string' && !proxy.password && (proxy.passwordEncrypted===undefined || (typeof proxy.passwordEncrypted==='string' && /^[A-Za-z0-9+/]+=*$/.test(proxy.passwordEncrypted)));
 }catch{return false;}
}

function validSavedProxies(list){
 return list===undefined || (Array.isArray(list) && list.every(p=>p && typeof p.id==='string' && /^[a-f0-9-]{36}$/.test(p.id) && typeof p.name==='string' && !!p.name.trim() && p.name.length<=60 && p.proxy && validStoredProxy(p.proxy)) && new Set(list.map(p=>p.id)).size===list.length && new Set(list.map(p=>p.name.toLocaleLowerCase())).size===list.length);
}

// Validate the complete list before any tabs are created.
export function parseLinkList(value){
 if(typeof value!=='string')throw Error('Вставь ссылки: каждая с новой строки.');
 const result=[];
 for(const [index,line] of value.split(/\r?\n/).entries()){
  const text=line.trim();if(!text)continue;
  const url=webURL(text);
  if(!url)throw Error(`Строка ${index+1}: нужна полная ссылка http:// или https:// без логина и пароля.`);
  result.push(url);
 }
 if(!result.length)throw Error('Вставь хотя бы одну ссылку.');
 return result;
}

// Address bar accepts complete URLs, bare domains and search terms.
export function addressURL(value){
 if(typeof value!=='string')return null;
 const text=value.trim();if(!text||text.length>8192)return null;
 if(/^[a-z][a-z0-9+.-]*:/i.test(text))return webURL(text);
 if(text.startsWith('//'))return webURL('https:'+text);
 if(!/\s/.test(text)&&/^[^/@]+\.[^/@]+/.test(text))return webURL('https://'+text);
 return 'https://www.google.com/search?q='+encodeURIComponent(text);
}


