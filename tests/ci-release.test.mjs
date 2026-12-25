import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {makeManifest, release, storage} from '../scripts/ci-release.mjs';
import {imageName} from '../scripts/mac-installer.mjs';
import {validateRelease} from '../src/desktop-updates.mjs';

async function fixture(t) {
  const temp=await mkdtemp(join(tmpdir(),'fbw-test-')), directory=join(temp,'release');
  t.after(()=>rm(temp,{recursive:true,force:true}));
  await mkdir(directory);
  const metadata={version:'0.15.298',releaseNote:'Проверка обновлений'};
  for(const arch of ['x64','arm64']) await writeFile(join(directory,imageName(metadata.version,arch)),Buffer.from(arch));
  const manifest=await makeManifest(metadata,directory);
  await writeFile(join(directory,'verified.json'),JSON.stringify(manifest));
  const values=new Map(),writes=[];
  const old=version=>values.set('latest.json',Buffer.from(JSON.stringify({...manifest,version})));
  const store={
    async get(key,file){
      if(!values.has(key)) return null;
      await writeFile(file,values.get(key));
      return {ETag:'"original"'};
    },
    async put(key,file,etag){
      writes.push([key,etag]);
      if(values.has(key)&&!etag) return false;
      values.set(key,await readFile(file));
      return {ETag:'"new"'};
    }
  };
  return {temp,directory,metadata,store,values,writes,old,manifest};
}
test('first publication verifies both images before announcing a client-compatible version',async t=>{
  const f=await fixture(t);
  assert.equal(await release({...f,checkOnly:true}),'build');
  assert.equal(f.writes.length,0);
  assert.equal(await release(f),'published');
  assert.deepEqual(f.writes.map(([k])=>k),['releases/0.15.298/FB-Workspace-0.15.298-x64.dmg','releases/0.15.298/FB-Workspace-0.15.298-arm64.dmg','latest.json']);
  const latest=JSON.parse(f.values.get('latest.json'));
  for(const arch of ['x64','arm64']) assert.equal(validateRelease(latest,arch).sha256,f.manifest.files[arch].sha256);
});
test('existing version and downgrade skip macOS and all writes',async t=>{
  const f=await fixture(t);
  for(const v of ['0.15.298','0.15.1000']){
    f.old(v);
    assert.equal(await release({...f,checkOnly:true}),'skip');
    assert.equal(await release(f),'skip');
  }
  assert.equal(f.writes.length,0);
});
test('interruption leaves old manifest, same artifact can retry safely',async t=>{
  const f=await fixture(t);f.old('0.15.297');
  const put=f.store.put;
  f.store.put=(key,...rest)=>{if(key.endsWith('arm64.dmg')) throw Error('network');return put(key,...rest)};
  await assert.rejects(release(f),/network/);
  assert.equal(JSON.parse(f.values.get('latest.json')).version,'0.15.297');
  f.store.put=put;
  assert.equal(await release(f),'published');
  assert.deepEqual(f.writes.at(-1),['latest.json','"original"']);
});
test('different remote files, bad download or concurrent update cannot advance latest',async t=>{
  const f=await fixture(t); f.old('0.15.297');
  const bad='releases/0.15.298/FB-Workspace-0.15.298-arm64.dmg';
  f.values.set(bad,Buffer.from('bad file'));
  await assert.rejects(release(f),/collision/);
  assert.equal(f.values.get(bad).toString(),'bad file');
  assert.equal(f.writes.some(([key])=>key==='latest.json'),false);
  f.values.delete(bad);
  const put=f.store.put;
  f.store.put=(key,...args)=>key==='latest.json'?false:put(key,...args);
  await assert.rejects(release(f),/Another release/);
  assert.equal(JSON.parse(f.values.get('latest.json')).version,'0.15.297');
});
test('incomplete or modified installer and invalid current manifest stop publication',async t=>{
  const f=await fixture(t);
  const image=join(f.directory,imageName(f.metadata.version,'arm64'));
  await writeFile(image,'different');
  await assert.rejects(release(f),/differs/);
  await rm(image);
  await assert.rejects(release(f),/ENOENT/);
  f.values.set('latest.json',Buffer.from('{}'));
  await assert.rejects(release({...f,checkOnly:true}));
  assert.equal(f.writes.length,0);
});
test('R2 CLI asserts conditional headers, tolerates only known errors and rejects foreign hosts',()=>{
  const commands=[];let status=0,stderr='';
  const r=storage('a'.repeat(32),(cmd,args)=>{commands.push(args);return {status,stderr,stdout:'{}'}});
  r.put('a.dmg','a',null);r.put('latest.json','b','"old"');
  assert.deepEqual(commands[0].slice(-2),['--if-none-match','*']);
  assert.deepEqual(commands[1].slice(-2),['--if-match','"old"']);
  status=1;stderr='An error occurred (NoSuchKey)';
  assert.equal(r.get('latest.json','file'),null);
  stderr='An error occurred (AccessDenied)';
  assert.throws(()=>r.get('latest.json','file'),/AccessDenied/);
  stderr='An error occurred (PreconditionFailed)';
  assert.equal(r.put('latest.json','file',null),false);
  assert.throws(()=>storage('not-an-account'));
});
