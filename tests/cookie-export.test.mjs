import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFacebookCookies} from '../src/cookie-import.mjs';
import {parseFacebookData} from '../src/facebook-data.mjs';
const header='c_user=123456789;xs=34:TEST:2:-1:-1;fr=TEST;datr=TEST;';
const metadata='Mozilla/5.0 (Windows NT 10.0; Win64; x64)|EAATEST|[FBAN/FB4A;FBDM/{density=3.0,width=1080,height=1920};]|M.TEST|fixture-uuid';
test('m export extracts cookies without treating device metadata as credentials',()=>{
 const input='m|'+header+'|'+metadata;
 assert.deepEqual(parseFacebookCookies(input),parseFacebookCookies(header));
 assert.deepEqual(parseFacebookData(input),{login:'',password:'',email:'',backupEmail:'',secret:'',cookiesText:header});
});
test('standalone cookie field followed by browser metadata',()=>{
 assert.deepEqual(parseFacebookCookies(header+'|'+metadata),parseFacebookCookies(header));
 assert.equal(parseFacebookData(header+'|'+metadata).cookiesText,header);
});
test('credentials before cookie export remain intact',()=>{
 const result=parseFacebookData('123|TEST_PASSWORD|'+header+'|'+metadata);
 assert.equal(result.login,'123');assert.equal(result.password,'TEST_PASSWORD');assert.equal(result.cookiesText,header);
});
test('literal pipe values and equals are preserved',()=>{
 const input='c_user=123;xs=a|b=c;datr=TEST;';
 assert.equal(parseFacebookCookies('m|'+input+'|'+metadata)[1].value,'a|b=c');
 assert.equal(parseFacebookData(input).cookiesText,input);
});
test('malformed cookie block still fails without exposing values',()=>{
 assert.throws(()=>parseFacebookData('m|c_user=123;xs=PRIVATE VALUE;|'+metadata),e=>!e.message.includes('PRIVATE'));
 assert.throws(()=>parseFacebookData('m|'+header+'|'+metadata+'\nm|'+header));
});
