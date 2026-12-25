import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SetupRunner} from '../src/setup-runner.mjs';
const tick=()=>new Promise(r=>setImmediate(r));
const runner=()=>{const r=new SetupRunner({emit(){}});r.status.running=true;return r;};
test('pause blocks parallel workers and resume releases each exactly once',async()=>{
 const r=runner();r.pause();assert.equal(r.status.paused,true);
 let count=0;const jobs=[r.step(()=>count++),r.step(()=>count++)];await tick();assert.equal(count,0);
 r.continue();await Promise.all(jobs);assert.equal(count,2);assert.equal(r.status.paused,false);
});
test('pending pause drains the current operation and nested calls before declaring paused',async()=>{
 const r=runner();let release;let nested=false;
 const a=r.step(async()=>{await new Promise(resolve=>release=resolve);await r.step(()=>{nested=true;});});
 await tick();r.pause();assert.equal(r.status.pausing,true);assert.notEqual(r.status.paused,true);
 let later=false;const b=r.step(()=>{later=true;});release();await a;
 assert.equal(nested,true);assert.equal(r.status.paused,true);assert.equal(later,false);
 r.continue();await b;assert.equal(later,true);
});
test('stop while paused releases blocked workers without performing actions',async()=>{
 const r=runner();r.pause();let performed=false;const work=r.step(()=>{performed=true;});await tick();r.stop();await work;assert.equal(performed,false);assert.equal(r.status.running,false);assert.equal(r.status.paused,false);
});
test('manual repair pause does not consume polling timeout',async()=>{
 const r=runner();const realNow=Date.now;let now=1000;Date.now=()=>now;
 try{r.pause();const before=r.clock();now+=60000;assert.equal(r.clock(),before);r.continue();assert.equal(r.clock(),before);now+=500;assert.equal(r.clock(),before+500);}finally{Date.now=realNow;}
});
test('existing automatic request for manual help still continues',async()=>{
 const r=runner();const help=r.ask('Help');await tick();assert.equal(r.status.paused,true);r.continue();assert.equal(await help,true);
});
