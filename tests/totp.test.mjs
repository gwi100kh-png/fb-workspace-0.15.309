import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decodeSecret,createTotpGenerator} from '../src/totp.mjs';
const publicTestSecret='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
test('TOTP SHA1 matches RFC6238 vectors truncated to six digits, including leading zeros',async()=>{
 const generate=await createTotpGenerator(publicTestSecret);
 for(const [seconds,expected]of [[59,'287082'],[1111111109,'081804'],[1111111111,'050471'],[1234567890,'005924'],[2000000000,'279037'],[20000000000,'353130']]){
  const result=await generate(seconds*1000);assert.equal(result.code,expected);assert.equal(result.validUntil,(Math.floor(seconds/30)+1)*30000);
 }
});
test('normalises grouped secrets and rejects invalid input; changes at step boundary',async()=>{
 assert.deepEqual(decodeSecret(publicTestSecret.toLowerCase().replace(/(.{4})/g,'$1 ')),decodeSecret(publicTestSecret));
 for(const secret of ['', 'ABC0189','ABC','https://example.com/secret'])assert.throws(()=>decodeSecret(secret));
 const generate=await createTotpGenerator(publicTestSecret);assert.equal((await generate(30000)).code,(await generate(59999)).code);assert.notEqual((await generate(59999)).code,(await generate(60000)).code);
});
