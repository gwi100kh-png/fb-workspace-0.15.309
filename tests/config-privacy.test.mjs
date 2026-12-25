import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,statSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {configPrivacy} from '../src/config-privacy.mjs';
import {loadProfiles,parseConfig,setProfileProtection} from '../src/config-recovery.mjs';
import {validConfig} from '../src/policy.mjs';
import {ConfigWriter} from '../src/config-writer.mjs';

const id='11111111-1111-1111-1111-111111111111';
const second='22222222-2222-2222-2222-222222222222';
const legacy={version:1,active:id,profiles:[{id,name:'Пример',geo:'PL',login:'test-only-a',password:'test-only-b',accountData:'test-only-c'},{id:second,name:'Пустой',login:''}]};
function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'privacy-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'profiles.json');
 const bytes=Buffer.from(JSON.stringify(legacy,null,2));
 writeFileSync(path,bytes);
 // Only opaque references. No keychain and no real profile data involved.
 const vault=new Map();
 const storage={
  isEncryptionAvailable:()=>true,
  encryptString(value){const key=String(vault.size+1);vault.set(key,value);return Buffer.from(key);},
  decryptString(token){const result=vault.get(token.toString());if(!result)throw Error('missing');return result;}
 };
 const privacy=configPrivacy(storage);
 const options={path,privacy,validate:validConfig,chooseAction:()=>assert.fail('unexpected reset prompt')};
 return {dir,path,bytes,options,storage,vault,privacy};
}
test('legacy file stays unchanged until confirmation, verified protected backup and explicit rollback',async t=>{
 const {path,options,bytes,privacy,vault}=setup(t);
 assert.deepEqual((await loadProfiles(options)).config,legacy);
 assert.deepEqual(readFileSync(path),bytes);
 assert.equal(vault.size,0);
 const updated=setProfileProtection(path,validConfig,privacy,true);
 for(const file of [path,updated.backup]){
  const raw=readFileSync(file);
  assert.equal(statSync(file).mode&0o777,0o600);
  assert.ok(!raw.includes('test-only-'));
  assert.ok(!validConfig(JSON.parse(raw)));
  assert.deepEqual(parseConfig(raw,validConfig,privacy),{...legacy,protectedProfiles:true});
 }
 assert.deepEqual((await loadProfiles(options)).config,updated.config);
 const restored=setProfileProtection(path,validConfig,privacy,false);
 assert.deepEqual(JSON.parse(readFileSync(path)),legacy);
 assert.deepEqual(parseConfig(readFileSync(restored.backup),validConfig,privacy),updated.config);
});
test('failed verification never replaces the source and never writes an unprotected fallback',t=>{
 const {path,dir,bytes,privacy,storage}=setup(t);
 for(const bad of [()=>{throw Error('denied');},()=> 'mismatch']){
  storage.decryptString=bad;
  assert.throws(()=>setProfileProtection(path,validConfig,privacy,true),{code:'PROFILE_STORAGE'});
  assert.deepEqual(readFileSync(path),bytes);
  assert.deepEqual(readdirSync(dir),['profiles.json']);
 }
});
test('unavailable storage and unknown row identities block recovery and keep the last saved file',async t=>{
 const {path,privacy,options,storage}=setup(t);
 const {config}=setProfileProtection(path,validConfig,privacy,true);
 const encrypted=readFileSync(path);
 const changed=JSON.parse(encrypted);
 changed.settings.profiles.shift();
 assert.throws(()=>privacy.decode(changed),{code:'PROFILE_STORAGE'});
 storage.isEncryptionAvailable=()=>false;
 await assert.rejects(loadProfiles(options),{code:'PROFILE_STORAGE'});
 const writer=new ConfigWriter(path,()=>privacy.encode(config));
 assert.throws(()=>writer.flush(),/связке ключей/);
 assert.deepEqual(readFileSync(path),encrypted);
});
test('tab changes reuse the sealed values, edits invalidate them and ordering follows ids',t=>{
 const {privacy,vault}=setup(t);
 const c=structuredClone(legacy);
 c.protectedProfiles=true;
 const first=privacy.encode(c);
 c.profiles[0].name='Новое имя';
 assert.equal(privacy.encode(c).protectedRows,first.protectedRows);
 assert.equal(vault.size,1);
 c.profiles[0].accountData='test-only-changed';
 const next=privacy.encode(c);
 assert.notEqual(next.protectedRows,first.protectedRows);
 next.settings.profiles.reverse();
 assert.deepEqual(privacy.decode(next),{...c,profiles:[...c.profiles].reverse()});
 assert.equal(c.profiles[0].login,'test-only-a');
});
test('repair retains protection and other fields on a damaged geographic code',async t=>{
 const {path,privacy,options}=setup(t);
 const broken=privacy.encode(legacy);
 broken.settings.profiles[0].geo='A';
 writeFileSync(path,JSON.stringify(broken));
 const result=await loadProfiles({...options,chooseAction:()=> 'repair'});
 assert.equal(result.config.profiles[0].geo,'');
 assert.equal(result.config.profiles[0].accountData,'test-only-c');
 assert.equal(JSON.parse(readFileSync(path)).version,2);
 assert.ok(!readFileSync(path).includes('test-only-'));
});
