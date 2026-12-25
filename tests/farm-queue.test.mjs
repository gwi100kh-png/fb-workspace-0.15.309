import test from 'node:test';import assert from 'node:assert/strict';
import {FarmQueue,farmPlan} from '../src/farm-queue.mjs';
const profiles=[{id:'a',name:'A',geo:'US'},{id:'b',name:'B',geo:'AU'}];
const plan=(actions=['geo','pro','fp','bm'])=>farmPlan({ids:['a','b'],actions,country:'profile',cityGroups:3,countryGroups:2},profiles);
function harness(t){
 const jobs=new Map(),statuses=new Map(),events=[];const key=x=>x.profileId+':'+x.kind;
 const deps={emit(){},job:x=>jobs.get(key(x)),status:x=>statuses.get(key(x)),
 start:async(x,token)=>{if(!q.owns(token))return;events.push(key(x));jobs.set(key(x),{});statuses.set(key(x),{running:true,message:'Работаем'});},
 stop:x=>{jobs.delete(key(x));statuses.set(key(x),{running:false,success:false,message:'Остановлено'});},
 pause:x=>{const j=jobs.get(key(x));if(j)j.paused=true;},resume:x=>{const j=jobs.get(key(x));if(j)j.paused=false;}};
 const q=new FarmQueue(deps);t.after(()=>{q.stop();clearTimeout(q.timer);});
 const tick=async()=>{clearTimeout(q.timer);await q.tick();clearTimeout(q.timer);};
 const finish=(success=true)=>{const x=q.active.task;jobs.delete(key(x));statuses.set(key(x),{running:false,success,message:success?'Готово':'Ошибка'});};
 return {q,deps,jobs,statuses,events,tick,finish};
}
test('plan orders selected actions inside each profile, deduplicates ids and validates GEO',()=>{
 assert.deepEqual(plan(['bm','geo','fp','pro']).map(x=>x.profileId+':'+x.kind),['a:geo','a:pro','a:fp','a:bm','b:geo','b:pro','b:fp','b:bm']);
 assert.equal(plan()[0].geo.country,'US');assert.equal(plan()[4].geo.country,'AU');
 assert.equal(farmPlan({ids:['a','a'],actions:['bm']},profiles).length,1);
 assert.throws(()=>farmPlan({ids:['gone'],actions:['bm']},profiles));assert.throws(()=>plan([]));assert.throws(()=>plan(['unknown']));
 assert.throws(()=>farmPlan({ids:['a'],actions:['geo'],country:'US',cityGroups:11,countryGroups:0},profiles));
});
test('all four actions finish in order; next profile starts only after previous BM',async t=>{
 const h=harness(t);h.q.start(plan());await h.tick();assert.deepEqual(h.events,['a:geo']);
 for(let i=0;i<8;i++){assert.equal(h.jobs.size,1);h.finish();await h.tick();}
 assert.deepEqual(h.events,plan().map(x=>x.profileId+':'+x.kind));assert.equal(h.q.running(),false);assert.equal(h.q.snapshot().index,8);
});
test('skip action continues on same profile, last selected action moves to next profile',async t=>{
 const h=harness(t);h.q.start(plan(['pro','bm']));await h.tick();h.q.skip();await h.tick();assert.deepEqual(h.events,['a:pro','a:bm']);
 h.q.skip();await h.tick();assert.deepEqual(h.events,['a:pro','a:bm','b:pro']);assert.equal(h.jobs.size,1);
});
test('skip profile skips all remaining actions, including from pause; final profile completes queue',async t=>{
 const h=harness(t);h.q.start(plan());await h.tick();h.q.pause();h.q.skipProfile();await h.tick();assert.deepEqual(h.events,['a:geo','b:geo']);assert.equal(h.q.snapshot().paused,false);
 h.q.skipProfile();await h.tick();assert.equal(h.q.running(),false);assert.equal(h.jobs.size,0);
});
test('failure pauses without retrying Create; skip action recovers',async t=>{
 const h=harness(t);h.q.start(plan(['fp','bm']));await h.tick();h.finish(false);await h.tick();assert.equal(h.q.snapshot().blocked,true);assert.equal(h.q.snapshot().paused,true);
 await h.tick();assert.deepEqual(h.events,['a:fp']);assert.throws(()=>h.q.resume());h.q.skip();await h.tick();assert.deepEqual(h.events,['a:fp','a:bm']);
});
test('pause prevents advancing after success; resume continues once',async t=>{
 const h=harness(t);h.q.start(plan(['pro','fp']));await h.tick();h.q.pause();h.finish();await h.tick();assert.deepEqual(h.events,['a:pro']);h.q.resume();await h.tick();assert.deepEqual(h.events,['a:pro','a:fp']);
});
test('GEO automatic pause is visible in queue and can be resumed',async t=>{
 const h=harness(t);h.q.start(plan(['geo']));await h.tick();h.jobs.get('a:geo').paused=true;await h.tick();assert.equal(h.q.snapshot().paused,true);h.q.resume();assert.equal(h.jobs.get('a:geo').paused,false);
});
for(const action of ['skip','skipProfile','stop'])test('late cookie preparation cannot start a skipped/stopped action: '+action,async t=>{
 const h=harness(t);let release;const original=h.deps.start;h.deps.start=async(task,token)=>{await new Promise(r=>release=r);await original(task,token);};
 h.q.start(plan(['pro','bm']));clearTimeout(h.q.timer);const pending=h.q.tick();h.q[action]();release();await pending;clearTimeout(h.q.timer);assert.deepEqual(h.events,[]);assert.equal(h.jobs.size,0);
 h.deps.start=original;if(action!=='stop'){await h.tick();assert.deepEqual(h.events,[action==='skip'?'a:bm':'b:pro']);}else assert.equal(h.q.running(),false);
});
test('pause during preparation pauses the new runner before its first scheduled step',async t=>{
 const h=harness(t);let release;const original=h.deps.start;h.deps.start=async(task,token)=>{await new Promise(r=>release=r);await original(task,token);};h.q.start(plan(['pro']));clearTimeout(h.q.timer);const pending=h.q.tick();h.q.pause();release();await pending;clearTimeout(h.q.timer);assert.equal(h.jobs.get('a:pro').paused,true);assert.equal(h.q.snapshot().paused,true);
});
test('a missing runner after start is a blocked failure, not false success',async t=>{
 const h=harness(t);h.deps.start=async()=>{};h.q.start(plan(['bm']));await h.tick();assert.equal(h.q.snapshot().blocked,true);assert.equal(h.q.snapshot().index,0);
});
import {GeoRunner} from '../src/geo-runner.mjs';
import {BMRunner} from '../src/bm-runner.mjs';
test('real GEO completion exposes success, ordinary cancellation does not',async()=>{
 const g=new GeoRunner({emit(){}});const job={profileId:'a',city:{name:'City'},phase:'group-end',scope:'country',queue:[],results:[],countryGroups:0,cityGroups:0};g.jobs.set('a',job);await g.nextGroup(job);assert.equal(g.status('a').success,true);
 g.jobs.set('a',{...job});g.stop('a','Stopped');assert.equal(g.status('a').success,false);
});
test('real BM runner separates done from stop for the queue',async()=>{
 for(const result of [{done:true,message:'Done'},{stop:true,message:'Check login'}]){
 const b=new BMRunner({open:()=> 'tab',emit(){},isCurrent:()=>true,contents:()=>({isLoading:()=>false,executeJavaScript:async()=>result})});b.start('a','url','Name','a@example.com');const j=b.jobs.get('a');clearTimeout(j.timer);await b.tick(j);assert.equal(b.status('a').success,!!result.done);b.stopAll();
 }
});

test('Outlook can be selected with GEO and precedes GEO for every profile',()=>{
 const tasks=plan(['geo','outlook','bm']);
 assert.deepEqual(tasks.map(x=>x.profileId+':'+x.kind),['a:outlook','a:geo','a:bm','b:outlook','b:geo','b:bm']);
});

test('HOT precedes Photo when both actions are selected',()=>{
 const plan=farmPlan({ids:['a'],actions:['photo','outlook','geo'],country:'US',cityGroups:0,countryGroups:0},[{id:'a',name:'A'}]);
 assert.deepEqual(plan.map(task=>task.kind),['outlook','photo','geo']);
});
