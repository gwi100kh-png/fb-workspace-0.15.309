import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {parseMailCredentials,isMicrosoftLogin,mailFillScript,OUTLOOK_URL} from '../src/outlook-login.mjs';
test('mail password is the immediate field, not Facebook password',()=>{
 assert.deepEqual(parseMailCredentials('123|fb-password|c_user=123;|test@hotmail.com|mail@pass!|other'),{email:'test@hotmail.com',password:'mail@pass!',backupEmail:''});
 assert.equal(parseMailCredentials('test@hotmail.com||later').password,'');
 assert.equal(parseMailCredentials('a@hotmail.com|x|b@outlook.com|y').backupEmail,'b@outlook.com');
 assert.throws(()=>parseMailCredentials('123|password'),/Hotmail/ );
});
test('only exact Microsoft HTTPS hosts are permitted',()=>{
 assert.equal(isMicrosoftLogin(OUTLOOK_URL),true);assert.equal(isMicrosoftLogin('https://login.live.com/login'),true);
 assert.equal(isMicrosoftLogin('https://login.live.com.evil.test'),false);assert.equal(isMicrosoftLogin('http://login.live.com'),false);
});
function screen(html,host='login.live.com'){
 const {document,window}=parseHTML('<html><body>'+html+'</body></html>');
 for(const e of document.querySelectorAll('*')){e.getBoundingClientRect=()=>({width:e.hasAttribute('hidden')?0:100,height:30});e.focus=()=>{};}
 const run=()=>vm.runInNewContext(mailFillScript({email:'test@hotmail.com',password:'mail-secret',backupEmail:'different@fviainboxes.com'}),{document,location:{protocol:'https:',hostname:host},HTMLInputElement:window.HTMLInputElement,Event:window.Event,getComputedStyle:()=>({display:'block',visibility:'visible'})});
 return {document,run};
}
test('email page fills only mail login',()=>{const s=screen('<input name="loginfmt"><input type="password" hidden>');assert.equal(s.run().field,'email');assert.equal(s.document.querySelector('[name=loginfmt]').value,'test@hotmail.com');assert.equal(s.document.querySelector('[type=password]').value,'');});
test('password page ignores hidden login and fills mail password',()=>{const s=screen('<input name="loginfmt" hidden><input type="password">');assert.equal(s.run().field,'password');assert.equal(s.document.querySelector('[type=password]').value,'mail-secret');});
test('different identity and untrusted navigation refuse password fill',()=>{const s=screen('<div id="displayName">someone@outlook.com</div><input type="password">');assert.ok(s.run().error);assert.equal(s.document.querySelector('input').value,'');assert.ok(screen('<input type="password">','example.com').run().error);});

test('recovery screen uses explicit backup address',()=>{
 const s=screen('<h1>Add an email address</h1><input type="email">','account.live.com');
 assert.equal(s.run().field,'recovery-email');assert.equal(s.document.querySelector('input').value,'different@fviainboxes.com');
});
test('recovery text field works; ambiguous fields and unknown account pages refuse fill',()=>{
 const s=screen('<h2>Add an email address</h2><input type="text">','account.live.com');assert.equal(s.run().done,true);
 assert.ok(screen('<h2>Add an email address</h2><input type="text"><input type="email">','account.live.com').run().error);
 assert.ok(screen('<h2>Enter code</h2><input type="text">','account.live.com').run().error);
});
test('Verify your email screen on login.live.com fills backup instead of primary',()=>{
 const s=screen('<div id="displayName">test@hotmail.com</div><h1>Verify your email</h1><input type="email">');
 assert.equal(s.run().field,'recovery-email');assert.equal(s.document.querySelector('input').value,'different@fviainboxes.com');
});
test('backup parser preserves explicit address and ignores password with @',()=>{
 for(const separator of ['|','----','\t',',',' ']){
  const r=parseMailCredentials(['123','fb@pass','JBSWY3DPEHPK3PXP','test@hotmail.com','mail@pass','another@fviainboxes.com','backup-pass'].join(separator));
  assert.equal(r.email,'test@hotmail.com');assert.equal(r.password,'mail@pass');assert.equal(r.backupEmail,'another@fviainboxes.com');
 }
 assert.equal(parseMailCredentials('test@hotmail.com|looks@email.com|reserve@example.org').backupEmail,'reserve@example.org');
});
test('missing backup address does not invent one or fill primary',()=>{
 const {document,window}=parseHTML('<html><body><h1>Verify your email</h1><input type="email"></body></html>');
 for(const e of document.querySelectorAll('*')){e.getBoundingClientRect=()=>({width:100,height:30});e.focus=()=>{};}
 const result=vm.runInNewContext(mailFillScript(parseMailCredentials('test@hotmail.com|pass')),{document,location:{protocol:'https:',hostname:'login.live.com'},HTMLInputElement:window.HTMLInputElement,Event:window.Event,getComputedStyle:()=>({display:'block',visibility:'visible'})});
 assert.match(result.error,/нет резервной/);assert.equal(document.querySelector('input').value,'');
});
test('code entry page stays untouched',()=>{
 const s=screen('<h1>Enter code</h1><input name="otc" type="text">');assert.ok(s.run().error);assert.equal(s.document.querySelector('input').value,'');
});
