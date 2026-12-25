import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SetupRunner} from '../src/setup-runner.mjs';
const tick=()=>new Promise(r=>setImmediate(r));
function fixture(){
 const live=new Map(),opened=[],navigated=[];let seq=0;
 const r=new SetupRunner({emit(){},name:id=>id,open:(id,url)=>{const tab='t'+(++seq);live.set(tab,{});opened.push({id,url,tab});return tab;},contents:tab=>live.get(tab),navigate:async(tab,url)=>{navigated.push([tab,url]);},focus(){}});
 r.status.running=true;r.delay=async()=>{};
 return {r,live,opened,navigated};
}
test('friendship visit restores closed tab and re-reads state instead of replaying a click',async()=>{
 const {r,live,opened}=fixture();const tab=r.bridge.open('a','https://www.facebook.com/');live.delete(tab);
 r.wait=async id=>{assert.ok(r.bridge.contents(id));return {code:'already'};};
 assert.equal((await r.visit(tab,'123','send')).code,'already');assert.equal(opened.length,2);assert.equal(opened[1].id,'a');
});
test('closed tab during pause stays closed until Continue; roles restart with current state',async()=>{
 const {r,live,opened}=fixture();let first=true;
 r.delay=async()=>{if(first){first=false;r.pause();live.clear();await r.checkpoint();}};
 r.ensurePolicy=async tab=>!!r.bridge.contents(tab);
 const task=r.assignAdmins({id:'a',name:'A'},[]);await tick();assert.equal(r.status.paused,true);assert.equal(opened.length,1);
 r.continue();await task;assert.equal(opened.length,2);assert.equal(opened[1].id,'a');
});
test('stop on pause never reopens a closed tab',async()=>{
 const {r,live,opened}=fixture();const tab=r.bridge.open('a','https://www.facebook.com/');r.pause();live.clear();
 const task=r.visit(tab,'123','send');await tick();r.stop();assert.equal((await task).code,'stopped');assert.equal(opened.length,1);
});
