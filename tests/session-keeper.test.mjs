import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {mkdtempSync,readFileSync,existsSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SessionKeeper} from '../src/session-keeper.mjs';
const id='12345678-1234-1234-1234-123456789abc';
const id2='22345678-1234-1234-1234-123456789abc';
const storage={isEncryptionAvailable:()=>true,getSelectedStorageBackend:()=> 'test-keychain',encryptString:s=>Buffer.from(Buffer.from(s).toString('base64')),decryptString:b=>Buffer.from(b.toString(),'base64').toString()};
function jar(initial=[]){
 const events=new EventEmitter();let list=structuredClone(initial);const writes=[];
 Object.assign(events,{
  get:async filter=>structuredClone(list.filter(c=>!filter.session||c.session)),
  set:async c=>{writes.push(c);const u=new URL(c.url);const next={...c,domain:c.domain||u.hostname,hostOnly:!c.domain,session:c.expirationDate===undefined};delete next.url;list=list.filter(x=>!(x.name===next.name&&x.domain===next.domain&&x.path===next.path));list.push(next);events.emit('changed');},
  flushStore:async()=>{},
  logout:()=>{list=[];events.emit('changed');}
 });return {cookies:events,writes};
}
const cookie={domain:'.facebook.com',path:'/',name:'test_session',value:'PRIVATE_TEST_ONLY',session:true,hostOnly:false,secure:true,httpOnly:true,sameSite:'lax'};
test('session cookies survive repeated simulated restarts without expiry; persistent cookies are untouched',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'keeper-'));
 try{
  const persistent={...cookie,name:'persistent',session:false,expirationDate:2000000000};
  const first=jar([cookie,persistent]);const keeper=new SessionKeeper(dir,storage);
  await keeper.start(id,first);await keeper.flush(id);
  const file=keeper.file(id);assert.ok(!readFileSync(file,'utf8').includes('PRIVATE_TEST_ONLY'));
  assert.deepEqual(JSON.parse(storage.decryptString(readFileSync(file))).cookies,[cookie],'only session cookies need backup');
  const next=jar([persistent]);const restart=new SessionKeeper(dir,storage);
  await restart.start(id,next);
  assert.equal(next.writes.length,1);assert.equal(next.writes[0].value,cookie.value);
  assert.equal(next.writes[0].expirationDate,undefined);assert.equal(next.writes[0].httpOnly,true);assert.equal(next.writes[0].domain,'.facebook.com');
  const again=jar();await new SessionKeeper(dir,storage).start(id,again);assert.equal(again.writes[0].value,cookie.value);
  const existing=jar([{...cookie,value:'NEWER_BROWSER_VALUE',session:false,expirationDate:2000000000}]);
  await new SessionKeeper(dir,storage).start(id,existing);assert.equal(existing.writes.length,0,'existing cookies win, including persistent replacements');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('cookie changes and logout replace the backup; deletion does not recreate it or affect other profiles',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'keeper-'));
 try{
  const keeper=new SessionKeeper(dir,storage),a=jar([cookie]),b=jar([{...cookie,domain:'mail.example.org',hostOnly:true}]);
  await keeper.start(id,a);await keeper.start(id2,b);
  await a.cookies.set({...keeper.details(cookie),value:'UPDATED'});await keeper.flush(id);
  const afterUpdate=jar();await new SessionKeeper(dir,storage).start(id,afterUpdate);assert.equal(afterUpdate.writes[0].value,'UPDATED');
  a.cookies.logout();await keeper.flush(id);assert.equal(existsSync(keeper.file(id)),false);
  const afterLogout=jar();await new SessionKeeper(dir,storage).start(id,afterLogout);assert.equal(afterLogout.writes.length,0);
  await a.cookies.set(keeper.details(cookie));await keeper.forget(id);await keeper.flush(id);
  assert.equal(existsSync(keeper.file(id)),false);assert.equal(existsSync(keeper.file(id2)),true);
  const mail=jar();await new SessionKeeper(dir,storage).start(id2,mail);assert.equal(mail.writes[0].domain,undefined,'host-only cookie stays host-only');
  assert.equal(mail.writes[0].url,'https://mail.example.org/');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('encryption unavailable or corrupt backup fails explicitly without overwriting saved data',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'keeper-'));
 try{
  const badStorage={...storage,isEncryptionAvailable:()=>false};
  const blocked=new SessionKeeper(dir,badStorage);
  await assert.rejects(blocked.start(id,jar([cookie])),/Не удалось/);assert.equal(existsSync(blocked.file(id)),false);
  const keeper=new SessionKeeper(dir,storage),path=keeper.file(id);writeFileSync(path,'corrupt');
  await assert.rejects(keeper.start(id,jar()),/Не удалось/);assert.equal(readFileSync(path,'utf8'),'corrupt');
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('failed startup retries without duplicate listeners or resurrecting logged-out cookies',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'keeper-retry-'));
 try{
  let fail=true;const ses=jar([cookie]);const originalFlush=ses.cookies.flushStore;ses.cookies.flushStore=async()=>{if(fail)throw Error('disk');return originalFlush();};
  const keeper=new SessionKeeper(dir,storage);await assert.rejects(keeper.start(id,ses));assert.equal(ses.cookies.listenerCount('changed'),0);
  ses.cookies.logout();fail=false;await keeper.start(id,ses);assert.equal(ses.cookies.listenerCount('changed'),1);assert.equal(ses.writes.length,0);assert.equal(existsSync(keeper.file(id)),false);
  await keeper.start(id,ses);assert.equal(ses.cookies.listenerCount('changed'),1);await keeper.forget(id);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('temporarily locked encryption can recover on next attempt',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'keeper-retry-'));try{
  const first=new SessionKeeper(dir,storage);await first.start(id,jar([cookie]));let unlocked=false;
  const keeper=new SessionKeeper(dir,{...storage,isEncryptionAvailable:()=>unlocked}),ses=jar();await assert.rejects(keeper.start(id,ses));unlocked=true;await keeper.start(id,ses);assert.equal(ses.writes.length,1);assert.equal(ses.cookies.listenerCount('changed'),1);await keeper.forget(id);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
