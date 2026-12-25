import test from 'node:test';
import assert from 'node:assert/strict';
import {FarmQueue,FARM_ORDER,FARM_RETRY_CONFIRM} from '../src/farm-queue.mjs';
import {FARM_CONTROL_ACTIONS,enqueueWorkerCommand,takeWorkerCommands} from '../src/farm-processes.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
function fake(t,{inoteFail=false,rentryFail=false,waitStart=false}={}){
 const jobs=new Map(),statuses=new Map(),events=[];let release;let noteAttempt=0;
 let q;
 const deps={emit(){},job:task=>jobs.get(task.kind),status:task=>statuses.get(task.kind),
  start:async(task,token)=>{if(waitStart)await new Promise(r=>release=r);if(!q.owns(token))return;events.push(task.kind);jobs.set(task.kind,{});statuses.set(task.kind,{success:false,message:'Running'});},
  stop:task=>{jobs.delete(task.kind);statuses.set(task.kind,{success:false,message:'Stopped'});events.push('stop:'+task.kind);},
  pause:task=>{if(jobs.has(task.kind))jobs.get(task.kind).paused=true;},
  resume:task=>{if(jobs.has(task.kind))jobs.get(task.kind).paused=false;},
  createNote:async()=>{noteAttempt++;if(inoteFail&&noteAttempt===1)throw Error('Нет ответа от inote');return 'https://inote.net/AbC123';},
  createRentry:async()=>{noteAttempt++;if(rentryFail&&noteAttempt===1)throw Error('Нет ответа от Rentry');return 'https://rentry.co/AbC123';}
 };
 q=new FarmQueue(deps);t.after(()=>{q.stop();clearTimeout(q.timer);});
 const tick=async()=>{clearTimeout(q.timer);await q.tick();clearTimeout(q.timer);};
 const done=(kind,success)=>{jobs.delete(kind);statuses.set(kind,{success,message:success?'Done':'Unconfirmed'});};
 return {q,tick,done,events,jobs,statuses,release:()=>release()};
}
const p=kind=>[{kind,name:'P',profileId:'p',geo:{profileId:'p',country:'US',cityGroups:1,countryGroups:1}}];
// Read-only FB link collects per-profile errors without blocking; covered separately.
for(const kind of FARM_ORDER.filter(k=>k!=='fblink'))test('repeat current failed FARM action without advancing: '+kind,async t=>{
 const h=fake(t,{inoteFail:kind==='inote',rentryFail:kind==='rentry'});
 h.q.start([...p(kind),...p('next')]);await h.tick();
 if(!['inote','rentry'].includes(kind)){h.done(kind,false);await h.tick();}
 assert.equal(h.q.snapshot().blocked,true);assert.equal(h.q.snapshot().index,0);
 assert.throws(()=>h.q.resume());
 if(FARM_RETRY_CONFIRM.has(kind))assert.throws(()=>h.q.retry(),/подтверди повтор/);
 h.q.retry(FARM_RETRY_CONFIRM.has(kind));
 assert.equal(h.q.snapshot().blocked,false);assert.equal(h.q.snapshot().index,0);
 await h.tick();
 assert.equal(h.q.snapshot().index,['inote','rentry'].includes(kind)?1:0);
 if(!['inote','rentry'].includes(kind)){assert.equal(h.events.filter(x=>x===kind).length,2);h.done(kind,true);await h.tick();}
 assert.equal(h.q.snapshot().index,1);
 if(['inote','rentry'].includes(kind))await h.tick();
 assert.equal(h.events.filter(x=>x==='next').length,1);
});
test('retry a paused active runner cancels it and restarts same task',async t=>{
 const h=fake(t);h.q.start([...p('geo'),...p('bm')]);await h.tick();h.q.pause();h.q.retry();
 assert.equal(h.q.snapshot().paused,false);assert.equal(h.q.snapshot().blocked,false);assert.equal(h.q.snapshot().index,0);
 await h.tick();assert.deepEqual(h.events.slice(0,3),['geo','stop:geo','geo']);assert.equal(h.jobs.size,1);
});
test('retry during asynchronous preparation defers start and invalidates old attempt',async t=>{
 const h=fake(t,{waitStart:true});h.q.start(p('geo'));
 clearTimeout(h.q.timer);const pending=h.q.tick();h.q.retry();
 assert.equal(h.q.retryPending,true);assert.equal(h.q.snapshot().index,0);
 h.release();await pending;clearTimeout(h.q.timer);
 assert.equal(h.q.retryPending,false);assert.equal(h.events.filter(x=>x==='geo').length,0);
 // Switch fake start to immediate so that the retry can complete.
 h.q.deps.start=async(task,token)=>{if(!h.q.owns(token))return;h.events.push(task.kind);h.jobs.set(task.kind,{});};
 await h.tick();assert.equal(h.events.filter(x=>x==='geo').length,1);
});
test('retry while an action runs requires explicit confirmation for irreversible kinds',async t=>{
 const h=fake(t);h.q.start(p('bm'));await h.tick();assert.throws(()=>h.q.retry());
 h.q.retry(true);await h.tick();assert.equal(h.events.filter(x=>x==='bm').length,2);
});
test('worker command schema transports confirmed retry without confusing regular retry',()=>{
 const dir=mkdtempSync(join(tmpdir(),'fbw-retry-test-'));try{
  assert(FARM_CONTROL_ACTIONS.has('retry-confirmed'));
  enqueueWorkerCommand(dir,1,'retry-confirmed');enqueueWorkerCommand(dir,2,'retry');
  assert.deepEqual(takeWorkerCommands(dir),['retry-confirmed','retry']);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('Inote failure can be retried and resulting link is retained',async t=>{
 const h=fake(t,{inoteFail:true});h.q.start(p('inote'));await h.tick();assert.equal(h.q.snapshot().results[0].noteStatus,'error');
 h.q.retry(true);await h.tick();assert.equal(h.q.snapshot().results[0].noteStatus,'created');
 assert.equal(h.q.snapshot().results[0].noteUrl,'https://inote.net/AbC123');assert.equal(h.q.snapshot().index,1);
});
test('FP retry preserves an explicitly chosen name instead of drawing another one',async()=>{
 const {FPRunner}=await import('../src/fp-runner.mjs');
 const {FP_NAMES}=await import('../src/fp-names.mjs');
 const runner=new FPRunner({emit(){},open:()=> 'tab',randomIndex:()=>1,isCurrent:()=>true});
 runner.start('p',FP_NAMES[0]);assert.equal(runner.status('p').name,FP_NAMES[0]);runner.stop('p','Interrupted');
 runner.start('p',FP_NAMES[0]);assert.equal(runner.status('p').name,FP_NAMES[0]);runner.stop('p','Stopped');
});
