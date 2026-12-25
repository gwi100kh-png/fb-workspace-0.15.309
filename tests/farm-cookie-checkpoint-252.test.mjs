import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {EventEmitter} from 'node:events';
import {FarmCookieJournal,cookieJournalPath,readFarmCookieJournal,availableFarmCookieJournals,importFarmCookies} from '../src/farm-cookie-checkpoint.mjs';
const runId='1b01c236-0102-4100-8100-ffffffffffff';
const a='1b01c236-0102-4100-8100-eeeeeeeeeeee';
const b='1b01c236-0102-4100-8100-dddddddddddd';
const storage={isEncryptionAvailable:()=>true,encryptString:v=>Buffer.from('sealed:'+Buffer.from(v).toString('base64')),decryptString:v=>Buffer.from(v.toString().slice(7),'base64').toString()};
const cookie=(value,extra={})=>({domain:'.facebook.com',hostOnly:false,path:'/',name:'c_user',value,secure:true,httpOnly:true,sameSite:'no_restriction',expirationDate:1950000000,...extra});
function jar(cookies=[],{forbidOverwrite=false,denyReplacement=false}={}){
 const events=new EventEmitter();let data=[...cookies];const calls=[];
 const key=c=>[c.domain?.replace(/^\./,'')||new URL(c.url).hostname,c.path,c.name].join('|');
 const api={
  on:(...args)=>events.on(...args),removeListener:(...args)=>events.removeListener(...args),
  async get(){return data.map(x=>({...x}));},
  async set(details){
   const existing=data.find(x=>key(x)===key(details));
   calls.push(['set',details.name]);
   if(denyReplacement&&details.value==='new')throw Error('blocked new cookie');
   if(forbidOverwrite&&existing?.httpOnly&&existing.value!==details.value)throw Error('EXCLUDE_OVERWRITE_HTTP_ONLY');
   const next={domain:details.domain||new URL(details.url).hostname,hostOnly:!details.domain,path:details.path,name:details.name,value:details.value,secure:details.secure,httpOnly:details.httpOnly,sameSite:details.sameSite,expirationDate:details.expirationDate};
   data=[...data.filter(c=>key(c)!==key(next)),next];events.emit('changed');
  },
  async remove(url,name){const domain=new URL(url).hostname;calls.push(['remove',name]);data=data.filter(c=>!(c.name===name&&c.domain.replace(/^\./,'')===domain));events.emit('changed');},
  flushStore:async()=>{calls.push(['flush']);}
 };
 return {cookies:api,flushStorageData:async()=>{calls.push(['disk']);},calls};
}
test('encrypted, atomic per-profile cookie journals persist manual login before result export',async()=>{
 const root=mkdtempSync(join(tmpdir(),'fbw-cookie-journal-'));
 try{
  const ses=jar([cookie('BEFORE')]);const keeper=new FarmCookieJournal(root,runId,storage,{delay:5,interval:100000});
  keeper.watch(a,ses);await keeper.flush(a);
  await ses.cookies.set({url:'https://facebook.com/',...cookie('AFTER')});await keeper.flush(a);
  const path=cookieJournalPath(root,a);
  assert.ok(existsSync(path));
  assert.equal(readFileSync(path,'utf8').includes('AFTER'),false,'ciphertext is not plaintext');
  const snap=readFarmCookieJournal(path,storage,runId,[a]);
  assert.equal(snap.cookies[0].value,'AFTER');
  assert.equal(availableFarmCookieJournals(root,storage,runId,[a]).length,1);
  assert.throws(()=>readFarmCookieJournal(path,storage,runId,[b]));
  keeper.stop();
 }finally{rmSync(root,{recursive:true,force:true});}
});
test('two independent profiles retain different cookies without a final result.bin',async()=>{
 const root=mkdtempSync(join(tmpdir(),'fbw-cookie-interrupted-'));
 try{
  const j=new FarmCookieJournal(root,runId,storage,{delay:5,interval:100000});
  j.watch(a,jar([cookie('A')]));j.watch(b,jar([cookie('B')]));await j.flushAll();j.stop();
  assert.deepEqual(availableFarmCookieJournals(root,storage,runId,[a,b]).map(x=>x.cookies[0].value).sort(),['A','B']);
 }finally{rmSync(root,{recursive:true,force:true});}
});
test('changed HttpOnly cookie is safely replaced without discarding session siblings',async()=>{
 const ses=jar([cookie('old'),cookie('other',{name:'xs'})],{forbidOverwrite:true});
 const warnings=await importFarmCookies(ses,[cookie('new'),cookie('other',{name:'xs'})]);
 assert.deepEqual(warnings,[]);
 assert.equal((await ses.cookies.get()).find(c=>c.name==='c_user').value,'new');
 assert.equal((await ses.cookies.get()).find(c=>c.name==='xs').value,'other');
 assert.deepEqual(ses.calls.filter(([op,n])=>op==='remove'&&n==='c_user'),[['remove','c_user']]);
});
test('failed protected replacement rolls old cookie back and preserves other cookies',async()=>{
 const ses=jar([cookie('old'),cookie('other',{name:'xs'})],{forbidOverwrite:true,denyReplacement:true});
 const warnings=await importFarmCookies(ses,[cookie('new'),cookie('other',{name:'xs'})]);
 assert.ok(warnings.some(x=>x.includes('c_user')));
 assert.equal((await ses.cookies.get()).find(c=>c.name==='c_user').value,'old');
 assert.equal((await ses.cookies.get()).find(c=>c.name==='xs').value,'other');
});
test('crash checkpoint never deletes cookies that were not in an incomplete snapshot',async()=>{
 const ses=jar([cookie('old'),cookie('other',{name:'xs'})]);
 assert.deepEqual(await importFarmCookies(ses,[cookie('new')],{prune:false}),[]);
 assert.equal((await ses.cookies.get()).length,2);
});
test('checkpoint rejects wrong run and profile before importing',()=>{
 const root=mkdtempSync(join(tmpdir(),'fbw-cookie-check-'));
 try{
  const j=new FarmCookieJournal(root,runId,storage,{interval:100000});
  assert.throws(()=>j.watch('not-uuid',jar()),/Invalid/);
  assert.throws(()=>cookieJournalPath(root,'../../unsafe'));
  j.stop();
 }finally{rmSync(root,{recursive:true,force:true});}
});
