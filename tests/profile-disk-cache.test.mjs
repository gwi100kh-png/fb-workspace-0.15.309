import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,lstat,rm,symlink} from 'node:fs/promises';
import {join} from 'node:path';
import {clearVerifiedProfileCaches} from '../src/profile-disk-cache.mjs';
async function fixture(t){const root=await mkdtemp(join(process.cwd(),'.cache-test-'));t.after(()=>rm(root,{recursive:true,force:true}));return root;}
const session=storagePath=>({storagePath,clearCache:async()=>{},clearCodeCaches:async()=>{}});
test('disabled cache API succeeds without deleting old files: disk cleanup removes them, preserves auth and site storage',async t=>{
 const root=await fixture(t);const p=join(root,'profile-old');
 for(const name of ['Cache/Cache_Data','Code Cache','Local Storage','IndexedDB'])await mkdir(join(p,name),{recursive:true});
 await writeFile(join(p,'Cache/Cache_Data/entry'),Buffer.alloc(1024));
 for(const name of ['Cookies','Code Cache/script','Local Storage/data','IndexedDB/db'])await writeFile(join(p,name),'preserve');
 const r=await clearVerifiedProfileCaches(['old'],()=>session(p),root,()=>{});
 assert.equal(r.freed,1024);assert.equal(r.remaining,8);assert.deepEqual(r.failed,[]);
 await assert.rejects(lstat(join(p,'Cache')),{code:'ENOENT'});
 for(const name of ['Cookies','Code Cache/script','Local Storage/data','IndexedDB/db'])assert.equal(await readFile(join(p,name),'utf8'),'preserve');
});
test('all closed profiles processed; missing cache is successful; wrong session path cannot delete anything',async t=>{
 const root=await fixture(t);const p=join(root,'profile-two');await mkdir(join(p,'Cache'),{recursive:true});await writeFile(join(p,'Cache/file'),'123');
 const progress=[];const r=await clearVerifiedProfileCaches(['bad','one','two'],id=>session(id==='bad'?p:join(root,'profile-'+id)),root,(n,total)=>progress.push([n,total]));
 assert.deepEqual(r.failed,['bad']);assert.equal(r.unmeasured,1);assert.equal(r.freed,3);assert.equal(r.completed,3);assert.deepEqual(progress,[[0,3],[1,3],[2,3],[3,3]]);
});
test('symlinked cache is refused and external files preserved',async t=>{
 const root=await fixture(t);const outside=join(root,'outside');await mkdir(outside);await writeFile(join(outside,'Cookies'),'keep');const p=join(root,'profile-link');await mkdir(p);await symlink(outside,join(p,'Cache'));
 const r=await clearVerifiedProfileCaches(['link'],()=>session(p),root,()=>{});assert.deepEqual(r.failed,['link']);assert.equal(r.freed,0);assert.equal(await readFile(join(outside,'Cookies'),'utf8'),'keep');
});
test('API errors remain visible even if legacy HTTP files were removed',async t=>{
 const root=await fixture(t),p=join(root,'profile-error');await mkdir(join(p,'Cache'),{recursive:true});await writeFile(join(p,'Cache/file'),'12345');
 const r=await clearVerifiedProfileCaches(['error'],()=>({...session(p),clearCodeCaches:async()=>{throw Error('busy');}}),root,()=>{});assert.deepEqual(r.failed,['error']);assert.equal(r.freed,5);
});

test('closed profile: GPU, compiled scripts and network cache are removed; site data remains',async t=>{
 const root=await fixture(t),p=join(root,'profile-closed');
 for(const name of ['Code Cache/js','GPUCache','Network/Cache','Service Worker/CacheStorage','Local Storage','IndexedDB'])await mkdir(join(p,name),{recursive:true});
 for(const [path,size] of [['Code Cache/js/x',40],['GPUCache/g',50],['Network/Cache/n',30],['Service Worker/CacheStorage/keep',70],['Local Storage/keep',80],['IndexedDB/keep',90]])await writeFile(join(p,path),Buffer.alloc(size));
 const r=await clearVerifiedProfileCaches(['closed'],()=>session(p),root,()=>{},()=>true);
 assert.deepEqual(r.failed,[]);assert.equal(r.freed,120);assert.equal(r.remaining,0);
 for(const name of ['Code Cache','GPUCache','Network/Cache'])await assert.rejects(lstat(join(p,name)),{code:'ENOENT'});
 for(const name of ['Service Worker/CacheStorage/keep','Local Storage/keep','IndexedDB/keep'])assert.ok((await lstat(join(p,name))).isFile());
});
test('active profile: GPU and compiled script cache are retained but counted',async t=>{
 const root=await fixture(t),p=join(root,'profile-live');
 for(const name of ['Code Cache','GPUCache','Cache'])await mkdir(join(p,name),{recursive:true});
 await writeFile(join(p,'Code Cache/a'),Buffer.alloc(100));await writeFile(join(p,'GPUCache/b'),Buffer.alloc(200));await writeFile(join(p,'Cache/c'),Buffer.alloc(50));
 const r=await clearVerifiedProfileCaches(['live'],()=>session(p),root,()=>{},()=>false);
 assert.equal(r.freed,50);assert.equal(r.remaining,300);assert.equal(r.skippedLive,2);
 assert.ok((await lstat(join(p,'Code Cache/a'))).isFile());assert.ok((await lstat(join(p,'GPUCache/b'))).isFile());
});
test('nested symlink in allowed cache is rejected without touching external files',async t=>{
 const root=await fixture(t),outside=join(root,'external'),p=join(root,'profile-nested');await mkdir(outside);await mkdir(join(p,'GPUCache'),{recursive:true});
 await writeFile(join(outside,'important'),'keep');await symlink(outside,join(p,'GPUCache','link'));
 const r=await clearVerifiedProfileCaches(['nested'],()=>session(p),root,()=>{},()=>true);
 assert.deepEqual(r.failed,['nested']);assert.equal(await readFile(join(outside,'important'),'utf8'),'keep');
});
