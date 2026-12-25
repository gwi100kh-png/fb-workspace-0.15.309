import {test} from 'node:test';import assert from 'node:assert/strict';import {WorkTime} from '../src/work-time.mjs';
test('automation requires progress, idle warns once after 15 min and input content is not sent',async()=>{
 let now=1000000,s={running:false,signature:''},warnings=0;const packets=[];const timer=new WorkTime({clock:()=>now,report:async p=>packets.push(p),version:'0.15.295',runId:'test',snapshot:()=>s,notify:()=>warnings++});
 assert.equal(timer.mode(),'idle');timer.input();assert.equal(timer.mode(),'manual');s={running:true,signature:'step1'};assert.equal(timer.mode(),'automation');
 for(let i=0;i<16;i++){await timer.tick();now+=60000;}assert.equal(timer.mode(),'idle');assert.equal(warnings,1);await timer.tick();assert.equal(warnings,1);
 s.signature='step2';assert.equal(timer.mode(),'automation');await timer.tick();assert.equal(timer.warned,false);assert.deepEqual(Object.keys(packets[0]).sort(),['mode','runId','seq','version']);
 now+=600000;await timer.tick();assert.equal(timer.mode(),'automation'); // new observation starts with no retroactive credit on server
});
test('failed telemetry never throws or logs out the app',async()=>{const t=new WorkTime({clock:()=>1000,report:async()=>{throw Error('offline');},snapshot:()=>({running:false,signature:''})});await t.tick();assert.match(t.status,/нет связи/i);assert.equal(t.busy,false);});
test('manual activity still counts when a background task stops advancing',async()=>{
 let time=1000000,warnings=0;
 const t=new WorkTime({clock:()=>time,report:async()=>{},snapshot:()=>({running:true,signature:'unchanged'}),notify:()=>warnings++});
 for(let i=0;i<17;i++){t.input();await t.tick();time+=60000;}
 assert.equal(t.mode(),'manual');assert.equal(warnings,0);
 for(let i=0;i<16;i++){await t.tick();time+=60000;}
 assert.equal(t.mode(),'idle');assert.equal(warnings,1);
});
