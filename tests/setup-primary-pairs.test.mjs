import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SetupRunner} from '../src/setup-runner.mjs';
function fixture(){
 const calls=[],roles=[];const r=new SetupRunner({facebookId:async id=>'fb-'+id,name:id=>id,emit(){}});
 r.facebookName=async p=>p.name;
 r.assignAdmins=async(p,targets)=>roles.push([p.id,targets.map(t=>t.id)]);
 r.run=async(actor,targets,action,pairs)=>{calls.push([actor.id,targets.map(t=>t.id),action]);if(action!=='send')for(const target of targets){const pair=pairs.find(p=>[p.s.id,p.p.id].includes(actor.id)&&[p.s.id,p.p.id].includes(target.id));if(pair)pair.ok=true;}};
 return {r,calls,roles};
}
test('three primaries create exactly three friend pairs and assign every other primary',async()=>{
 const {r,calls,roles}=fixture();await r.start(['a','b','c'],['s']);
 const mainCalls=calls.filter(([id,targets])=>id!=='s'&&!targets.includes('s'));
 assert.equal(mainCalls.length,6);assert.equal(mainCalls.filter(c=>c[2]==='send').length,3);
 assert.deepEqual(roles,[['s',['a','b','c']],['a',['b','c']],['b',['a','c']],['c',['a','b']]]);
 assert.equal(r.status.total,6);assert.equal(r.status.failed,0);
});
test('roles-only skips friendship but includes main account roles',async()=>{
 const {r,calls,roles}=fixture();await r.start(['a','b'],['s'],'roles');assert.equal(calls.length,0);assert.deepEqual(roles,[['s',['a','b']],['a',['b']],['b',['a']]]);
});
test('single primary keeps old workflow without self-assignment',async()=>{
 const {r,roles}=fixture();await r.start(['a'],['s']);assert.deepEqual(roles,[['s',['a']]]);assert.equal(r.status.total,1);
});
test('primary reversal is accepted by original sender and failure remains counted',async()=>{
 const {r,calls}=fixture();const run=r.run;
 r.run=async(actor,targets,action,pairs,reversed)=>{
  if(actor.id==='s'||targets.some(p=>p.id==='s'))return run(actor,targets,action,pairs,reversed);
  calls.push([actor.id,targets.map(p=>p.id),action]);
  if(action==='accept-or-reverse')reversed.push({s:targets[0],p:actor});
 };
 await r.start(['a','b'],['s']);assert.deepEqual(calls.slice(-3).map(c=>c[2]),['send','accept-or-reverse','accept']);assert.equal(r.status.failed,1);
});
test('stop during primary friendship prevents further role assignments',async()=>{
 const {r,roles}=fixture();const run=r.run;r.run=async(actor,targets,...args)=>{if(actor.id==='a'&&targets[0].id==='b'){r.stop();return;}return run(actor,targets,...args);};
 await r.start(['a','b'],['s']);assert.deepEqual(roles,[['s',['a','b']]]);assert.equal(r.status.phase,'stopped');
});
