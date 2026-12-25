import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFarmRun,mergeFarmActionResults,farmReportRows,farmReportTsv} from '../src/farm-run-summary.mjs';

const profiles=[{id:'p1',name:'SET 786'},{id:'p2',name:'SET 785'},{id:'p3',name:'SET 784'},{id:'p4',name:'SET 783'}];
const base=createFarmRun('12345678-1234-1234-1234-123456789012',profiles.map(x=>x.id),['fp']);

test('267: reporting requires Done confirmation; errors before that are not Создано',()=>{
 const run=mergeFarmActionResults(base,[
  {profileId:'p1',kind:'fp',status:'running',created:false,message:'Next processing',updatedAt:10},
  {profileId:'p2',kind:'fp',status:'error',created:false,message:'Done unavailable',updatedAt:10},
  {profileId:'p3',kind:'fp',status:'skipped',created:true,message:'Manual stop',updatedAt:10},
  {profileId:'p4',kind:'fp',status:'error',created:false,message:'FP не создано: нет перехода',updatedAt:10},
 ]);
 const rows=farmReportRows(run,profiles);
 assert.deepEqual(rows.map(x=>x.cells.fp.value),['Выполняется','Ошибка','Создано','Не создано']);
 assert.deepEqual(rows.map(x=>x.cells.fp.status),['running','error','success','error']);
 const tsv=farmReportTsv(run,rows);
 assert.match(tsv,/SET 785\tОшибка/);
 assert.match(tsv,/SET 783\tНе создано/);
});
