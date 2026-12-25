import test from 'node:test';import assert from 'node:assert/strict';
import {facebookLoginCheck} from '../src/facebook-login-check.mjs';
import {SetupRunner} from '../src/setup-runner.mjs';
import {FarmQueue} from '../src/farm-queue.mjs';
const cookies=[{name:'c_user',domain:'.facebook.com',value:'12345'},{name:'xs',domain:'.facebook.com',value:'private-session'}];
test('local login check identifies missing cookies, expiry and actual Facebook host only',()=>{
 assert.equal(facebookLoginCheck(cookies).uid,'12345');assert.match(facebookLoginCheck([]).error,/c_user/);assert.match(facebookLoginCheck(cookies.slice(0,1)).error,/xs/);
 assert.ok(facebookLoginCheck(cookies.map(c=>({...c,expirationDate:1}))).error);
 assert.ok(facebookLoginCheck(cookies.map(c=>({...c,domain:'notfacebook.com'}))).error);
 assert.equal(facebookLoginCheck(cookies,'https://example.com/login').uid,'12345');
 for(const url of ['https://m.facebook.com/login.php','https://www.facebook.com/login/'])assert.match(facebookLoginCheck(cookies,url).error,/страница входа/);
 assert.match(facebookLoginCheck(cookies,'https://web.facebook.com/checkpoint/').error,/проверку/);
 assert.ok(!facebookLoginCheck([]).error.includes('private-session'));
});
test('SETUP shows checking immediately, reports every affected profile, never opens work on failure',async()=>{
 let release;const emitted=[];let opens=0;const r=new SetupRunner({name:id=>'Profile '+id,emit(){emitted.push(r.snapshot().message);},open(){opens++;},facebookId:async id=>{if(id==='a'){await new Promise(res=>release=res);return '';}if(id==='b')throw Error('Нужна проверка Facebook');return '123';}});
 const pending=r.start(['a','c'],['b']);assert.equal(r.snapshot().running,true);assert.equal(r.snapshot().phase,'checking');await new Promise(res=>setImmediate(res));release();await pending;
 assert.equal(r.snapshot().running,false);assert.equal(r.snapshot().failed,2);assert.equal(opens,0);assert.ok(r.snapshot().log.some(x=>x.includes('Profile a')));assert.ok(r.snapshot().log.some(x=>x.includes('Profile b')&&x.includes('Нужна проверка')));assert.ok(emitted.some(x=>x.includes('Profile c')));
});
test('SETUP double start during preflight is rejected and stop prevents late restart',async()=>{
 let release;const r=new SetupRunner({name:id=>id,emit(){},facebookId:()=>new Promise(res=>release=res)});const pending=r.start(['a'],['b']);await new Promise(res=>setImmediate(res));await assert.rejects(r.start(['a'],['b']),/Предыдущий/);r.stop();release('123');await pending;assert.equal(r.snapshot().phase,'stopped');assert.equal(r.snapshot().running,false);
});
test('FARM startup error includes profile and task and keeps skip controls available',async()=>{
 const q=new FarmQueue({emit(){},start:async()=>{throw Error('Нет cookies входа');},stop(){},job(){},status(){}});
 q.start([{profileId:'a',name:'USA 34',kind:'bm'}]);clearTimeout(q.timer);await q.tick();clearTimeout(q.timer);
 assert.equal(q.snapshot().running,true);assert.equal(q.snapshot().blocked,true);assert.match(q.snapshot().message,/USA 34.*BM.*Нет cookies/);q.skipProfile();clearTimeout(q.timer);await q.tick();clearTimeout(q.timer);assert.equal(q.running(),false);
});
test('FARM invalid start appears in its own journal',()=>{
 const q=new FarmQueue({emit(){}});q.reportStartError('Выбери профили');assert.match(q.snapshot().log[0].message,/Выбери профили/);assert.equal(q.running(),false);
});
