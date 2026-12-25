import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarmRun,mergeFarmActionResults,mergeFarmBmResults,farmReportRows,farmReportTsv,farmReportColumns} from '../src/farm-run-summary.mjs';
import {FarmQueue,farmPlan} from '../src/farm-queue.mjs';
const uuid='aaaaaaaa-1111-2222-3333-444444444444';
const second='bbbbbbbb-1111-2222-3333-444444444444';
const profiles=[{id:'p3',name:'SET 3'},{id:'p1',name:'SET 1'},{id:'p2',name:'SET 2'}];
test('all selected actions become columns, results remain linked to profile ids rather than worker order',()=>{
 let run=createFarmRun(uuid,['p1','p2','p3'],['fp','bm','bmcheck','inote']);
 run=mergeFarmActionResults(run,[
  {profileId:'p2',kind:'fp',status:'success',updatedAt:12},
  {profileId:'p1',kind:'fp',status:'error',message:'Не открылась страница',updatedAt:14},
  {profileId:'p3',kind:'bm',status:'skipped',updatedAt:11},
  {profileId:'outside',kind:'fp',status:'success',updatedAt:9},
  {profileId:'p2',kind:'geo',status:'success',updatedAt:10}
 ]);
 run=mergeFarmBmResults(run,[{profileId:'p2',result:'clear_recent',message:'Всё нормально'}]);
 const rows=farmReportRows(run,profiles,[{profileId:'p3',url:'https://inote.net/ABCD'},{profileId:'p1',url:'https://inote.net/ZZ'}]);
 assert.deepEqual(rows.map(r=>r.profileId),['p3','p1','p2']);
 assert.equal(rows[0].cells.bm.value,'Пропущено');
 assert.equal(rows[1].cells.fp.value,'Ошибка');
 assert.equal(rows[2].cells.fp.value,'Готово');
 assert.equal(rows[2].cells.bmcheck.value,'Нет проблем (30 дн.)');
 assert.deepEqual(farmReportColumns(run).map(r=>r.label),['FP','BM','Чек БМ','inote']);
 const lines=farmReportTsv(run,rows).split('\n').map(s=>s.split('\t'));
 assert.equal(lines.length,4);assert.deepEqual(lines[0],['Профиль','FP','BM','Чек БМ','inote','Ссылка inote']);
 assert.equal(lines[1][0],'SET 3');assert.equal(lines[1][5],'https://inote.net/ABCD');
 assert.equal(lines[2][1],'Ошибка (Не открылась страница)');
 assert.equal(lines[3][3],'Нет проблем (30 дн.)');
 assert.equal(farmReportTsv(run,rows,true).split('\n')[0],'Профиль\tСсылка inote');
});
test('workers arriving later merge by action without overwriting newer results or other runs',()=>{
 let run=createFarmRun(uuid,['p1','p2'],['fp','inote']);
 run=mergeFarmActionResults(run,[{profileId:'p1',kind:'fp',status:'success',updatedAt:20},{profileId:'p2',kind:'inote',status:'error',updatedAt:12}]);
 run=mergeFarmActionResults(run,[{profileId:'p1',kind:'fp',status:'running',updatedAt:10},{profileId:'p2',kind:'fp',status:'success',updatedAt:25}]);
 assert.equal(run.actionResults.length,3);
 assert.equal(run.actionResults.find(r=>r.profileId==='p1').status,'success');
 assert.equal(run.actionResults.find(r=>r.profileId==='p2'&&r.kind==='fp').status,'success');
 const next=createFarmRun(second,['p1'],['fp']);
 assert.equal(farmReportRows(next,profiles).length,1);
 assert.equal(farmReportRows(next,profiles)[0].cells.fp.value,'Нет данных');
});
test('tabular export neutralizes formula injection and strips embedded tabs and lines',()=>{
 const run=createFarmRun(uuid,['p1'],['fp']);
 const rows=[{profileId:'p1',name:'=1+1',cells:{fp:{status:'error',value:'Ошибка',detail:'bad\tline\nnext'}},inoteUrl:''}];
 const output=farmReportTsv(run,rows);
 assert.equal(output.split('\n').length,2);
 assert.match(output,/^Профиль\tFP\n'=1\+1\tОшибка \(bad line next\)$/);
});
test('queue records per-step status when succeeded, skipped and failed',async t=>{
 const jobs=new Map(),statuses=new Map();let queue;
 const key=task=>task.profileId+':'+task.kind;
 const deps={emit(){},job:task=>jobs.get(key(task)),status:task=>statuses.get(key(task)),pause(){},resume(){},stop:task=>jobs.delete(key(task)),start:async task=>{jobs.set(key(task),{});statuses.set(key(task),{message:'work'});}};
 queue=new FarmQueue(deps);t.after(()=>{queue.stop();clearTimeout(queue.timer);});
 const tasks=farmPlan({ids:['p1','p2'],actions:['fp','bm']},profiles);
 queue.start(tasks);
 const tick=async()=>{clearTimeout(queue.timer);await queue.tick();clearTimeout(queue.timer);};
 await tick();assert.equal(queue.snapshot().actionResults[0].status,'running');
 const first=tasks[0];jobs.delete(key(first));statuses.set(key(first),{success:true,message:'Готово'});await tick();
 assert.equal(queue.snapshot().actionResults.find(x=>x.kind==='fp').status,'success');
 queue.skip();await tick();
 assert.equal(queue.snapshot().actionResults.find(x=>x.profileId==='p1'&&x.kind==='bm').status,'skipped');
 const third=tasks[2];jobs.delete(key(third));statuses.set(key(third),{success:false,message:'Не удалось'});await tick();
 assert.equal(queue.snapshot().actionResults.find(x=>x.profileId==='p2'&&x.kind==='fp').status,'error');
});
