import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FARM_CONCURRENCY_CHOICES,FARM_WORKER_LIMIT,distributeFarmProfiles,enqueueWorkerCommand,takeWorkerCommands,readWorkerState,safeFileWrite,cookieDetails,publicWorkerStatus,farmWorkerNeedsReview,workerMayQuitWithoutSecondFlush,withWorkerTimeout} from '../src/farm-processes.mjs';

test('split accounts across independent windows, without double booking',()=>{
 const ids=Array.from({length:19},(_,i)=>'profile-'+i);
 for(const count of FARM_CONCURRENCY_CHOICES){
  const chunks=distributeFarmProfiles(ids,count);
  assert.equal(chunks.length,count);
  assert.deepEqual(chunks.flat().sort(),[...ids].sort());
  assert.equal(new Set(chunks.flat()).size,ids.length);
  assert.ok(Math.max(...chunks.map(c=>c.length))-Math.min(...chunks.map(c=>c.length))<=1);
 }
});
test('invalid concurrency and duplicate profile assignments rejected',()=>{
 assert.equal(FARM_WORKER_LIMIT,10);
 assert.deepEqual(FARM_CONCURRENCY_CHOICES,[1,2,3,5,10]);
 for(const n of [0,4,6,7,8,9,11,1.1,NaN])assert.throws(()=>distributeFarmProfiles(['a'],n));
 assert.throws(()=>distributeFarmProfiles(['a','a'],2));
 assert.throws(()=>distributeFarmProfiles([],2));
});
test('10-window FARM partitions keep unique profiles and skip empty workers',()=>{
 const ids=Array.from({length:100},(_,i)=>'profile-'+i);
 const chunks=distributeFarmProfiles(ids,10);
 assert.equal(chunks.length,10);
 assert.ok(chunks.every(chunk=>chunk.length===10));
 assert.deepEqual(new Set(chunks.flat()),new Set(ids));
 const sparse=distributeFarmProfiles(ids.slice(0,3),10);
 assert.equal(sparse.length,3);
 assert.deepEqual(sparse.flat(),ids.slice(0,3));
});
test('worker file mailbox accepts only known operations and preserves order',()=>{
 const root=mkdtempSync(join(tmpdir(),'fbw-farm-test-'));
 try{
  enqueueWorkerCommand(root,3,'pause');enqueueWorkerCommand(root,1,'open');enqueueWorkerCommand(root,2,'resume');
  assert.deepEqual(takeWorkerCommands(root),['open','resume','pause']);
  assert.deepEqual(takeWorkerCommands(root),[]);
  assert.throws(()=>enqueueWorkerCommand(root,4,'delete-profile'));
 }finally{rmSync(root,{recursive:true,force:true});}
});
test('status file exchange validates state and writes atomically',()=>{
 const dir=mkdtempSync(join(tmpdir(),'fbw-state-test-'));
 try{
  const path=join(dir,'status.json');assert.equal(readWorkerState(path),null);
  safeFileWrite(path,{status:'waiting',message:'Manual code needed'});
  assert.equal(readWorkerState(path).status,'waiting');
  assert.equal(JSON.parse(readFileSync(path,'utf8')).message,'Manual code needed');
  safeFileWrite(path,{status:'unknown'});assert.equal(readWorkerState(path),null);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('public worker snapshot excludes profile secrets and credentials',()=>{
 const status=publicWorkerStatus({farmQueue:{running:true,paused:true,blocked:false,index:1,total:3,profileId:'abc',kind:'twofa',message:'Wait',log:[{message:'Waiting for confirmation'}],secret:'should-not-leak'}});
 assert.equal(status.status,'waiting');assert.equal(status.profileId,'abc');
 assert.equal(JSON.stringify(status).includes('should-not-leak'),false);
});
test('cookie round-trip details keep expiry and attributes',()=>{
 const input={domain:'.facebook.com',hostOnly:false,path:'/',name:'c_user',value:'opaque',secure:true,httpOnly:true,sameSite:'no_restriction',expirationDate:1900000000};
 const parsed=cookieDetails(input);
 assert.equal(parsed.domain,'.facebook.com');assert.equal(parsed.url,'https://facebook.com/');assert.equal(parsed.expirationDate,1900000000);
 assert.equal(parsed.value,'opaque');
 assert.equal(cookieDetails({...input,path:'invalid'}),null);
});
test('parallel PhotoPool reservations do not pick the same image',async()=>{
 const {spawn}=await import('node:child_process');
 const root=mkdtempSync(join(tmpdir(),'fbw-parallel-photo-'));
 try{
  for(const n of ['1.jpg','2.jpg','3.jpg']){
   const {writeFileSync}=await import('node:fs');writeFileSync(join(root,n),'image');
  }
  const moduleUrl=new URL('../src/photo-pool.mjs',import.meta.url).href;
  const code=`import {PhotoPool} from ${JSON.stringify(moduleUrl)};const p=new PhotoPool(process.argv[1],process.argv[2],()=>0);console.log(p.next().name);`;
  const run=()=>new Promise((resolve,reject)=>{
   const child=spawn(process.execPath,['--input-type=module','-e',code,root,join(root,'cycle.json')]);
   let out='',err='';child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>err+=b);
   child.on('exit',n=>n===0?resolve(out.trim()):reject(new Error(err)));
  });
  const names=await Promise.all([run(),run(),run()]);
  assert.equal(new Set(names).size,3);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('completed successful BM queue closes, even after many actions',()=>{
 const q={running:false,index:8,total:8,log:[{message:'SET 320 · BM: Готово. BM создан и подтверждён: Willow Way'},{message:'FARM: все выбранные действия завершены.'}],results:[]};
 assert.equal(farmWorkerNeedsReview(q),false);
 assert.equal(publicWorkerStatus({farmQueue:q}).status,'completed');
});
test('review is only required for skipped or unverified final outcomes',()=>{
 const q={index:3,total:3,log:[{message:'FARM: все выбранные действия завершены.'}],results:[]};
 assert.equal(farmWorkerNeedsReview(q),false);
 for(const result of ['unknown','restricted','skipped','pending'])assert.equal(farmWorkerNeedsReview({...q,results:[{result}]}),true);
 assert.equal(farmWorkerNeedsReview({...q,log:[{message:'Действие пропущено пользователем'}]}),true);
 assert.equal(farmWorkerNeedsReview({...q,results:[{result:'not_requested',noteStatus:'error'}]}),true);
 assert.equal(farmWorkerNeedsReview({...q,results:[{result:'ok',noteStatus:'created'}]}),false);
});
test('only a durably exported worker bypasses redundant shutdown flush',()=>{
 assert.equal(workerMayQuitWithoutSecondFlush(true,true,true),true);
 for(const flags of [[true,false,true],[true,true,false],[false,true,true]])assert.equal(workerMayQuitWithoutSecondFlush(...flags),false);
});
test('worker export surfaces a stalled flush rather than hanging indefinitely',async()=>{
 await assert.rejects(withWorkerTimeout(new Promise(()=>{}),15,'Cookies'),/Cookies.*не завершилось/);
 assert.equal(await withWorkerTimeout(Promise.resolve('saved'),100,'Cookies'),'saved');
});
test('saving state is accepted and displayed during encrypted export',()=>{
 const dir=mkdtempSync(join(tmpdir(),'fbw-worker-saving-'));
 try{const file=join(dir,'status.json');safeFileWrite(file,{status:'saving',message:'Сохраняем'});assert.equal(readWorkerState(file).status,'saving');}
 finally{rmSync(dir,{recursive:true,force:true});}
});
