import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {farmPlan,FarmQueue} from '../src/farm-queue.mjs';
import {validConfig,MAX_PROFILES} from '../src/policy.mjs';
import {parseTransfer} from '../src/profile-transfer.mjs';

const profiles=[{id:'a',name:'SET 1'},{id:'b',name:'SET 2'}];
test('Логин FB is first in FARM plan for each selected profile',()=>{
 const tasks=farmPlan({ids:['a','b'],actions:['bm','loginfb','outlook']},profiles);
 assert.deepEqual(tasks.map(t=>t.profileId+':'+t.kind),['a:loginfb','a:outlook','a:bm','b:loginfb','b:outlook','b:bm']);
});
test('FARM waits for completed FB login before continuing and handles manual pause',async()=>{
 const jobs=new Map();const status=new Map();const events=[];
 const q=new FarmQueue({emit(){},start:async t=>{events.push(t.profileId+':'+t.kind);jobs.set(t.profileId+':'+t.kind,{})},job:t=>jobs.get(t.profileId+':'+t.kind),status:t=>status.get(t.profileId+':'+t.kind)||{message:'Ожидаем FB'},pause:t=>{jobs.get(t.profileId+':'+t.kind).paused=true},resume:t=>{jobs.get(t.profileId+':'+t.kind).paused=false},stop:t=>{jobs.delete(t.profileId+':'+t.kind)}});
 q.schedule=()=>{};q.start(farmPlan({ids:['a','b'],actions:['loginfb']},profiles));
 await q.tick();assert.deepEqual(events,['a:loginfb']);await q.tick();assert.deepEqual(events,['a:loginfb']);
 q.pause();assert.equal(jobs.get('a:loginfb').paused,true);q.resume();assert.equal(jobs.get('a:loginfb').paused,false);
 jobs.delete('a:loginfb');status.set('a:loginfb',{success:true,message:'Вход выполнен'});await q.tick();assert.deepEqual(events,['a:loginfb','b:loginfb']);
 jobs.delete('b:loginfb');status.set('b:loginfb',{success:true,message:'Вход выполнен'});await q.tick();assert.equal(q.running(),false);
});
test('FARM blocks after unsuccessful FB login rather than silently advancing',async()=>{
 let job;const q=new FarmQueue({emit(){},start:async()=>{job={}},job:()=>job,status:()=>({success:false,message:'Требуется ручная проверка'}),stop:()=>{job=null}});q.schedule=()=>{};
 q.start(farmPlan({ids:['a','b'],actions:['loginfb']},profiles));await q.tick();job=null;await q.tick();assert.equal(q.snapshot().blocked,true);assert.equal(q.snapshot().index,0);
});
test('maximum config profiles is 2000, rejects 2001',()=>{
 assert.equal(MAX_PROFILES,2000);
 const list=Array.from({length:2000},(_,i)=>({id:'00000000-0000-4000-8000-'+i.toString(16).padStart(12,'0'),name:'User '+i}));
 assert.equal(validConfig({version:1,profiles:list,active:null}),true);
 assert.equal(validConfig({version:1,profiles:[...list,{id:'00000000-0000-4000-8000-999999999999',name:'extra'}],active:null}),false);
 assert.equal(farmPlan({ids:list.map(p=>p.id),actions:['loginfb']},list).length,2000);
 assert.throws(()=>farmPlan({ids:[...list.map(p=>p.id),'extra'],actions:['loginfb']},list));
});
test('import accepts 2000 total profiles and rejects 2001',()=>{
 const entry={profile:{id:'11111111-1111-4111-8111-111111111111',name:'Import'},cookies:[]};
 const contents=JSON.stringify({format:'fb-workspace-profiles',version:1,profiles:[entry]});
 assert.equal(parseTransfer(contents,()=>'',1999).length,1);
 assert.throws(()=>parseTransfer(contents,()=>'',2000));
});
test('electron queue wires FB job/status/start/stop/pause without requiring existing cookies',()=>{
 const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
 assert.match(source,/t\.kind==='loginfb'\)\{await fbLoginStart\(/);
 assert.match(source,/t\.kind!=='loginfb'&&t\.kind!=='outlook'/);
 assert.match(source,/job:\(t:any\)=>t\.kind==='loginfb'/);
 assert.match(source,/pause:\(t:any\)=>t\.kind==='fblink'\?undefined:t\.kind==='loginfb'/);
 assert.match(source,/stop:\(t:any\)=>t\.kind==='fblink'\?undefined:t\.kind==='loginfb'/);
 assert.match(source,/job\.queuePaused\)\{await new Promise/);
});
