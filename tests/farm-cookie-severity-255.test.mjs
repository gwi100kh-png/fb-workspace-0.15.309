import test from 'node:test';
import assert from 'node:assert/strict';
import {importFarmCookiesDetailed,criticalFarmCookie,verifyFarmCriticalCookies} from '../src/farm-cookie-checkpoint.mjs';

const ck=(name,value,options={})=>({domain:'.facebook.com',hostOnly:false,path:'/',name,value,secure:true,httpOnly:true,sameSite:'no_restriction',expirationDate:1950000000,...options});
function fakeSession(start=[],options={}){
 let records=start.map(c=>({...c}));const calls=[];
 const scope=c=>(c.domain||new URL(c.url).hostname).replace(/^\./,'')+'|'+c.path+'|'+c.name;
 const cookies={
  async get(){return records.map(c=>({...c}));},
  async set(details){
   calls.push('set '+details.name);
   if(options.failName===details.name)throw Error('Blocked cookie');
   const prev=records.find(c=>scope(c)===scope(details));
   if(options.httpOnlyConflict&&prev?.httpOnly&&prev.value!==details.value)throw Error('EXCLUDE_OVERWRITE_HTTP_ONLY');
   const next={...details,domain:details.domain||new URL(details.url).hostname,hostOnly:!details.domain};
   records=[...records.filter(c=>scope(c)!==scope(next)),next];
  },
  async remove(url,name){calls.push('remove '+name);const domain=new URL(url).hostname;
   records=records.filter(c=>!(c.name===name&&c.domain.replace(/^\./,'')===domain));
  },
  async flushStore(){if(options.failFlush)throw Error('disk full');}
 };
 return {cookies,flushStorageData:async()=>{if(options.failFlush)throw Error('disk full');},calls};
}

test('optional cookie write fails: report warning but no critical block',async()=>{
 const session=fakeSession([],{failName:'presence'});
 const report=await importFarmCookiesDetailed(session,[ck('c_user','fresh'),ck('xs','session'),ck('presence','extra')]);
 assert.deepEqual(report.criticalErrors,[]);
 assert.match(report.warnings.join(' '),/presence/);
 assert.equal((await session.cookies.get()).find(c=>c.name==='c_user').value,'fresh');
});
test('partitioned non-auth cookie is kept out of unpartitioned import and does not block closing',async()=>{
 const ses=fakeSession();
 const report=await importFarmCookiesDetailed(ses,[ck('c_user','fresh'),ck('xs','session'),ck('partition','opaque',{partitionKey:{topLevelSite:'https://example.com'}})]);
 assert.deepEqual(report.criticalErrors,[]);
 assert.match(report.warnings.join(' '),/partitionKey/);
 assert.equal((await ses.cookies.get()).length,2);
});
test('partitioned authentication cookie is not silently treated as copied',async()=>{
 const ses=fakeSession();
 const report=await importFarmCookiesDetailed(ses,[ck('c_user','fresh',{partitionKey:{topLevelSite:'https://fb.com'}})]);
 assert.match(report.criticalErrors.join(' '),/partitionKey/);
});
test('critical Facebook cookie failed to copy: keep the flow blocked',async()=>{
 const ses=fakeSession([ck('c_user','old')],{failName:'c_user'});
 const report=await importFarmCookiesDetailed(ses,[ck('c_user','fresh')]);
 assert.ok(report.criticalErrors.some(x=>x.includes('c_user')));
 assert.equal((await ses.cookies.get())[0].value,'old');
});
test('HttpOnly replacement copies fresh login without warnings',async()=>{
 const ses=fakeSession([ck('c_user','old'),ck('xs','xold')],{httpOnlyConflict:true});
 const report=await importFarmCookiesDetailed(ses,[ck('c_user','new'),ck('xs','xnew')]);
 assert.deepEqual(report,{criticalErrors:[],warnings:[]});
 assert.deepEqual((await ses.cookies.get()).map(c=>c.value).sort(),['new','xnew']);
 assert.ok(ses.calls.includes('remove c_user'));
});
test('an optional cookie failure does not prevent independent profile success',async()=>{
 const a=fakeSession([],{failName:'wd'}),b=fakeSession();
 const ra=await importFarmCookiesDetailed(a,[ck('c_user','A'),ck('xs','AX'),ck('wd','size')]);
 const rb=await importFarmCookiesDetailed(b,[ck('c_user','B'),ck('xs','BX')]);
 assert.equal(ra.criticalErrors.length,0);
 assert.ok(ra.warnings.length>=1);
 assert.equal(rb.criticalErrors.length,0);
 assert.equal(rb.warnings.length,0);
 assert.equal((await b.cookies.get()).find(c=>c.name==='c_user').value,'B');
});
test('old parent authentication cookie is not pruned when worker snapshot omits it',async()=>{
 const ses=fakeSession([ck('xs','old'),ck('wd','stale')]);
 await importFarmCookiesDetailed(ses,[ck('c_user','new'),ck('wd','new')],{prune:true});
 assert.equal((await ses.cookies.get()).find(c=>c.name==='xs').value,'old');
});
test('critical auth is blocked on disk flush failure',async()=>{
 const ses=fakeSession([],{failFlush:true});
 const result=await importFarmCookiesDetailed(ses,[ck('c_user','new')]);
 assert.match(result.criticalErrors.join(' '),/диск/);
});
test('readback after SessionKeeper detects overwritten critical cookie',async()=>{
 const ses=fakeSession([ck('c_user','old'),ck('xs','xold')]);
 const errors=await verifyFarmCriticalCookies(ses,[ck('c_user','new'),ck('xs','xold')]);
 assert.equal(errors.length,1);assert.match(errors[0],/c_user/);
});
test('recognized authentication cookies remain explicit and narrow',()=>{
 assert.equal(criticalFarmCookie(ck('c_user','x')),true);
 assert.equal(criticalFarmCookie(ck('wd','x')),false);
 assert.equal(criticalFarmCookie(ck('xs','x',{domain:'.example.com'})),false);
 assert.equal(criticalFarmCookie(ck('ESTSAUTH','x',{domain:'.login.live.com'})),true);
});
