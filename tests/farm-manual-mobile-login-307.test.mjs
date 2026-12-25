import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FarmQueue,farmPlan} from '../src/farm-queue.mjs';
import {confirmManualLogin,MANUAL_MOBILE_LOGIN_URL} from '../src/manual-mobile-login.mjs';
import {distributeFarmProfiles,farmAllowsPageAction,farmHelpState} from '../src/farm-processes.mjs';
const kind='loginfbmanualmobile',profiles=['a','b','c'].map(id=>({id,name:id}));
function plan(ids=profiles.map(p=>p.id),actions=[kind]){return farmPlan({ids,actions},profiles);}
function harness(t,ids){
 let job=null,serial=0;const opened=[];
 const queue=new FarmQueue({emit(){},start:async(task,token)=>{
  if(!queue.owns(token))return;
  job={profileId:task.profileId,tabId:'tab-'+(++serial),manualRequestId:'attempt-'+serial,running:true,phase:'assist',message:'Выполни вход вручную'};
  opened.push(task.profileId);
 },job:task=>job?.running&&job.profileId===task.profileId?job:null,status:task=>({success:job?.profileId===task.profileId&&job.phase==='done',message:job?.message}),stop:()=>{if(job){job.running=false;job.phase='stopped';}},pause:()=>{job.queuePaused=true;},resume:()=>{job.queuePaused=false;}});
 queue.schedule=()=>{};queue.start(plan(ids));t.after(()=>queue.stop());
 return {queue,opened,job:()=>job,finish:()=>confirmManualLogin(job,job.manualRequestId,job.profileId,job.tabId),tick:()=>queue.tick()};
}
test('manual mode is an independent action, cannot be mixed with automatic login or other tasks',()=>{
 assert.deepEqual(plan().map(t=>t.kind),[kind,kind,kind]);
 for(const other of ['loginfb','twofa','bm','outlook'])assert.throws(()=>plan(['a'],[kind,other]),/отдельно/);
 assert.equal(MANUAL_MOBILE_LOGIN_URL,'https://m.facebook.com/login/');
 assert.equal(farmAllowsPageAction('fill-login',{running:true,kind,needsHelp:true}),false);
 assert.equal(farmAllowsPageAction('navigate',{running:true,kind,needsHelp:true}),true);
});
test('waits for explicit human completion without a timer or inferred success',async t=>{
 const h=harness(t);await h.tick();await h.tick();await h.tick();assert.deepEqual(h.opened,['a']);
 assert.equal(farmHelpState(h.queue.snapshot(),h.job()).needed,true);
 h.finish();await h.tick();assert.deepEqual(h.opened,['a','b']);assert.equal(h.queue.snapshot().actionResults[0].status,'success');
 h.finish();await h.tick();h.finish();await h.tick();assert.equal(h.queue.running(),false);
});
test('skip advances, old confirmation cannot accept a different attempt, stop does not open more profiles',async t=>{
 const h=harness(t);await h.tick();const old=h.job().manualRequestId;h.queue.skipProfile();await h.tick();
 assert.deepEqual(h.opened,['a','b']);assert.equal(h.queue.snapshot().actionResults[0].status,'skipped');
 assert.throws(()=>confirmManualLogin(h.job(),old,'b',h.job().tabId));
 h.queue.stop();await h.tick();assert.deepEqual(h.opened,['a','b']);assert.throws(()=>h.finish());
});
test('wrong profile/tab, pause and duplicate completion are rejected',async t=>{
 const h=harness(t);await h.tick();const j=h.job();
 assert.throws(()=>confirmManualLogin(j,j.manualRequestId,'b',j.tabId));
 assert.throws(()=>confirmManualLogin(j,j.manualRequestId,'a','other-tab'));
 h.queue.pause();assert.throws(()=>h.finish());h.queue.resume();h.finish();assert.throws(()=>h.finish());
});
test('multiple independent queues progress separately without repeating profile ids',async t=>{
 const chunks=distributeFarmProfiles(['a','b','c'],2);assert.deepEqual(chunks,[['a','c'],['b']]);
 const a=harness(t,chunks[0]),b=harness(t,chunks[1]);await Promise.all([a.tick(),b.tick()]);
 b.finish();await b.tick();assert.equal(b.queue.running(),false);assert.deepEqual(a.opened,['a']);
 a.finish();await a.tick();assert.deepEqual(a.opened,['a','c']);
});
test('farm mobile login opens the phone page and runs the credential login',()=>{
 const src=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
 const branch=src.slice(src.indexOf('async function startFarmMobileLogin('),src.indexOf('function finishManualMobileLogin('));
 assert.match(branch,/newTab\(profileId,MANUAL_MOBILE_LOGIN_URL,true,false,true\)/);
 assert.match(branch,/fbLoginMobileStart\(/);
 assert.match(src,/if\(t\.kind==='loginfbmanualmobile'\)\{await startFarmMobileLogin\(t\.profileId,token\);return;\}/);
 assert.match(src,/mobileLoginClickScript\('login'\)/);
});
