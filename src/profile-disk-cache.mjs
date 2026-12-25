import {lstat,readdir,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {clearProfileResourceCache} from './profile-cache.mjs';

// Explicit allowlist. NEVER include cookies, Local Storage, IndexedDB,
// Service Worker, CacheStorage, Session Storage or authentication data.
const DISPOSABLE = [
 ['HTTP Cache','Cache'],
 ['Network Cache','Network/Cache'],
 ['Code Cache','Code Cache'],
 ['GPUCache','GPUCache'],
 ['DawnCache','DawnCache'],
 ['GrShaderCache','GrShaderCache'],
 ['ShaderCache','ShaderCache'],
];
async function stat(path){try{return await lstat(path);}catch(e){if(e.code==='ENOENT')return null;throw e;}}
async function bytes(path){
 const s=await stat(path);if(!s)return 0;
 if(s.isSymbolicLink())throw Error('Символическая ссылка в каталоге кэша');
 if(!s.isDirectory())return s.size;
 let size=0;for(const name of await readdir(path))size+=await bytes(join(path,name));return size;
}
function add(map,name,n){if(!map[name])map[name]={before:0,removed:0,remaining:0,skipped:0};map[name].before+=n;}
// isInactive(id): true ONLY when no renderer or popup uses this profile.
// This prevents removing live GPU and compiled-script cache files.
export async function clearVerifiedProfileCaches(ids,sessionFor,partitionRoot,progress,isInactive=(_id)=>false){
 const result={completed:0,failed:[],before:0,freed:0,remaining:0,unmeasured:0,skippedLive:0,byCategory:{},errors:[]};
 const root=resolve(partitionRoot);
 progress(0,ids.length);
 for(const id of ids){
  let failed=false;
  try{
   if(!/^[a-zA-Z0-9-]+$/.test(id))throw Error('Некорректный ID профиля');
   const ses=sessionFor(id),expected=join(root,'profile-'+id);
   if(!ses.storagePath||resolve(ses.storagePath)!==expected)throw Error('Неожиданный путь сессии');
   for(const path of [root,expected]){const s=await stat(path);if(s&&(!s.isDirectory()||s.isSymbolicLink()))throw Error('Небезопасный путь профиля');}
   const inactive=Boolean(isInactive(id));
   const sizes=[];
   // Validate all paths and symlinks BEFORE deleting any folder.
   for(const [name,relative] of DISPOSABLE){
    const parts=relative.split('/');let cur=expected;
    for(const part of parts){cur=join(cur,part);const s=await stat(cur);if(s?.isSymbolicLink())throw Error('Ссылка в пути кэша: '+relative);}
    sizes.push([name,join(expected,...parts),await bytes(cur)]);
   }
   for(const [name,,size] of sizes){result.before+=size;add(result.byCategory,name,{before:size,removed:0,remaining:0,skipped:0});}
   // API is safe for open sessions; it may clear data outside disk allowlist.
   const apiFailures=await clearProfileResourceCache(ses);
   if(apiFailures.length){failed=true;result.errors.push({id,reason:'API: '+apiFailures.join(', ')});}
   for(const [name,target,before] of sizes){
    const removable=inactive||name==='HTTP Cache'||name==='Network Cache';
    const bucket=result.byCategory[name];
    if(!removable&&before) {result.skippedLive++;bucket.skipped+=before;}
    if(removable&&before){
     try{await rm(target,{recursive:true,force:true,maxRetries:2,retryDelay:100});}
     catch(e){failed=true;result.errors.push({id,reason:name+': '+String(e?.message||e)});}
    }
    let after=before;
    try{after=await bytes(target);}catch(e){failed=true;result.unmeasured++;result.errors.push({id,reason:name+': не удалось измерить остаток'});}
    const freed=Math.max(0,before-after);result.freed+=freed;result.remaining+=after;
    bucket.removed+=freed;bucket.remaining+=after;
    if(removable&&after>0&&before>0)failed=true;
   }
  }catch(e){failed=true;result.unmeasured++;result.errors.push({id,reason:String(e?.message||e)});}
  if(failed)result.failed.push(id);
  progress(++result.completed,ids.length);
 }
 return result;
}
