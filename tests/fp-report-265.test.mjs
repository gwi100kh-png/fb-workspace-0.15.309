import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FPRunner,FP_CREATE_TRANSITION_TIMEOUT_MS,FP_CREATE_SETTLE_MS} from '../src/fp-runner.mjs';
import {fpStep} from '../src/fp-dom.mjs';
import {FarmQueue} from '../src/farm-queue.mjs';
import {createFarmRun,mergeFarmActionResults,farmReportRows,farmReportTsv} from '../src/farm-run-summary.mjs';

function runner(contents,created=()=>{}){
 return new FPRunner({randomIndex:()=>0,emit(){},open:()=> 'tab',isCurrent:()=>true,contents:()=>contents,created});
}
function start(r){r.start('p');const job=r.jobs.get('p');clearTimeout(job.timer);return job;}

// A rendered, enabled Next control is evidence of a post-Create Page screen.
function mockDocument(nodes){
 const prior={document:globalThis.document,location:globalThis.location,getComputedStyle:globalThis.getComputedStyle};
 const fake={querySelectorAll:sel=>sel.split(',').flatMap(part=>nodes.filter(n=>part.trim()==='*'||(part.trim()==='button'&&n.tagName==='BUTTON')||(part.trim()==='[role="button"]'&&n.role==='button')||(['main','h1'].includes(part.trim())&&n.tagName===part.trim().toUpperCase()))),body:{textContent:nodes.map(n=>n.textContent).join(' ')},getElementById:()=>null};
 globalThis.document=fake;
 globalThis.location={protocol:'https:',hostname:'www.facebook.com',pathname:'/pages/creation/'};
 globalThis.getComputedStyle=()=>({display:'block',visibility:'visible'});
 return ()=>{globalThis.document=prior.document;globalThis.location=prior.location;globalThis.getComputedStyle=prior.getComputedStyle;};
}
function node(tag,text){return {tagName:tag.toUpperCase(),textContent:text,disabled:false,getAttribute:()=>null,getClientRects:()=>[1],closest:()=>null,querySelectorAll:()=>[]};}

test('267: wizard screen starts onboarding without reporting success',()=>{
 const next=node('button','Next'),heading=node('h1','New wizard layout');const restore=mockDocument([heading,next]);
 try{
  const result=fpStep({phase:'creating',name:'Open Horizo'},()=>{});
  assert.equal(result.created,undefined);
  assert.equal(result.phase,'transition-check');assert.equal(result.done,undefined);
 }finally{restore();}
});

test('265: five-second timer begins after Create Page execution returns, not before',async()=>{
 let resolveClick;
 const contents={isLoading:()=>false,executeJavaScript:()=>new Promise(resolve=>{resolveClick=resolve;})};
 const r=runner(contents);const job=start(r);job.phase='submit';
 const inFlight=r.tick(job);
 assert.equal(job.createSubmittedAt,undefined);
 assert.equal(job.createTimer,undefined);
 assert.equal(job.phase,'creating');
 resolveClick({phase:'creating',message:'Create Page clicked'});
 await inFlight;clearTimeout(job.timer);
 assert.ok(job.createSubmittedAt);
 assert.ok(job.createTimer);
 clearTimeout(job.createTimer);r.stop('p','done');
});

test('272: pending navigation gets grace; loaded unchanged form fails after final inspection',async()=>{
 let loading=true;
 const contents={isLoading:()=>loading,executeJavaScript:async()=>({message:'still waiting'})};
 const r=runner(contents),job=start(r);job.phase='creating';
 job.createSubmittedAt=Date.now()-FP_CREATE_TRANSITION_TIMEOUT_MS-30;
 job.createLastCheckedAt=Date.now();
 await r.createDeadline(job);clearTimeout(job.createTimer);
 assert.equal(r.jobs.has('p'),true,'still navigating is not a failure');
 loading=false;
 job.createSubmittedAt=Date.now()-FP_CREATE_TRANSITION_TIMEOUT_MS-FP_CREATE_SETTLE_MS-100;
 await r.createDeadline(job);
 assert.equal(r.jobs.has('p'),false);
 assert.equal(r.status('p').skipFarmAction,true);
});

test('267: report stays unconfirmed during wizard, becomes Создано only on Done + page change',async t=>{
 const jobs=new Map();let status={running:true,phase:'onboard2',created:false,message:'FP: next'};
 const q=new FarmQueue({emit(){},job:task=>jobs.get(task.kind),status:()=>status,
  start:async task=>jobs.set(task.kind,{}),stop(){},pause(){},resume(){}});
 t.after(()=>clearTimeout(q.timer));
 q.start([{kind:'fp',profileId:'p',name:'SET 786'}]);clearTimeout(q.timer);
 await q.tick();clearTimeout(q.timer);
 await q.tick();clearTimeout(q.timer);
 assert.equal(q.snapshot().actionResults[0].created,false);
 const run=createFarmRun('12345678-1234-1234-1234-123456789012',['p'],['fp']);
 const during=mergeFarmActionResults(run,q.snapshot().actionResults);
 assert.equal(farmReportRows(during,[{id:'p',name:'SET 786'}])[0].cells.fp.value,'Выполняется');
 jobs.delete('fp');
 status={success:true,created:true,message:'Done нажата; страница обновилась'};
 await q.tick();clearTimeout(q.timer);
 const complete=mergeFarmActionResults(run,q.snapshot().actionResults);
 const cell=farmReportRows(complete,[{id:'p',name:'SET 786'}])[0].cells.fp;
 assert.equal(cell.status,'success');assert.equal(cell.value,'Создано');
 assert.equal(farmReportTsv(complete,farmReportRows(complete,[{id:'p',name:'SET 786'}])), 'Профиль\tFP\nSET 786\tСоздано');
});
test('265: merge preserves created flag and corrects old false-negative only for new verified FP',()=>{
 const run=createFarmRun('12345678-1234-1234-1234-123456789012',['p'],['fp']);
 const a=mergeFarmActionResults(run,[{profileId:'p',kind:'fp',status:'running',created:true,updatedAt:10}]);
 const b=mergeFarmActionResults(a,[{profileId:'p',kind:'fp',status:'error',message:'Next failed',updatedAt:11}]);
 assert.equal(b.actionResults[0].created,true);
 const old=mergeFarmActionResults(run,[{profileId:'p',kind:'fp',status:'error',message:'FP не создано: нет перехода',updatedAt:10}]);
 assert.equal(farmReportRows(old,[{id:'p',name:'SET 1'}])[0].cells.fp.value,'Не создано');
});
