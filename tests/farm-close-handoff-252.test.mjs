import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {announceFarmExport,pendingFarmExport,acknowledgeFarmExport,farmExportAcknowledgement,awaitFarmExportAcknowledgement,CLOSE_READY_FILE,CLOSE_ACK_FILE} from '../src/farm-close-handoff.mjs';
const run='11111111-1111-4111-8111-111111111111';
const old='22222222-2222-4222-8222-222222222222';
const newer='33333333-3333-4333-8333-333333333333';
const temp=()=>mkdtempSync(join(tmpdir(),'fbw-farm-handoff-'));
test('manual close only succeeds after the main window acknowledges import',async()=>{
 const root=temp();try{
  announceFarmExport(root,run,old);
  assert.equal(pendingFarmExport(root,run)?.token,old);
  assert.equal(farmExportAcknowledgement(root,run,old),null);
  const waiter=awaitFarmExportAcknowledgement(root,run,old,{timeoutMs:700,pollMs:10});
  setTimeout(()=>acknowledgeFarmExport(root,run,old,true),30);
  assert.equal((await waiter).ok,true);
  assert.equal(readFileSync(join(root,CLOSE_READY_FILE),'utf8').includes('cookie'),false);
  assert.equal(readFileSync(join(root,CLOSE_ACK_FILE),'utf8').includes('secret'),false);
 }finally{rmSync(root,{recursive:true,force:true});}
});
test('refusing incomplete cookie merge keeps window open; retry ignores stale ack',async()=>{
 const root=temp();try{
  announceFarmExport(root,run,old);acknowledgeFarmExport(root,run,old,false);
  assert.equal((await awaitFarmExportAcknowledgement(root,run,old,{timeoutMs:200,pollMs:10})).ok,false);
  announceFarmExport(root,run,newer);
  assert.equal(farmExportAcknowledgement(root,run,newer),null);
  await assert.rejects(awaitFarmExportAcknowledgement(root,run,newer,{timeoutMs:35,pollMs:10}),/не подтвердила импорт/);
  acknowledgeFarmExport(root,run,newer,true);
  assert.equal((await awaitFarmExportAcknowledgement(root,run,newer,{timeoutMs:200,pollMs:10})).ok,true);
 }finally{rmSync(root,{recursive:true,force:true});}
});
test('handoff rejects unexpected run, bad token, broken acknowledgment',()=>{
 const root=temp();try{
  assert.throws(()=>announceFarmExport(root,run,'../invalid'),/identifier/);
  announceFarmExport(root,run,old);
  assert.equal(pendingFarmExport(root,'44444444-4444-4444-8444-444444444444'),null);
  assert.throws(()=>acknowledgeFarmExport(root,run,old,'true'),/result/);
  assert.equal(farmExportAcknowledgement(root,run,newer),null);
 }finally{rmSync(root,{recursive:true,force:true});}
});


test('rejected close acknowledgement includes a concrete non-secret reason',()=>{
 const root=mkdtempSync(join(tmpdir(),'fbw-close-reason-'));
 try{
  const runId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const token='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  acknowledgeFarmExport(root,runId,token,false,'Cookie partitionKey not synchronized');
  assert.equal(farmExportAcknowledgement(root,runId,token).ok,false);
  assert.match(farmExportAcknowledgement(root,runId,token).error,/partitionKey/);
 }finally{rmSync(root,{recursive:true,force:true});}
});
