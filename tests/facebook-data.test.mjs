import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFacebookData as parse} from '../src/facebook-data.mjs';
import {createTotpGenerator} from '../src/totp.mjs';
const key='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const grouped=key.match(/.{4}/g).join(' ');
for(const delimiter of ['|','----','\t',',',' ']){
 test(`recognises grouped key with ${JSON.stringify(delimiter)}`,()=>{
  const r=parse(['123456789','Pass@word!9',grouped,'test@example.org','MailPass!','backup@example.org'].join(delimiter));
  assert.equal(r.login,'123456789');assert.equal(r.password,'Pass@word!9');assert.equal(r.secret,key);assert.equal(r.email,'test@example.org');assert.equal(r.backupEmail,'backup@example.org');
 });
}
test('separates password and grouped key in the same field',()=>{
 const r=parse(`123|Pass!9 ${grouped}|test@example.org`);assert.equal(r.password,'Pass!9');assert.equal(r.secret,key);
});
test('preserves password containing @, spaces, commas or Base32 characters',()=>{
 for(const password of ['password@example.org','two words','pass,word',key])assert.equal(parse(`123|${password}|${key}`).password,password);
 assert.equal(parse(`123|${key}`).secret,'');
});
test('preserves missing fields instead of shifting key into password',()=>{
 const r=parse(`123||${grouped}|test@example.org`);assert.equal(r.password,'');assert.equal(r.secret,key);
});
test('mail password is not a 2FA key',()=>assert.equal(parse(`123|Pass!9||test@example.org|${key}`).secret,''));
test('accepts lowercase and hyphenated grouped keys',()=>assert.equal(parse(`123|pass|${grouped.toLowerCase().replaceAll(' ','-')}`).secret,key));
test('existing cookie header stays intact',()=>{
 const cookies='datr=TEST_ONLY; c_user=123456789; xs=TEST%3A123';const r=parse(`123|pass|${grouped}|test@example.org|${cookies}`);assert.equal(r.cookiesText,cookies);assert.equal(r.secret,key);
});
test('standalone JSON and header remain supported',()=>{
 for(const cookies of ['test=a|b=c; other=d',JSON.stringify([{name:'test',value:'fixture',domain:'.facebook.com'}])])assert.equal(parse(cookies).cookiesText,cookies);
});
test('empty input and email login',()=>{
 assert.equal(parse('').password,'');assert.equal(parse(`name@example.org|pass|${key}`).login,'name@example.org');
});
test('rejects multiple records and malformed cookies without echoing secrets',()=>{
 for(const value of [`123|PRIVATE_PASSWORD|${key}\n456|pass`,`123|PRIVATE_PASSWORD|datr=fixture; bad`])assert.throws(()=>parse(value),e=>!e.message.includes('PRIVATE_PASSWORD'));
});
test('normalised key generates expected RFC code',async()=>{
 const generate=await createTotpGenerator(parse(`123|pass|${grouped}`).secret);assert.equal((await generate(59000)).code,'287082');
});
test('16-character grouped key and mixed explicit separators',()=>{
 const r=parse('123----pass|JBSW Y3DP EHPK 3PXP\ttest@example.org|mail-pass');assert.equal(r.secret,'JBSWY3DPEHPK3PXP');assert.equal(r.password,'pass');assert.equal(r.email,'test@example.org');
});
test('standard seven fields keep email after cookie and token',()=>{
 const r=parse(`123|pass|${key}|c_user=123; xs=TEST|EAATEST|test@example.org|mail-pass`);assert.equal(r.cookiesText,'c_user=123; xs=TEST');assert.equal(r.email,'test@example.org');assert.equal(r.secret,key);
});
test('colon account with grouped 2FA key and Base64 encoded cookies',()=>{
 const header='dpr=2; datr=SYNTHETIC123; c_user=123456789; xs=18:synthetic:2:-1';
 const encoded=btoa(header);
 const parsed=parse(`123456789:pass_19_&01:${grouped}:${encoded}`);
 assert.equal(parsed.login,'123456789');
 assert.equal(parsed.password,'pass_19_&01');
 assert.equal(parsed.secret,key);
 assert.equal(parsed.cookiesText,header);
 assert.equal(parsed.cookieWarning,undefined);
});
test('colon syntax preserves literal colons in the password and raw cookies',()=>{
 const header='c_user=123456789; xs=18:test:2:-1';
 const parsed=parse(`123456789:pass:with:colons:${key}:${header}`);
 assert.equal(parsed.password,'pass:with:colons');
 assert.equal(parsed.secret,key);
 assert.equal(parsed.cookiesText,header);
});
test('colon login/password works without a key and does not split cookies by colons',()=>{
 assert.equal(parse('123456789:pass_19').password,'pass_19');
 const header='c_user=123456789; xs=18:test:2:-1';
 const parsed=parse(`123456789:password:${header}`);
 assert.equal(parsed.cookiesText,header);
 assert.equal(parsed.secret,'');
 const old=parse(`123456789|password|${key}|${header}`);
 assert.equal(old.cookiesText,header);
 assert.equal(old.secret,key);
 assert.equal(parse(`123456789:password::${btoa(header)}`).cookiesText,header);
});
test('malformed colon account never imports the whole row as a login',()=>{
 assert.throws(()=>parse('123456789:password:not-a-valid-key'),e=>!e.message.includes('password'));
});
test('invalid Base64 cookie block is not silently accepted as cookies',()=>{
 const invalid=btoa('not-a-cookie-block');
 assert.throws(()=>parse(`123456789:password:${key}:${invalid}`),/[Cc]ookies/);
 const tolerant=parse(`123456789:password:${key}:${invalid}`,{allowInvalidCookies:true});
 assert.equal(tolerant.secret,key);
 assert.equal(tolerant.cookiesText,'');
 assert.equal(tolerant.cookieWarning,true);
});
