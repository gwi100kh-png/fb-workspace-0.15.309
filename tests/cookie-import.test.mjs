import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFacebookCookies,installCookiesInNewSession} from '../src/cookie-import.mjs';

test('optional cookies and Cookie header preserve equals and encoded values',()=>{
 assert.deepEqual(parseFacebookCookies(undefined),[]);
 assert.deepEqual(parseFacebookCookies('  '),[]);
 const batch=parseFacebookCookies('Cookie: first=a=b=c; second=a%3Ab;');
 assert.deepEqual(batch.map(c=>[c.name,c.value]),[['first','a=b=c'],['second','a%3Ab']]);
 assert.equal(batch[0].domain,'.facebook.com');assert.equal(batch[0].secure,true);
 assert.equal(batch[0].expirationDate,undefined,'do not invent an expiry');
});
test('JSON exports retain scope, expiry and host-only semantics',()=>{
 const result=parseFacebookCookies(JSON.stringify({cookies:[{name:'test',value:'x',domain:'.facebook.com',path:'/',secure:true,httpOnly:true,sameSite:'none',expirationDate:2000},{name:'host',value:'y',domain:'www.facebook.com',hostOnly:true,path:'/',session:true,expires:-1}]}),1000);
 assert.equal(result[0].expirationDate,2000);assert.equal(result[0].httpOnly,true);assert.equal(result[0].sameSite,'no_restriction');
 assert.equal(result[1].domain,undefined);assert.equal(result[1].url,'https://www.facebook.com/');
 assert.equal(result[1].expirationDate,undefined);
});
test('invalid cookies reject the entire input without exposing values',()=>{
 const base={name:'test',value:'PRIVATE_FIXTURE',domain:'.facebook.com'};
 for(const change of [{domain:'.facebook.com.attacker.test'},{domain:'evilfacebook.com'},{url:'https://attacker.test/'},{expirationDate:999},{secure:false,sameSite:'none'},{sameSite:'constructor'},{hostOnly:'yes'},{name:'bad name'},{partitionKey:{}},{path:'/x\n'},{name:'__Host-test',hostOnly:false}]){
  assert.throws(()=>parseFacebookCookies(JSON.stringify([base,{...base,...change}]),1000),e=>!e.message.includes('PRIVATE_FIXTURE'));
 }
 for(const text of ['[bad','[]','Set-Cookie: a=b','a=b; Secure','a=b; Path=/','a=b; a=c','a=bad\nvalue'])assert.throws(()=>parseFacebookCookies(text));
 assert.throws(()=>parseFacebookCookies('a='+ 'x'.repeat(65536)));
});
test('install completes writes and flushes before return; failures roll back without secrets',async()=>{
 const events=[];let fail=false;
 const ses={cookies:{set:async c=>{events.push(c.name);if(fail&&c.name==='second')throw Error('PRIVATE_FIXTURE');},flushStore:async()=>events.push('flush')},clearStorageData:async options=>{assert.deepEqual(options,{storages:['cookies']});events.push('clear');}};
 const batch=parseFacebookCookies('first=a; second=b');
 await installCookiesInNewSession(ses,batch);assert.deepEqual(events,['first','second','flush']);
 events.length=0;fail=true;
 await assert.rejects(installCookiesInNewSession(ses,batch),e=>/Новая сессия очищена/.test(e.message)&&!e.message.includes('PRIVATE_FIXTURE'));
 assert.deepEqual(events,['first','second','clear','flush']);
 ses.clearStorageData=async()=>{throw Error('PRIVATE_FIXTURE');};
 await assert.rejects(installCookiesInNewSession(ses,batch),/очистка новой сессии не удалась/);
});

test('single account record imports only cookie suffix and ignores credentials',()=>{
 const prefix='123456789|TEST_PASSWORD|TEST_2FA|test@example.org|TEST_MAIL_PASSWORD|backup@example.org||';
 const header='datr=TEST_DATR; sb=TEST_SB; wd=722x384; c_user=123456789; xs=45%3ATEST%3A2; locale=id_ID; fbl_st=TEST%3B123';
 const parsed=parseFacebookCookies(prefix+header);
 assert.deepEqual(parsed,parseFacebookCookies(header));
 assert.deepEqual(parseFacebookCookies('123|TEST_PASSWORD|'+header),parseFacebookCookies(header));
 const output=JSON.stringify(parsed);
 for(const secret of ['TEST_PASSWORD','TEST_2FA','TEST_MAIL_PASSWORD','example.org'])assert.ok(!output.includes(secret));
 assert.equal(parsed.find(c=>c.name==='xs').value,'45%3ATEST%3A2','percent encoding is preserved');
 assert.throws(()=>parseFacebookCookies(prefix+'no-cookie-block'),/не найден блок/);
 assert.throws(()=>parseFacebookCookies(prefix+header+'\n'+prefix+header),/одного аккаунта/);
 assert.equal(parseFacebookCookies('test=a|b=c; other=d')[0].value,'a|b=c','literal pipes in cookie values are not account delimiters');
});
