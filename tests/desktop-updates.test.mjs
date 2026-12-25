import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {DesktopUpdates,newerVersion,validateRelease} from '../src/desktop-updates.mjs';
const bytes=Buffer.from('test DMG bytes'),sha256=createHash('sha256').update(bytes).digest('hex');
const release={version:'0.15.291',files:{x64:{size:bytes.length,sha256},arm64:{size:bytes.length,sha256}}};
async function fixture(t,arch='x64'){
 const directory=await mkdtemp(join(tmpdir(),'fbw-updates-'));t.after(()=>rm(directory,{recursive:true,force:true}));
 const calls=[];let body=bytes;const u=new DesktopUpdates({version:'0.15.290',arch,directory,request:async path=>{calls.push(path);return path.endsWith('latest')?Response.json({release}):new Response(body);}});
 return {u,directory,calls,corrupt:()=>{body=Buffer.from('corrupt');}};
}
test('version comparison is numeric and rejects unsupported versions',()=>{assert.equal(newerVersion('0.15.100','0.15.99'),true);assert.equal(newerVersion('0.15.289','0.15.290'),false);assert.equal(newerVersion('0.15.290','0.15.290'),false);assert.equal(newerVersion('../evil','0.15.290'),false);assert.throws(()=>validateRelease({...release,version:'../evil'},'x64'));assert.throws(()=>validateRelease(release,'ia32'));});
for(const arch of ['x64','arm64'])test('downloads and verifies only the '+arch+' DMG',async t=>{const {u,directory,calls}=await fixture(t,arch);await u.check();assert.equal(u.state.status,'available');await u.download();assert.equal(u.state.status,'downloaded');assert.equal(calls[1],'/api/desktop/updates/files/0.15.291/'+arch);assert.deepEqual(await readFile(u.state.file),bytes);assert.deepEqual(await readdir(directory),['FB-Workspace-0.15.291-'+arch+'.dmg']);await u.check();assert.equal(u.state.status,'downloaded');});
test('corrupt downloads are removed and can be retried',async t=>{const {u,directory,corrupt}=await fixture(t);await u.check();corrupt();await u.download();assert.equal(u.state.status,'available');assert.equal(u.state.file,'');assert.deepEqual(await readdir(directory),[]);});
test('network failure does not remove a known update',async t=>{const {u}=await fixture(t);await u.check();u.request=async()=>{throw Error('offline');};await u.check();assert.equal(u.state.status,'available');assert.equal(u.state.version,release.version);});
test('missing release is normal and downgrade is not offered',async t=>{const {u}=await fixture(t);u.request=async()=>Response.json({release:null});await u.check();assert.equal(u.state.status,'idle');u.request=async()=>Response.json({release:{...release,version:'0.15.289'}});await u.check();assert.equal(u.state.status,'current');assert.equal(u.release,null);});
test('same-length corruption fails the digest check',async t=>{const {u,directory}=await fixture(t);await u.check();u.request=async()=>new Response(Buffer.alloc(bytes.length));await u.download();assert.equal(u.state.status,'available');assert.deepEqual(await readdir(directory),[]);});
test('duplicate download clicks make only one request',async t=>{const {u,calls}=await fixture(t);await u.check();await Promise.all([u.download(),u.download()]);assert.equal(calls.filter(x=>x.includes('/files/')).length,1);assert.equal(u.state.status,'downloaded');});
for(const [host,other] of [['arm64','x64'],['x64','arm64']])test('on '+host+' choose both images even for the current version',async t=>{
 const {u,directory}=await fixture(t,host);u.version=release.version;
 const data={x64:Buffer.from('Intel image'),arm64:Buffer.from('Apple Silicon image')};
 const files=Object.fromEntries(Object.entries(data).map(([k,b])=>[k,{size:b.length,sha256:createHash('sha256').update(b).digest('hex')}]));
 u.request=async path=>path.endsWith('latest')?Response.json({release:{version:u.version,files}}):new Response(data[path.split('/').at(-1)]);
 await u.check();
 assert.equal(u.state.status,'current');assert.deepEqual(u.snapshot().availableArchs,['x64','arm64']);
 for(const arch of [other,host]){
  await u.download(arch);assert.equal(u.state.status,'downloaded');assert.equal(u.state.downloadArch,arch);
  assert.deepEqual(await readFile(join(directory,'FB-Workspace-'+u.version+'-'+arch+'.dmg')),data[arch]);
  await u.check();assert.equal(u.state.status,'downloaded');
 }
 assert.equal((await readdir(directory)).length,2);
});
test('refuse unknown architecture and clear downloads for withdrawn releases',async t=>{
 const {u,calls}=await fixture(t);
 await u.check();await assert.rejects(u.download('../arm64'));assert.equal(calls.length,1);
 u.request=async()=>Response.json({release:null});
 await u.check();assert.deepEqual(u.state.availableArchs,[]);assert.equal(u.release,null);
});
test('an image must match the selected architecture hash, including on an Intel host',async t=>{
 const {u,directory}=await fixture(t);
 const arm={size:bytes.length,sha256:'f'.repeat(64)};
 u.request=async path=>path.endsWith('latest')?Response.json({release:{...release,files:{...release.files,arm64:arm}}}):new Response(bytes);
 await u.check();await u.download('arm64');assert.equal(u.state.status,'available');assert.deepEqual(await readdir(directory),[]);
});
for(const arch of ['x64','arm64'])test('release notes follow the verified version through download and recheck on '+arch,async t=>{
 const {u}=await fixture(t,arch);
 let latest={...release,notes:'  Первая строка.\nВторая строка.  '};
 u.request=async path=>path.endsWith('latest')?Response.json({release:latest}):new Response(bytes);
 assert.equal(u.snapshot().notes,'');
 await u.check();
 assert.equal(u.snapshot().notes,'Первая строка.\nВторая строка.');
 await u.download();
 assert.equal(u.snapshot().notes,'Первая строка.\nВторая строка.');
 latest.notes='Уточнение.';
 await u.check();
 assert.equal(u.snapshot().status,'downloaded');
 assert.equal(u.snapshot().notes,'Уточнение.');
 latest=null;
 await u.check();
 assert.equal(u.snapshot().notes,'');
});
test('notes are bounded, optional and cleared on rollback',async t=>{
 const {u}=await fixture(t);
 u.version=release.version;
 for(const [notes,expected] of [[undefined,''],[42,''],['  ',''],['x'.repeat(2100),'x'.repeat(2000)]]){
  u.request=async()=>Response.json({release:{...release,notes}});
  await u.check();
  assert.equal(u.snapshot().status,'current');
  assert.equal(u.snapshot().notes,expected);
 }
 u.request=async()=>Response.json({release:{...release,version:'0.15.289',notes:'Old release'}});
 await u.check();
 assert.equal(u.snapshot().notes,'');
});
test('downloaded images survive an error on the other architecture and expire with their manifest',async t=>{
 const {u}=await fixture(t);await u.check();await u.download('x64');
 const intel=u.snapshot().file;
 const request=u.request;
 u.request=async()=>new Response('error',{status:500});
 await u.download('arm64');
 assert.equal(u.snapshot().file,intel);assert.equal(u.snapshot().downloadArch,'x64');
 assert.equal(u.snapshot().downloads.x64,intel);
 u.request=request;await u.check();await u.download('arm64');
 assert.equal(u.snapshot().downloads.x64,intel);
 assert.match(u.snapshot().downloads.arm64,/arm64\.dmg$/);
 const old=u.snapshot();old.downloads.x64='fake';
 assert.equal(u.snapshot().downloads.x64,intel);
 u.request=async()=>Response.json({release:{...release,version:'0.15.400'}});
 await u.check();assert.deepEqual(u.snapshot().downloads,{});
});
