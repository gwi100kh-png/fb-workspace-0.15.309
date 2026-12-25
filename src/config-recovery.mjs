import {readFileSync, lstatSync, openSync, writeFileSync, fsyncSync, closeSync, renameSync, rmSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {randomUUID} from 'node:crypto';

// Compatibility cleanup: retain every unrelated profile setting and drop obsolete metadata.
export function withoutLegacyExtensions(value){
 const {extensionLibrary:ignored,...config}=value;
 return {...config,profiles:value.profiles.map(profile=>{
  const {extensions:ignored,...rest}=profile;return rest;
 })};
}

function readCurrent(path) {
  try {
    if (!lstatSync(path).isFile()) throw Error('Выбранный путь не является обычным файлом.');
    return readFileSync(path);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw Error('Не удалось прочитать конфигурацию. Проверь права доступа. Файл не заменён.');
  }
}

function fixGeo(profile){
  const value=profile?.geo;
  if(typeof value!=='string'||!value||/^[A-Z]{2}$/.test(value))return profile;
  const geo=/^[a-zA-Z]{2}$/.test(value)?value.toUpperCase():'';
  return {...profile,geo};
}

// If only the geographic code is invalid, keep all unrelated fields and
// avoid the more invasive legacy tab/id repair path.
function geoRepair(raw,privacy,validate){
  try{
    const disk=JSON.parse(raw.toString('utf8'));
    const data=privacy?privacy.decode(disk):disk;
    if(!Array.isArray(data?.profiles))return null;
    const profiles=data.profiles.map(fixGeo);
    const changed=profiles.filter((row,i)=>row!==data.profiles[i]);
    if(changed.length&&validate({...data,profiles})){
      return {config:{...data,profiles},names:changed.map(p=>p.name)};
    }
  }catch(error){if(error?.code==='PROFILE_STORAGE')throw error;}
  return null;
}

export function repairConfig(raw, privacy) {
  let data;
  try { data = JSON.parse(raw.toString('utf8')); }
  catch { throw Error('Файл не читается как JSON. Выбери копию вручную.'); }
  if(privacy)data=privacy.decode(data);
  if (!data || !Array.isArray(data.profiles)) throw Error('В файле нет списка профилей.');
  const seen = new Set();
  const tabSeen = new Set();
  const profiles = data.profiles.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string' && p.name.trim()).map(p => {
    let id = p.id;
    if (seen.has(id) || !/^[a-f0-9-]{36}$/.test(id)) id = randomUUID();
    seen.add(id);
    const tabs = Array.isArray(p.tabs) ? p.tabs.flatMap(t => {
      if (!t || typeof t.url !== 'string' || !/^https?:\/\//.test(t.url)) return [];
      let tid = typeof t.id === 'string' && /^[a-f0-9-]{36}$/.test(t.id) && !tabSeen.has(t.id) ? t.id : randomUUID();
      tabSeen.add(tid);
      const tab = {id:tid, url:t.url.slice(0,8192), title:String(t.title||'Facebook').slice(0,200)};
      if (t.pinned === 'outlook' || t.pinned === 'backup' || t.pinned === 'mail' || t.pinned === 'gmx' || t.pinned === true) tab.pinned = t.pinned;
      if(typeof t.mobile==='boolean')tab.mobile=t.mobile;
      return [tab];
    }) : undefined;
    const selected = tabs?.some(t => t.id === p.selectedTab) ? p.selectedTab : tabs?.[0]?.id;
    const next = {...p, id, name:String(p.name).trim().slice(0,60)};
    if (tabs?.length) { next.tabs = tabs; next.selectedTab = selected; }
    else { delete next.tabs; delete next.selectedTab; }
    delete next.extensions;
    return fixGeo(next);
  });
  if (!profiles.length) throw Error('В файле не осталось профилей с именем.');
  return {version:1, ...(data.protectedProfiles?{protectedProfiles:true}:{}), pageZoomMode:['normal','large'].includes(data.pageZoomMode)?data.pageZoomMode:undefined, profiles, active:profiles.some(p => p.id === data.active) ? data.active : profiles[0].id, savedProxies:data.savedProxies, fast:data.fast, sleepEnabled:data.sleepEnabled, sleepMinutes:[1,5,15].includes(data.sleepMinutes)?data.sleepMinutes:undefined};
}

export function parseConfig(raw, validate, privacy) {
  try {
    const disk = JSON.parse(raw.toString('utf8'));
    const value = privacy?privacy.decode(disk):disk;
    if (validate(value)) return withoutLegacyExtensions(value);
  } catch (error) {if(error?.code==='PROFILE_STORAGE')throw error;}
  // Never include parser messages: they can quote passwords from the input.
  throw Error('Копия не прошла проверку формата. Нужен полный корректный файл настроек. Данные не заменены.');
}

function same(a, b) { return a === null ? b === null : b !== null && a.equals(b); }
function writeExclusive(path, bytes) {
  const fd = openSync(path, 'wx', 0o600);
  try { writeFileSync(fd, bytes); fsyncSync(fd); }
  finally { closeSync(fd); }
}

// All reads, validation and confirmation happen before this function writes.
// A changed destination is never overwritten; the original is retained byte-for-byte.
export function replaceConfig(path, expected, candidate, validate, privacy) {
  const config = parseConfig(candidate, validate, privacy);
  if(privacy&&config.protectedProfiles)candidate=Buffer.from(JSON.stringify(privacy.encode(config)));
  return writeVerified(path,expected,candidate,validate,privacy,expected);
}

// Only called following a separate, local confirmation. A migration backup is
// always protected, even when the previous file was a plain version 1 file.
export function setProfileProtection(path,validate,privacy,enable) {
  const expected=readCurrent(path);
  if(!expected)throw Error('Файл профилей недоступен.');
  const current=parseConfig(expected,validate,privacy);
  const updated={...current};
  if(enable)updated.protectedProfiles=true;
  else delete updated.protectedProfiles;
  const bytes=Buffer.from(JSON.stringify(enable?privacy.encode(updated):updated,null,2));
  if(!isDeepStrictEqual(parseConfig(bytes,validate,privacy),updated))throw Error('После проверки данные различаются. Настройки не изменены.');
  return writeVerified(path,expected,bytes,validate,privacy,enable?bytes:expected);
}

function writeVerified(path,expected,candidate,validate,privacy,backupBytes){
  const config=parseConfig(candidate,validate,privacy);
  if (!same(expected, readCurrent(path))) throw Error('Файл настроек изменился. Перезапусти приложение перед восстановлением.');
  const suffix = new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID();
  const backup = expected === null ? null : path + '.before-restore-' + suffix;
  const temp = path + '.restore-' + suffix + '.tmp';
  try {
    if (backup) {
      writeExclusive(backup, backupBytes);
      if(!same(backupBytes,readCurrent(backup)))throw Error('Не удалось проверить резервную копию.');
    }
    writeExclusive(temp, candidate);
    if(!isDeepStrictEqual(config,parseConfig(readFileSync(temp), validate, privacy)))throw Error('Сохранённые данные не прошли проверку.');
    if (!same(expected, readCurrent(path))) throw Error('Файл настроек изменился. Восстановление отменено.');
    renameSync(temp, path);
    return {config, backup};
  } finally { rmSync(temp, {force:true}); }
}

/** UI callbacks only select and confirm; no profiles or session data are deleted. */
export async function loadProfiles({path, validate, create, chooseAction, chooseFile, confirm, reportError, privacy=/** @type {any} */(undefined)}) {
  const original = readCurrent(path);
  if (original !== null) {
    try { return {config:parseConfig(original, validate, privacy), backup:null}; }
    catch (error) {
     // A locked Keychain must never trigger reset or fallback to blank data.
     if(error?.code==='PROFILE_STORAGE')throw error;
    }
  }
  const reason = original === null ? 'missing' : 'invalid';
  const repair=original===null?null:geoRepair(original,privacy,validate);
  for (;;) {
    const action = await chooseAction(reason,repair?.names||[]);
    if (action === 'cancel') return null;
    if (action === 'create' && reason === 'missing') {
      return replaceConfig(path, original, Buffer.from(JSON.stringify(create(), null, 2)), validate, privacy);
    }
    if (action === 'repair' && reason === 'invalid') {
      const repaired = repair?.config??repairConfig(original,privacy);
      return replaceConfig(path, original, Buffer.from(JSON.stringify(repaired, null, 2)), validate, privacy);
    }
    if (action !== 'choose') return null;
    const selected = await chooseFile();
    if (!selected) return null;
    let candidate, config;
    try {
      candidate = readCurrent(selected);
      if (candidate === null) throw Error('Выбранный файл не найден.');
      config = parseConfig(candidate, validate, privacy);
    } catch {
      await reportError('Выбранную копию нельзя восстановить: файл недоступен или не прошёл проверку. Исходные данные сохранены.');
      continue;
    }
    if (!await confirm({file:selected, count:config.profiles.length, replacing:original !== null})) return null;
    // On write errors stop; do not silently fall back to a blank configuration.
    return replaceConfig(path, original, candidate, validate, privacy);
  }
}
