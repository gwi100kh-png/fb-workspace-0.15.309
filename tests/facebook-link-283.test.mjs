import test from 'node:test';import assert from 'node:assert/strict';
import {facebookProfileLink} from '../src/facebook-profile-link.mjs';
import {FarmQueue,farmPlan} from '../src/farm-queue.mjs';
import {createFarmRun,mergeFarmActionResults,farmReportRows,farmReportTsv} from '../src/farm-run-summary.mjs';
const cookies=[{name:'c_user',value:'12345',domain:'.facebook.com'},{name:'xs',value:'test',domain:'.facebook.com'},{name:'i_user',value:'99999',domain:'.facebook.com'}];
const url='https://www.facebook.com/profile.php?id=12345';
const profiles=[{id:'a',name:'A'},{id:'b',name:'B'}];
test('main account ID is used even when a Page identity is active',()=>{
 assert.equal(facebookProfileLink(cookies),url);
 for(const data of [cookies.filter(c=>c.name!=='c_user'),cookies.filter(c=>c.name!=='xs'),cookies.map(c=>({...c,expirationDate:1})),cookies.map(c=>({...c,domain:'notfacebook.com'})),[...cookies,{name:'c_user',value:'67890',domain:'www.facebook.com'}]])assert.throws(()=>facebookProfileLink(data));
});
function harness(t,readFacebookLink){
 const q=new FarmQueue({emit(){},readFacebookLink,stop(){},pause(){},resume(){}});q.schedule=()=>{};
 t.after(()=>q.stop());q.start(farmPlan({ids:['a','b'],actions:['fblink']},profiles));return q;
}
test('collects each selected profile and continues after missing session',async t=>{
 const seen=[];const q=harness(t,async task=>{seen.push(task.profileId);if(task.profileId==='a')throw Error('No session');return url;});
 await q.tick();await q.tick();await q.tick();assert.equal(q.running(),false);assert.deepEqual(seen,['a','b']);
 assert.deepEqual(q.snapshot().actionResults.map(r=>r.status),['error','success']);
});
test('cancelled read cannot overwrite skipped result or advance queue',async t=>{
 let release;const q=harness(t,()=>new Promise(r=>release=r));const pending=q.tick();q.skip();release(url);await pending;
 assert.equal(q.snapshot().index,1);assert.equal(q.snapshot().actionResults[0].status,'skipped');
});
test('pause prevents starting the next profile until resumed',async t=>{
 let release;const seen=[];const q=harness(t,task=>{seen.push(task.profileId);return new Promise(r=>release=r);});
 const pending=q.tick();q.pause();release(url);await pending;await q.tick();assert.deepEqual(seen,['a']);q.resume();const next=q.tick();release(url);await next;assert.deepEqual(seen,['a','b']);
});
test('worker merge and table/copy preserve links and profile order',()=>{
 let run=createFarmRun('12345678-1234-1234-1234-123456789012',['a','b'],['fblink']);
 run=mergeFarmActionResults(run,[{profileId:'b',kind:'fblink',status:'success',message:url,updatedAt:1},{profileId:'a',kind:'fblink',status:'error',message:'No session',updatedAt:1}]);
 const rows=farmReportRows(run,profiles);assert.equal(rows[1].cells.fblink.value,url);
 for(const selection of ['table','fblink'])assert.equal(farmReportTsv(run,rows,selection),'Профиль\tFB link\nA\tОшибка (No session)\nB\t'+url);
 assert.deepEqual(farmPlan({ids:['a'],actions:['fblink','loginfb']},profiles).map(t=>t.kind),['loginfb','fblink']);
});
