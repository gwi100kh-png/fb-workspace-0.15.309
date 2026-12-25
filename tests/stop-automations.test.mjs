import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stopAutomations} from '../src/stop-automations.mjs';
import {prepareInote} from '../src/inote-prepare.mjs';
import {readFileSync} from 'node:fs';
test('stops queue first, all profiles and every runner; repeated stop is safe',()=>{
 const calls=[];
 const runners=Array.from({length:5},(_,n)=>({jobs:new Map([['a',{}],['b',{}]]),stop(id){calls.push(n+id);this.jobs.delete(id);}}));
 const names=new Map([['c',{}],['d',{}]]);
 const deps={queue:{stop:()=>calls.push('queue')},setup:{stop:()=>calls.push('setup')},runners,nameJobs:names,stopName:id=>{calls.push(id);names.delete(id);},cancelInote:()=>calls.push('inote')};
 assert.equal(stopAutomations(deps),0);assert.equal(calls[0],'queue');assert.equal(calls.length,15);
 assert.ok(runners.every(r=>r.jobs.size===0));assert.equal(names.size,0);assert.equal(stopAutomations(deps),0);
});
test('one failed runner does not prevent remaining cancellation',()=>{
 let cancelled=false;
 const result=stopAutomations({queue:{stop(){throw Error();}},setup:{stop(){}},runners:[{jobs:new Map([['a',{}]]),stop(){throw Error();}}],nameJobs:new Map(),stopName(){},cancelInote(){cancelled=true;}});
 assert.equal(result,2);assert.equal(cancelled,true);
});
test('abort releases indefinitely pending Ads Manager navigation',async()=>{
 const controller=new AbortController();let read=false;
 const task=prepareInote({isDestroyed:()=>false,loadURL:()=>new Promise(()=>{})},()=>true,async()=>{read=true;return 'TEST';},{signal:controller.signal});
 controller.abort();await assert.rejects(task,/остановлено/);assert.equal(read,false);
});
test('abort releases pending extraction and ignores late token',async()=>{
 const controller=new AbortController();let release,started;
 const ready=new Promise(r=>started=r);
 const task=prepareInote({isDestroyed:()=>false,loadURL:async()=>{},getURL:()=> 'https://adsmanager.facebook.com',isLoading:()=>false},()=>true,()=>{started();return new Promise(r=>release=r);},{signal:controller.signal});
 await ready;controller.abort();await assert.rejects(task);release('TEST');
});
test('global stop is routed before busy and FARM guards and is not tied to active profile',()=>{
 const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
 const command=source.slice(source.indexOf('async function command('));
 assert.ok(command.indexOf("action==='automations-stop-all'")<command.indexOf('if(deleting)'));
 assert.ok(command.indexOf("action==='automations-stop-all'")<command.indexOf('if(farmQueue.running()&&!farmToken'));
 assert.match(command,/commandEpoch!==automationEpoch/);
 assert.match(command,/if\(inoteController===controller\)/);
});
