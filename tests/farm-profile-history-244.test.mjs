import test from 'node:test';
import assert from 'node:assert/strict';
import {validRecoveryEmail,normalizeFarmHistory,mergeFarmHistory,collectFarmProcessing,FARM_HISTORY_LIMIT} from '../src/farm-profile-history.mjs';
import {FarmQueue} from '../src/farm-queue.mjs';

test('recovery address belongs to one profile and remains after a new run without mail',()=>{
 const first=mergeFarmHistory(undefined,{recoveryEmail:'new.account42@smvmail.com',entries:[{id:'run-1:a',kind:'Outlook',message:'Адрес создан',at:12}]});
 const updated=mergeFarmHistory(first,{entries:[{id:'run-2:a',kind:'GEO',message:'Город сохранён',at:20}]});
 assert.equal(updated.recoveryEmail,'new.account42@smvmail.com');
 assert.deepEqual(updated.entries.map(e=>e.id),['run-1:a','run-2:a']);
});

test('malformed email is discarded, valid temporary email is retained',()=>{
 assert.equal(validRecoveryEmail('new.account42@smvmail.com'),'new.account42@smvmail.com');
 assert.equal(validRecoveryEmail('not an email'),'');
 assert.equal(validRecoveryEmail('a@b.com\nCookie: secret'),'');
});

test('worker history import is idempotent when recovery is replayed',()=>{
 const data={recoveryEmail:'test@smvmail.com',entries:[{id:'run-3:queue:7',kind:'FARM',message:'Outlook готов',at:100}]};
 assert.deepEqual(mergeFarmHistory(mergeFarmHistory(undefined,data),data),normalizeFarmHistory(data));
});

test('interleaved worker log messages cannot cross profile boundaries',()=>{
 const logs=[
  {id:1,profileId:'a',message:'a: выполняем',at:1},
  {id:2,profileId:'b',message:'b: выполняем',at:2},
  {id:3,profileId:'a',message:'a: выполнено',at:3}
 ];
 const a=collectFarmProcessing('a','run-4',logs,[{id:9,kind:'GEO',message:'Город найден',at:2}]);
 const b=collectFarmProcessing('b','run-4',logs,[]);
 assert.deepEqual(a.entries.map(e=>e.message),['a: выполняем','Город найден','a: выполнено']);
 assert.deepEqual(b.entries.map(e=>e.message),['b: выполняем']);
});

test('history keeps the most recent bounded number of steps',()=>{
 const rows=Array.from({length:FARM_HISTORY_LIMIT+50},(_,i)=>({id:'event-'+i,kind:'FARM',message:'step '+i,at:i}));
 const saved=normalizeFarmHistory({entries:rows});
 assert.equal(saved.entries.length,FARM_HISTORY_LIMIT);
 assert.equal(saved.entries[0].id,'event-50');
});

test('queue attributes completed and skipped steps to the original profile',()=>{
 const tasks=[{profileId:'profile-A',name:'Account A',kind:'photo'},{profileId:'profile-B',name:'Account B',kind:'photo'}];
 const queue=new FarmQueue({emit:()=>{},start:async()=>{},job:()=>null,status:()=>({success:true,message:'Готово'})});
 queue.start(tasks);
 queue.skip();
 const skipped=queue.snapshot().log.at(-1);
 assert.equal(skipped.profileId,'profile-A');
 queue.stop();
});
