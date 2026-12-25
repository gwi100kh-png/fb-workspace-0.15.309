import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SetupRunner} from '../src/setup-runner.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));

function scenario(failures){
 const messages=[];
 const r=new SetupRunner({name:id=>id,facebookId:async id=>id+'-fb',emit(){messages.push(r.status.message);}});
 r.delay=async()=>{};
 let acceptStarted=false;
 r.run=async(actor,targets,action,pairs)=>{
  if(action==='send'){
   for(const target of targets){
    const result=failures.has(actor.id+'|'+target.id)?'timeout':'sent';
    if(result==='timeout')r.secondarySendFailures.push({secondary:actor,primary:target,code:result});
   }
  }else if(action==='accept-or-reverse')acceptStarted=true;
 };
 r.facebookName=async p=>p.name;
 r.assignAdmins=async()=>{};
 return {r,messages,get acceptStarted(){return acceptStarted;}};
}

async function until(check){for(let i=0;i<200;i++){if(check())return;await tick();}throw Error('state was not reached');}

test('all secondary failures are collected before manual pause, and acceptance waits for Continue',async()=>{
 const s=scenario(new Set(['s1|p1','s2|p2']));
 const work=s.r.start(['p1','p2'],['s1','s2']);
 await until(()=>s.r.status.phase==='manual-friends' && s.r.status.paused);
 assert.equal(s.acceptStarted,false);
 assert.equal(s.r.status.message,'Добавь вручную главных в друзья');
 assert.match(s.r.status.log.join('\n'),/s1 → p1/);
 assert.match(s.r.status.log.join('\n'),/s2 → p2/);
 assert.equal(s.r.status.log.filter(line=>line.includes('s1 → p1')).length,1);
 assert.equal(s.r.secondarySendFailures.length,2);
 s.r.continue();await work;
 assert.equal(s.acceptStarted,true);
 assert.equal(s.r.status.phase,'done');
});
test('without failures no manual pause is created',async()=>{
 const s=scenario(new Set());
 await s.r.start(['p1'],['s1']);
 assert.equal(s.acceptStarted,true);
 assert.equal(s.r.status.phase,'done');
 assert.equal(s.messages.some(m=>m.includes('Добавь вручную')),false);
});
test('stop during manual pause prevents acceptance',async()=>{
 const s=scenario(new Set(['s1|p1']));
 const work=s.r.start(['p1'],['s1']);
 await until(()=>s.r.status.paused);
 s.r.stop();await work;
 assert.equal(s.acceptStarted,false);
 assert.equal(s.r.status.phase,'stopped');
});
