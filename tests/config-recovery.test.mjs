import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {syncBuiltinESMExports} from 'node:module';
import {loadProfiles, replaceConfig, parseConfig} from '../src/config-recovery.mjs';
import {validConfig} from '../src/policy.mjs';

const id='11111111-1111-1111-1111-111111111111';
const valid={version:1,profiles:[{id,name:'FB 01'}],active:id};
const bytes=value=>Buffer.from(JSON.stringify(value));
function fixture(t){
 const dir=fs.mkdtempSync(join(tmpdir(),'config-recovery-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 return {dir,path:join(dir,'profiles.json'),source:join(dir,'backup.json')};
}
function options(path,extra={}){
 return {path,validate:validConfig,create:()=>valid,chooseAction:async()=> 'cancel',chooseFile:async()=>null,confirm:async()=>false,reportError:async()=>{},...extra};
}

test('valid default names and intentionally empty configs never trigger recovery or writes',async t=>{
 const f=fixture(t);
 fs.writeFileSync(f.path+'.invalid-old',bytes({...valid,profiles:[{id,name:'Old'}]}));
 for(const config of [valid,{version:1,profiles:[],active:null}]){
  const raw=Buffer.from(JSON.stringify(config,null,4)+'\n');fs.writeFileSync(f.path,raw);
  const result=await loadProfiles(options(f.path,{chooseAction:()=>assert.fail('Must not prompt')}));
  assert.deepEqual(result.config,config);assert.deepEqual(fs.readFileSync(f.path),raw);
 }
 assert.equal(fs.readdirSync(f.dir).length,2);
});
test('malformed JSON cancellation preserves bytes and never creates defaults',async t=>{
 const f=fixture(t),raw=Buffer.from('{"password":"DO_NOT_ECHO",');fs.writeFileSync(f.path,raw);
 const result=await loadProfiles(options(f.path,{create:()=>assert.fail('Must not create')}));
 assert.equal(result,null);assert.deepEqual(fs.readFileSync(f.path),raw);assert.equal(fs.readdirSync(f.dir).length,1);
});
test('schema failure never silently discards profiles',async t=>{
 const f=fixture(t),raw=bytes({...valid,profiles:[...valid.profiles,null]});fs.writeFileSync(f.path,raw);
 assert.equal(await loadProfiles(options(f.path)),null);assert.deepEqual(fs.readFileSync(f.path),raw);
});
test('missing file cancellation does not create an empty replacement despite old copies',async t=>{
 const f=fixture(t);fs.writeFileSync(f.path+'.invalid-old',bytes(valid));
 assert.equal(await loadProfiles(options(f.path)),null);assert.equal(fs.existsSync(f.path),false);
});
test('new config requires explicit creation and passes validation',async t=>{
 const f=fixture(t);
 const result=await loadProfiles(options(f.path,{chooseAction:async reason=>{assert.equal(reason,'missing');return 'create';}}));
 assert.deepEqual(result.config,valid);assert.equal(result.backup,null);
 assert.equal(validConfig(JSON.parse(fs.readFileSync(f.path,'utf8'))),true);
});
test('invalid existing file cannot be replaced by the create action',async t=>{
 const f=fixture(t);fs.writeFileSync(f.path,'broken');
 assert.equal(await loadProfiles(options(f.path,{chooseAction:async()=> 'create'})),null);
 assert.equal(fs.readFileSync(f.path,'utf8'),'broken');
});
test('bad selected copy and throwing validator disclose no secrets and preserve original',async t=>{
 const f=fixture(t);fs.writeFileSync(f.path,'original');fs.writeFileSync(f.source,'{"password":"PRIVATE_MARKER",');
 let calls=0;const messages=[];
 assert.equal(await loadProfiles(options(f.path,{chooseAction:async()=>calls++?'cancel':'choose',chooseFile:async()=>f.source,confirm:()=>assert.fail('Must not confirm'),reportError:async m=>messages.push(m)})),null);
 assert.equal(messages.length,1);assert.ok(!messages[0].includes('PRIVATE_MARKER'));assert.equal(fs.readFileSync(f.path,'utf8'),'original');
 assert.throws(()=>parseConfig(bytes(valid),()=>{throw Error('PRIVATE_MARKER');}),e=>!e.message.includes('PRIVATE_MARKER'));
});
test('cancelling file choice or final confirmation leaves no backup or writes',async t=>{
 const f=fixture(t);fs.writeFileSync(f.path,'original');fs.writeFileSync(f.source,bytes(valid));
 for(const selected of [null,f.source]){
  assert.equal(await loadProfiles(options(f.path,{chooseAction:async()=> 'choose',chooseFile:async()=>selected})),null);
  assert.equal(fs.readdirSync(f.dir).length,2);assert.equal(fs.readFileSync(f.path,'utf8'),'original');
 }
});
test('confirmed restore retains exact original, private backup permissions and unchanged source',async t=>{
 const f=fixture(t),original=Buffer.from('broken\r\n'),candidate=Buffer.from(JSON.stringify(valid,null,2)+'\n');
 fs.writeFileSync(f.path,original);fs.writeFileSync(f.source,candidate);
 const result=await loadProfiles(options(f.path,{chooseAction:async()=> 'choose',chooseFile:async()=>f.source,confirm:async info=>{assert.equal(info.count,1);assert.equal(info.replacing,true);return true;}}));
 assert.deepEqual(fs.readFileSync(result.backup),original);assert.deepEqual(fs.readFileSync(f.path),candidate);
 assert.deepEqual(fs.readFileSync(f.source),candidate);assert.equal(fs.statSync(result.backup).mode&0o777,0o600);
 assert.ok(!fs.readdirSync(f.dir).some(n=>n.endsWith('.tmp')));
});
test('destination changed during confirmation is not overwritten',async t=>{
 const f=fixture(t);fs.writeFileSync(f.path,'original');fs.writeFileSync(f.source,bytes(valid));
 await assert.rejects(loadProfiles(options(f.path,{chooseAction:async()=> 'choose',chooseFile:async()=>f.source,confirm:async()=>{fs.writeFileSync(f.path,'external change');return true;}})),/изменился/);
 assert.equal(fs.readFileSync(f.path,'utf8'),'external change');assert.equal(fs.readdirSync(f.dir).length,2);
});
test('invalid candidate is rejected before any backup is written',t=>{
 const f=fixture(t);fs.writeFileSync(f.path,'original');
 assert.throws(()=>replaceConfig(f.path,Buffer.from('original'),bytes({...valid,profiles:[null]}),validConfig));
 assert.equal(fs.readdirSync(f.dir).length,1);assert.equal(fs.readFileSync(f.path,'utf8'),'original');
});
test('backup write failure prevents replacement',t=>{
 const f=fixture(t);fs.writeFileSync(f.path,'original');
 const open=fs.openSync;
 try{
  fs.openSync=(path,...args)=>{if(String(path).includes('.before-restore-'))throw Error('simulated disk failure');return open(path,...args);};syncBuiltinESMExports();
  assert.throws(()=>replaceConfig(f.path,Buffer.from('original'),bytes(valid),validConfig),/simulated/);
 }finally{fs.openSync=open;syncBuiltinESMExports();}
 assert.equal(fs.readFileSync(f.path,'utf8'),'original');assert.equal(fs.readdirSync(f.dir).length,1);
});
test('rename failure leaves original and backup intact and removes staging file',t=>{
 const f=fixture(t);fs.writeFileSync(f.path,'original');
 const rename=fs.renameSync;
 try{
  fs.renameSync=()=>{throw Error('simulated rename failure');};syncBuiltinESMExports();
  assert.throws(()=>replaceConfig(f.path,Buffer.from('original'),bytes(valid),validConfig),/simulated/);
 }finally{fs.renameSync=rename;syncBuiltinESMExports();}
 assert.equal(fs.readFileSync(f.path,'utf8'),'original');
 const backup=fs.readdirSync(f.dir).find(n=>n.includes('.before-restore-'));assert.ok(backup);
 assert.equal(fs.readFileSync(join(f.dir,backup),'utf8'),'original');assert.ok(!fs.readdirSync(f.dir).some(n=>n.endsWith('.tmp')));
});
