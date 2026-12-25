import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {loadProfiles} from '../src/config-recovery.mjs';
import {validConfig} from '../src/policy.mjs';
import {selectedRows,checkedGeo,batchNames,requireTargets,remainingDraft} from '../src/profile-guards.mjs';

const rows=Array.from({length:1150},(_,i)=>({id:String(i+1).padStart(36,'0'),name:'Профиль '+(i+1),geo:'US'}));
const ids=items=>items.map(p=>p.id);
test('a single letter is rejected before mutation, repair preserves the old bytes and unrelated data',async t=>{
 assert.throws(()=>checkedGeo('u'),/Гео/);
 assert.equal(checkedGeo('de'),'DE');assert.equal(checkedGeo(''),'');
 const dir=mkdtempSync(join(tmpdir(),'repair-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'profiles.json'), original=JSON.stringify({version:1,active:rows[0].id,profiles:[{...rows[0],geo:'U',note:'keep'},rows[1]]});
 writeFileSync(path,original);
 const result=await loadProfiles({path,validate:validConfig,chooseAction:(reason,names)=>{assert.equal(reason,'invalid');assert.deepEqual(names,[rows[0].name]);return 'repair';}});
 assert.equal(readFileSync(result.backup,'utf8'),original);
 assert.equal(result.config.profiles[0].geo,'');
 assert.equal(result.config.profiles[0].note,'keep');
 assert.deepEqual(result.config.profiles[1],rows[1]);
 assert.ok(validConfig(JSON.parse(readFileSync(path,'utf8'))));
});
test('an empty or stale target set can never expand to the full database',()=>{
 for(const bad of [[],null,undefined,'',{},['deleted']])assert.throws(()=>requireTargets(bad,rows));
 assert.deepEqual(requireTargets(ids([rows[7],rows[1],rows[7]]),rows),ids([rows[7],rows[1]]));
});
test('visible selection stays in pasted order, hidden profiles require explicit inclusion',()=>{
 const checked=new Set(ids(rows.slice(0,50)));
 const scope=selectedRows([rows[49],rows[52]],rows,checked);
 assert.deepEqual(ids(scope.rows),[rows[49].id]);assert.equal(scope.hiddenCount,49);
 assert.equal(selectedRows([rows[49]],rows,checked,true).rows.length,50);
 assert.equal(selectedRows([],rows,checked).rows.length,0);
 const order=[rows[7],rows[1],rows[5]];
 assert.deepEqual(ids(selectedRows(order,rows,checked).rows),ids(order));
});
test('reject name overflow before editing, resume only the outstanding form rows',()=>{
 assert.throws(()=>batchNames('A'.repeat(60),3));
 assert.throws(()=>batchNames('A'.repeat(59)+'9',2));
 const names=batchNames('Test 009',3);
 assert.deepEqual(names,['Test 009','Test 010','Test 011']);
 assert.deepEqual(remainingDraft(['a','b','c'],names,1),{name:'Test 010',facebookDataText:'b\nc'});
});

import {confirmStops} from '../src/stop-automations.mjs';
import {enqueueWorkerCommand,takeWorkerCommands} from '../src/farm-processes.mjs';
test('stop rejects a missing, stale or failed confirmation, without blocking the other windows',async()=>{
 const workers=[1,2,3,4,5].map(id=>({id,finished:false}));
 let time=0;
 const missing=await confirmStops(workers,w=>{if(w.id===1)throw Error('I/O');return 5;},w=>{
  if(w.id===2)throw Error('no reply');
  return {stopConfirmed:w.id===3?4:w.id===4?5:time?5:0};
 },{attempts:2,wait:async()=>time++});
 assert.deepEqual(missing,[1,2,3]);
});
test('stop acknowledgement uses command sequence and keeps legacy reads compatible',t=>{
 const dir=mkdtempSync(join(tmpdir(),'ack-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 enqueueWorkerCommand(dir,7,'stop');
 assert.deepEqual(takeWorkerCommands(dir,true),[{action:'stop',sequence:7}]);
 enqueueWorkerCommand(dir,8,'stop');
 assert.deepEqual(takeWorkerCommands(dir),['stop']);
});
