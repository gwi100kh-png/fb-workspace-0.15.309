import test from 'node:test';
import assert from 'node:assert/strict';
import {parseFacebookData} from '../src/facebook-data.mjs';
import {cookiesForNewProfile} from '../src/cookie-import.mjs';
const parse=text=>parseFacebookData(text,{allowInvalidCookies:true});
function session(fail=false,failCleanup=false){
 const stored=[];
 return {stored,cookies:{set:async c=>{if(fail&&c.name==='xs')throw Error('PRIVATE');stored.push(c);},flushStore:async()=>{}},clearStorageData:async()=>{if(failCleanup)throw Error('PRIVATE');stored.length=0;}};
}
test('malformed cookie suffix is omitted while login, password and 2FA are retained',()=>{
 const text='123|PRIVATE_PASS|JBSWY3DPEHPK3PXP|c_user=123;bad';
 const p=parse(text);assert.equal(p.login,'123');assert.equal(p.password,'PRIVATE_PASS');assert.equal(p.secret,'JBSWY3DPEHPK3PXP');assert.equal(p.cookiesText,'');assert.equal(p.cookieWarning,true);
 assert.throws(()=>parseFacebookData(text),'strict default preserved');
});
test('raw malformed headers and JSON create cookie-free drafts',()=>{
 for(const text of ['c_user=123;bad','[{broken','[{"name":"c_user","value":"123","expirationDate":1}]']){
  const p=parse(text);assert.equal(p.cookieWarning,true);assert.equal(p.cookiesText,'');assert.equal(p.login,'');
 }
 assert.equal(parse('123|pass').cookieWarning,undefined);
 assert.equal(parse('c_user=123').cookiesText,'c_user=123','parser does not demand other cookies');
});
test('batch goes past malformed cookies, retains names/order and imports later rows',async()=>{
 const lines=['123|one|c_user=123;xs=TEST','456|two|c_user=456;bad','789|three','101|four|c_user=101;xs=TEST'];
 const results=[];
 for(const line of lines){const p=parse(line),ses=session();const issue=await cookiesForNewProfile(ses,p.cookiesText);results.push({login:p.login,count:ses.stored.length,issue});}
 assert.deepEqual(results.map(r=>r.login),['123','456','789','101']);assert.deepEqual(results.map(r=>r.count),[2,0,0,2]);
});
test('main-process validation also tolerates malformed cookies without writing anything',async()=>{
 const ses=session();assert.match(await cookiesForNewProfile(ses,'xs=TEST;broken'),/Некорректные/);assert.equal(ses.stored.length,0);
});
test('failed cookie installation rolls back then permits cookie-free creation',async()=>{
 const ses=session(true);assert.match(await cookiesForNewProfile(ses,'c_user=123;xs=TEST'),/сессия очищена/);assert.equal(ses.stored.length,0);
});
test('failed cleanup is not misreported as a clean cookie-free profile',async()=>{
 await assert.rejects(cookiesForNewProfile(session(true,true),'c_user=123;xs=TEST'),/очистка новой сессии не удалась/);
});
test('tolerance does not suppress unrelated multi-record or ambiguous 2FA errors',()=>{
 assert.throws(()=>parse('123|one\n456|two'));
 assert.throws(()=>parse('123|pass|JBSWY3DPEHPK3PXP|GEZDGNBVGY3TQOJQ'));
});
