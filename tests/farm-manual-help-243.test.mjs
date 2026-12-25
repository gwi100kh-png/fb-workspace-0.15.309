import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {farmAllowsPageAction,farmHelpState,publicWorkerStatus,enqueueWorkerCommand,takeWorkerCommands} from '../src/farm-processes.mjs';
import {FarmQueue} from '../src/farm-queue.mjs';

const running={running:true,kind:'outlook'};

test('HOT remains accessible while Outlook is running, including when human help is needed',()=>{
 assert.equal(farmAllowsPageAction('mail-open',running),true);
 assert.equal(farmAllowsPageAction('mail-open',{running:true,kind:'twofa'}),true);
 assert.equal(farmAllowsPageAction('mail-open',{running:true,kind:'geo'}),false);
 assert.equal(farmAllowsPageAction('mail-open',{running:true,kind:'geo',paused:true}),true);
 assert.equal(farmAllowsPageAction('quick-open',{running:true,kind:'outlook',needsHelp:true}),true);
 assert.equal(farmAllowsPageAction('tab-new',{running:true,kind:'outlook',blocked:true}),true);
 assert.equal(farmAllowsPageAction('navigate',running),true);
 assert.equal(farmAllowsPageAction('reload',running),true);
 assert.equal(farmAllowsPageAction('fill-login',running),true);
 for(const action of ['delete','edit','cache-clear-all','profiles-export','farm-workers-start'])assert.equal(farmAllowsPageAction(action,{running:true,kind:'outlook',needsHelp:true}),false);
});

test('human-assistance phase is reported without freezing the Outlook polling job',()=>{
 const queue={running:true,index:1,total:4,profileId:'p2',kind:'outlook',message:'Login',log:[]};
 const help=farmHelpState(queue,{running:true,phase:'manual',message:'Пройди проверку Microsoft вручную'});
 assert.equal(help.needed,true);
 const status=publicWorkerStatus({farmQueue:queue,assistance:help});
 assert.equal(status.status,'waiting');assert.equal(status.needsHelp,true);assert.equal(status.paused,false);
 assert.match(status.message,/Microsoft/);
 assert.equal(farmHelpState(queue,{running:true,phase:'done',message:'Done'}).needed,false);
 assert.equal(farmHelpState({...queue,blocked:true,message:'Не удалось запустить'},null).needed,true);
});

test('FARM can retry failed Outlook login; creation actions need explicit confirmation',async()=>{
 let calls=0;
 const active=new Map();
 const queue=new FarmQueue({
  emit:()=>{},
  start:async task=>{calls++;if(calls===1)throw Error('Temporary failure');active.set(task.profileId,{active:true});},
  job:task=>active.get(task.profileId)||null,
  status:()=>({success:true,message:'Готово'}),
  stop:()=>{},pause:()=>{},resume:()=>{}
 });
 queue.start([{profileId:'p1',name:'A',kind:'outlook'}]);
 clearTimeout(queue.timer);await queue.tick();clearTimeout(queue.timer);
 assert.equal(queue.snapshot().blocked,true);assert.equal(calls,1);
 queue.retry();clearTimeout(queue.timer);await queue.tick();clearTimeout(queue.timer);
 assert.equal(calls,2);assert.equal(queue.snapshot().blocked,false);
 queue.stop();clearTimeout(queue.timer);
 const other=new FarmQueue({emit:()=>{},start:async()=>{throw Error('failed');},stop:()=>{},job:()=>null,status:()=>null,pause:()=>{},resume:()=>{}});
 other.start([{profileId:'p2',name:'B',kind:'bm'}]);clearTimeout(other.timer);await other.tick();clearTimeout(other.timer);
 assert.equal(other.snapshot().blocked,true);assert.throws(()=>other.retry(),/подтверди повтор/);
 other.stop();clearTimeout(other.timer);
});

test('Outlook flow opens HOT before credential validation and maintains manual fallback',()=>{
 const src=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
 const method=src.slice(src.indexOf('async function outlookStart('),src.indexOf('function state():State'));
 assert.ok(method.indexOf("await command('mail-open','outlook',farmToken)")<method.indexOf('parseMailCredentials('));
 assert.ok(method.includes("outlookSet(job,'manual'"));
 assert.ok(method.includes("kind==='email'||kind==='password'"));
 assert.ok(method.includes("kind==='complete'"));
});
