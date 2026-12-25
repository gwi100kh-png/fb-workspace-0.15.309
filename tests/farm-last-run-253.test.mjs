import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarmRun,farmRunInoteLinks,mergeFarmBmResults,farmBmRows} from '../src/farm-run-summary.mjs';
import {farmWorkerShouldAutoClose,farmWorkerNeedsReview} from '../src/farm-processes.mjs';
const run1='aaaaaaaa-1111-2222-3333-444444444444',run2='bbbbbbbb-1111-2222-3333-444444444444';
const profiles=Array.from({length:36},(_,i)=>({id:'p'+i,name:'SET '+(601+i)}));
test('last launch aggregates only its own inote links across three workers',()=>{
 const histories=new Map(profiles.map((p,i)=>[p.id,{inoteLinks:[
  {id:'prev'+i,runId:run1,at:100,url:'https://inote.net/OLD'+i},
  ...(i<29?[{id:'new'+i,runId:run2,at:200+i,url:'https://inote.net/NEW'+i}]:[])
 ]}]));
 const current=createFarmRun(run2,profiles.map(x=>x.id),['inote'],'workers');
 const rows=farmRunInoteLinks(histories,profiles,current);
 assert.equal(rows.length,29);
 assert.equal(new Set(rows.map(x=>x.profileId)).size,29);
 assert.ok(rows.every(x=>x.runId===run2));
 assert.equal(farmRunInoteLinks(histories,profiles,createFarmRun(run2,profiles.map(x=>x.id),['bmcheck'])).length,0);
});
test('replayed checkpoints do not produce two results for one profile in the last run',()=>{
 const histories=new Map([['p0',{inoteLinks:[{runId:run2,id:'a',at:20,url:'https://inote.net/ABC'},{runId:run2,id:'b',at:21,url:'https://inote.net/DEF'}]}]]);
 const rows=farmRunInoteLinks(histories,profiles,createFarmRun(run2,['p0'],['inote']));
 assert.equal(rows.length,1);assert.equal(rows[0].url,'https://inote.net/DEF');
});
test('BM results merge across workers, only the last run, and are replay-safe',()=>{
 let run=createFarmRun(run2,['p0','p1','p2'],['bmcheck','inote']);
 run=mergeFarmBmResults(run,[{profileId:'p0',result:'restricted',message:'Ban'}, {profileId:'not-this-run',result:'clear_recent'}]);
 run=mergeFarmBmResults(run,[{profileId:'p1',result:'clear_recent',message:'No issues'},{profileId:'p0',result:'restricted',message:'Ban'}]);
 assert.deepEqual(farmBmRows(run,profiles).map(x=>x.result),['restricted','clear_recent','pending']);
 assert.equal(run.bmResults.length,2);
});
test('finished queue closes even after an action was skipped; incomplete one stays open',()=>{
 const queue={running:false,index:36,total:36,log:[{message:'Действие пропущено пользователем'},{message:'FARM: все выбранные действия завершены.'}],results:[{result:'skipped'}]};
 assert.equal(farmWorkerNeedsReview(queue),true);
 assert.equal(farmWorkerShouldAutoClose(queue),true);
 assert.equal(farmWorkerShouldAutoClose({...queue,index:35}),false);
 assert.equal(farmWorkerShouldAutoClose({...queue,running:true}),false);
 assert.equal(farmWorkerShouldAutoClose(queue,{fatalError:true}),false);
 assert.equal(farmWorkerShouldAutoClose(queue,{exporting:true}),false);
 assert.equal(farmWorkerShouldAutoClose({...queue,log:[{message:'FARM остановлен.'}]}),false);
});
