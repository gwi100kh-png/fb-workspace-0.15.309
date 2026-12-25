import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {webmailProvider,parseWebmailCredentials as parse,webmailFillScript} from '../src/webmail-login.mjs';
for(const provider of ['mail','gmx']){
 test(`${provider}: full address and mailbox password from account line`,()=>{
  for(const sep of ['|','----','\t',',',' '])assert.deepEqual(parse(['123456','fb@pass','JBSW Y3DP EHPK 3PXP',`test@${provider}.com`,'mail@pass!'].join(sep),provider),{email:`test@${provider}.com`,password:'mail@pass!'});
  assert.equal(parse(`123|fake@${provider}.com|secret|test@${provider}.com|correct`,provider).password,'correct');
 });
 test(`${provider}: missing and ambiguous credentials fail`,()=>{
  for(const line of [`test@${provider}.com||later`,`a@${provider}.com|x|b@${provider}.com|y`,'123|facebook-pass'])assert.throws(()=>parse(line,provider));
 });
 test(`${provider}: fills both fields, leaves search and registration untouched`,()=>{
  const s=screen(`<input name="q"><form><input name="username"><input type="password"></form><input name="username">`,provider);
  assert.equal(s.run().done,true);assert.equal(s.document.querySelector('form input').value,`test@${provider}.com`);assert.equal(s.document.querySelector('input[type=password]').value,'mail-secret');assert.equal(s.document.querySelector('[name=q]').value,'');assert.equal(s.document.querySelectorAll('[name=username]')[1].value,'');
 });
}
function screen(html,provider='mail',host=`www.${provider}.com`){
 const {document,window}=parseHTML('<html><body>'+html+'</body></html>');
 for(const e of document.querySelectorAll('*')){e.getBoundingClientRect=()=>({width:e.hasAttribute('hidden')?0:100,height:30});e.focus=()=>{};}
 return {document,run:()=>vm.runInNewContext(webmailFillScript({email:`test@${provider}.com`,password:'mail-secret'},provider),{document,location:{protocol:'https:',hostname:host},HTMLInputElement:window.HTMLInputElement,Event:window.Event,getComputedStyle:()=>({display:'block',visibility:'visible'})})};
}
test('rejects untrusted URL and navigation before filling',()=>{
 for(const url of ['https://mail.com.evil.test/','http://www.mail.com/','https://signup.mail.com/'])assert.equal(webmailProvider(url),null);
 assert.equal(webmailProvider('https://www.gmx.com/'),'gmx');
 const s=screen('<form><input name="username"><input type="password"></form>','mail','evil.test');assert.ok(s.run().error);assert.equal(s.document.querySelector('input').value,'');
});
test('hidden and ambiguous forms do not receive credentials',()=>{
 for(const html of ['<input name="username"><input type="password" hidden>','<input name="username"><input name="email"><input type="password">'])assert.ok(screen(html).run().error);
});
test('explicit password with spaces is preserved',()=>assert.equal(parse('test@mail.com|a b @ c','mail').password,'a b @ c'));
test('mail.com accepts email.com and other provider domains, keeping full address',()=>{
 for(const domain of ['email.com','EMAIL.COM','usa.com','post.com','engineer.com']){
  const r=parse(`123|fb@pass|JBSW Y3DP EHPK 3PXP|fixture@${domain}|mail@pass!|reserve@fviainboxes.com|backup`,'mail');
  assert.deepEqual(r,{email:`fixture@${domain}`,password:'mail@pass!'});
 }
});
test('GMX country domains and mailbox-looking passwords',()=>{
 for(const domain of ['gmx.com','gmx.fr','gmx.es','gmx.co.uk','gmx.de'])assert.equal(parse(`123|fbpass|secret|fixture@${domain}|mail-pass`,'gmx').email,`fixture@${domain}`);
 assert.deepEqual(parse('fixture@email.com|password@mail.com','mail'),{email:'fixture@email.com',password:'password@mail.com'});
});
test('provider domain matching is exact and does not choose unrelated backup',()=>{
 for(const domain of ['email.com.evil.test','gmail.com','fviainboxes.com'])assert.throws(()=>parse(`fixture@${domain}|pass`,'mail'));
 assert.throws(()=>parse('fixture@gmx.fr.evil.test|pass','gmx'));
});
test('popup ids take priority over duplicate inputs on page',()=>{
 const s=screen('<form><input id="login-email" name="username"><input id="login-password" type="password"><input type="email"></form><input type="password">');
 assert.equal(s.run().done,true);assert.equal(s.document.querySelector('#login-email').value,'test@mail.com');assert.equal(s.document.querySelector('#login-password').value,'mail-secret');assert.equal(s.document.querySelector('input[type=email]').value,'');
});
test('verification detects cleared fields without filling again',()=>{
 const {document,window}=parseHTML('<form><input id="login-email" name="username"><input id="login-password" type="password"></form>');
 for(const e of document.querySelectorAll('*')){e.getBoundingClientRect=()=>({width:100,height:30});e.focus=()=>{};}
 const context={document,location:{protocol:'https:',hostname:'www.mail.com'},HTMLInputElement:window.HTMLInputElement,Event:window.Event,getComputedStyle:()=>({display:'block',visibility:'visible'})};
 const credentials={email:'test@mail.com',password:'fixture'};
 assert.equal(vm.runInNewContext(webmailFillScript(credentials,'mail'),context).done,true);
 assert.equal(vm.runInNewContext(webmailFillScript(credentials,'mail',true),context).done,true);
 document.querySelector('#login-password').value='';
 assert.equal(vm.runInNewContext(webmailFillScript(credentials,'mail',true),context).done,false);
 assert.equal(document.querySelector('#login-password').value,'');
});
