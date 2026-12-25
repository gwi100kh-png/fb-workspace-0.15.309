import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FPRunner,FP_CREATE_TRANSITION_TIMEOUT_MS,FP_CREATE_SETTLE_MS} from '../src/fp-runner.mjs';
import {FarmQueue} from '../src/farm-queue.mjs';
import {farmReportRows,createFarmRun,mergeFarmActionResults,farmReportTsv} from '../src/farm-run-summary.mjs';
import {fpStep} from '../src/fp-dom.mjs';

function runner(deps={}){
 return new FPRunner({randomIndex:()=>0,emit(){},open:()=> 'tab',isCurrent:()=>true,
  contents:()=>({isLoading:()=>false,executeJavaScript:async()=>({message:'Create Page нажата, ждём перехода'})}),...deps});
}
function started(r,id='p'){
 r.start(id);
 const job=r.jobs.get(id);
 clearTimeout(job.timer);
 job.phase='submit';
 return job;
}

test('272: initial five-second timeout checks the live screen before skipping; no duplicate submission',async()=>{
 assert.equal(FP_CREATE_TRANSITION_TIMEOUT_MS,5000);
 const phases=[];
 const r=runner({contents:()=>({isLoading:()=>false,executeJavaScript:async(script)=>{
  const phase=script.match(/"phase":"([a-z0-9-]+)"/)?.[1];phases.push(phase);
  return phase==='submit'?{phase:'creating',message:'Create Page нажата'}:{message:'Ожидаем перехода'};
 }})});
 const job=started(r);
 await r.tick(job);clearTimeout(job.timer);
 assert.equal(job.phase,'creating');
 assert.ok(job.createTimer);
 await r.tick(job);clearTimeout(job.timer);
 assert.deepEqual(phases,['submit','creating']);
 job.createSubmittedAt=Date.now()-FP_CREATE_TRANSITION_TIMEOUT_MS-FP_CREATE_SETTLE_MS-100;
 await r.createDeadline(job);
 assert.equal(r.jobs.has('p'),false);
 assert.equal(r.status('p').success,false);
 assert.equal(r.status('p').created,false);
 assert.equal(r.status('p').skipFarmAction,true);
 assert.match(r.status('p').message,/FP не создано.*следующий экран не появился/);
 assert.deepEqual(phases,['submit','creating','creating'],'final inspection never clicks Create Page twice');
});

test('272: a transition near five seconds gets a fresh DOM recheck and settling grace',async()=>{
 const phases=[];
 const r=runner({contents:()=>({isLoading:()=>false,executeJavaScript:async script=>{
  phases.push(script.match(/"phase":"([a-z0-9-]+)"/)?.[1]);
  return {message:'Still on form',formStillOpen:true};
 }})}),job=started(r);
 job.phase='transition-check';
 r.beginCreateDeadline(job);
 clearTimeout(job.createTimer);
 await r.createDeadline(job);
 assert.equal(r.jobs.has('p'),true);
 assert.ok(job.createTimer);
 clearTimeout(job.createTimer);
 job.createSubmittedAt=Date.now()-FP_CREATE_TRANSITION_TIMEOUT_MS-FP_CREATE_SETTLE_MS-100;
 await r.createDeadline(job);
 assert.equal(r.jobs.has('p'),false);
 assert.equal(r.status('p').skipFarmAction,true);
 assert.deepEqual(phases,['transition-check','transition-check']);
});

test('262: confirmed transition cancels the 5-second deadline and keeps onboarding',async()=>{
 const events=[];
 const r=runner({created:(id,name)=>events.push([id,name]),contents:()=>({isLoading:()=>false,executeJavaScript:async(script)=>{
  const phase=script.match(/"phase":"([a-z0-9-]+)"/)?.[1];
  if(phase==='submit')return {phase:'creating'};
  if(phase==='creating')return {phase:'transition-check'};
  if(phase==='transition-check')return {phase:'onboard1',transitioned:true};
  if(phase==='onboard1')return {phase:'onboard2',message:'Next clicked'};
  if(phase==='onboard2')return {phase:'done-pending',doneClicked:true,doneScreen:'final',message:'Done clicked'};
  if(phase==='done-pending')return {done:true,created:true,message:'Page updated'};
 }})});
 const job=started(r);
 for(let i=0;i<3;i++){await r.tick(job);clearTimeout(job.timer);}
 assert.equal(job.phase,'onboard1');assert.equal(job.created,false);
 assert.equal(job.createTimer,null);
 assert.equal(r.running(),true);
 r.createDeadline(job);
 assert.equal(r.running(),true);
 for(let i=0;i<3;i++){await r.tick(job);clearTimeout(job.timer);}
 assert.equal(r.status('p').success,true);
 assert.equal(r.status('p').skipFarmAction,false);
 assert.equal(events.length,1);
});

test('262: UI error after Create Page is marked auto-skippable, earlier error is not',()=>{
 const alert={tagName:'DIV',textContent:'Unable to create Page',getAttribute:k=>k==='role'?'alert':null,
  getClientRects:()=>[1],closest:()=>null,querySelectorAll:()=>[]};
 const body={textContent:alert.textContent};
 const doc={body,querySelectorAll:selectors=>selectors.split(',').some(s=>s.trim()==='[role="alert"]')?[alert]:[],getElementById:()=>null};
 const before={document:globalThis.document,location:globalThis.location,getComputedStyle:globalThis.getComputedStyle};
 globalThis.document=doc;globalThis.location={protocol:'https:',hostname:'www.facebook.com',pathname:'/pages/creation/'};
 globalThis.getComputedStyle=()=>({display:'block',visibility:'visible'});
 try{
  const afterClick=fpStep({phase:'creating',name:'Test'},()=>{});
  assert.equal(afterClick.stop,true);assert.equal(afterClick.skipFarmAction,true);
  const beforeClick=fpStep({phase:'form',name:'Test'},()=>{});
  assert.equal(beforeClick.stop,true);assert.equal(beforeClick.skipFarmAction,undefined);
 }finally{Object.assign(globalThis,before);}
});

test('262: FP not created advances FARM to BM for same profile and marks summary',async(t)=>{
 const jobs=new Map(),statuses=new Map(),starts=[];
 const q=new FarmQueue({emit(){},job:task=>jobs.get(task.kind),status:task=>statuses.get(task.kind),
  start:async(task)=>{starts.push(task.kind);jobs.set(task.kind,{kind:task.kind});},stop:()=>{},pause(){},resume(){}});
 t.after(()=>clearTimeout(q.timer));
 q.start([{kind:'fp',profileId:'p',name:'SET 734'},{kind:'bm',profileId:'p',name:'SET 734'}]);
 clearTimeout(q.timer);await q.tick();clearTimeout(q.timer);
 jobs.delete('fp');
 statuses.set('fp',{success:false,created:false,skipFarmAction:true,message:'FP не создано: после Create Page следующий экран не появился за 5 секунд.'});
 await q.tick();clearTimeout(q.timer);
 assert.deepEqual(starts,['fp','bm']);
 assert.equal(q.state.index,1);assert.equal(q.state.paused,false);assert.equal(q.state.blocked,false);
 assert.deepEqual(q.state.actionResults.map(r=>[r.kind,r.status]),[['fp','error'],['bm','running']]);
 let run=createFarmRun('aaaaaaaa-1111-2222-3333-444444444444',['p'],['fp','bm']);
 run=mergeFarmActionResults(run,q.snapshot().actionResults);
 const rows=farmReportRows(run,[{id:'p',name:'SET 734'}]);
 assert.equal(rows[0].cells.fp.value,'Не создано');
 assert.match(farmReportTsv(run,rows),/SET 734\tНе создано \(FP не создано:/);
 assert.equal(rows[0].cells.bm.value,'Выполняется');
});

test('262: unrelated FP errors still block FARM and require manual review',async(t)=>{
 const jobs=new Map(),status={success:false,created:false,skipFarmAction:false,message:'Другая ошибка'};
 const q=new FarmQueue({emit(){},job:t=>jobs.get(t.kind),status:()=>status,
  start:async t=>jobs.set(t.kind,{}),stop(){},pause(){},resume(){}});
 t.after(()=>clearTimeout(q.timer));
 q.start([{kind:'fp',profileId:'p',name:'SET 1'},{kind:'bm',profileId:'p',name:'SET 1'}]);
 clearTimeout(q.timer);await q.tick();clearTimeout(q.timer);
 jobs.delete('fp');await q.tick();clearTimeout(q.timer);
 assert.equal(q.snapshot().blocked,true);assert.equal(q.snapshot().index,0);
});
