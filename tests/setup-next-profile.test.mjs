import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SetupRunner} from '../src/setup-runner.mjs';
const tick=()=>new Promise(r=>setImmediate(r));
async function until(check){for(let n=0;n<100;n++){if(check())return;await tick();}throw Error('Condition not reached');}
function fixture(){
 const opened=[];
 const r=new SetupRunner({name:id=>id,facebookId:async id=>'fb-'+id,emit(){},open(id){opened.push(id);return id;},contents:()=>({getURL:()=>''}),focus(){},navigate:async()=>{}});
 r.facebookName=async p=>p.name;r.delay=async()=>{await r.checkpoint();};
 r.ads=async()=>({done:'already'});
 return {r,opened};
}
test('manual advance from help skips all remaining admins and continues next secondary',async()=>{
 const {r,opened}=fixture();r.ensurePolicy=async id=>id!=='s1';
 const task=r.start(['p'],['s1','s2'],'roles');
 await until(()=>r.waitContinue);assert.equal(r.status.canNextProfile,true);
 r.nextProfile();r.nextProfile();await task;
 assert.deepEqual(opened,['s1','s2']);assert.equal(r.status.phase,'done');
 assert.deepEqual(r.manualRoles,['s1']);assert.equal(r.status.canNextProfile,false);
 assert.match(r.status.message,/без автоматической проверки: 1/);
});
test('advance waits for in-flight work before opening next profile',async()=>{
 const {r,opened}=fixture();let release;
 r.ensurePolicy=async id=>{if(id==='s1')await new Promise(resolve=>release=resolve);return true;};
 const task=r.start(['p'],['s1','s2'],'roles');await until(()=>release);
 r.nextProfile();await tick();assert.deepEqual(opened,['s1']);
 release();await task;assert.deepEqual(opened,['s1','s2']);
});
test('manual pause is released by next-profile without restarting old profile',async()=>{
 const {r,opened}=fixture();let release;
 r.ensurePolicy=async id=>{if(id==='s1'){r.pause();await r.checkpoint();}return true;};
 const task=r.start(['p'],['s1','s2'],'roles');await until(()=>r.status.paused);
 r.nextProfile();await task;assert.deepEqual(opened,['s1','s2']);assert.equal(r.manualPause,false);
});
test('last profile advance finishes; command outside role stage does nothing',async()=>{
 const {r}=fixture();r.nextProfile();assert.equal(r.status.phase,'idle');
 r.ensurePolicy=async()=>false;
 const task=r.start(['p'],['s'],'roles');await until(()=>r.waitContinue);r.nextProfile();await task;
 assert.equal(r.status.phase,'done');r.nextProfile();assert.deepEqual(r.manualRoles,['s']);
});
