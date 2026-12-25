import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFacebookData} from '../src/facebook-data.mjs';
import {parseMailCredentials} from '../src/outlook-login.mjs';

const secret='JBSW Y3DP EHPK 3PXP';
const normalized='JBSWY3DPEHPK3PXP';
const cookie='c_user=123456789; xs=18:demo:2:-1';
const fixtures=[
 ['with secret and Outlook',`123456789:fb-pwd:${secret}:helper@outlook.com:mail-pwd`, 'mail-pwd',''],
 ['with Outlook and base64 cookies',`123456789:fb-pwd:${secret}:helper@outlook.com:mail-pwd:${btoa(cookie)}`,'mail-pwd',cookie],
 ['with Outlook and raw cookies',`123456789:fb-pwd:${secret}:helper@outlook.com:mail-pwd:${cookie}`,'mail-pwd',cookie],
 ['with colon in Facebook password',`123456789:fb:pwd:${secret}:helper@outlook.com:mail-pwd`,'mail-pwd',''],
 ['with colon in mail password',`123456789:fb-pwd:${secret}:helper@outlook.com:mail:pwd`,'mail:pwd',''],
 ['with no 2FA key',`123456789:fb-pwd:helper@outlook.com:mail-pwd`,'mail-pwd',''],
 ['with backup email',`123456789:fb-pwd:${secret}:helper@outlook.com:mail-pwd:backup@example.net:backup-pwd`,'mail-pwd',''],
];
for(const [title,row,password,cookies] of fixtures){
 test(`colon Facebook+Outlook: ${title}`,()=>{
  const fb=parseFacebookData(row);
  const mail=parseMailCredentials(row);
  assert.equal(fb.login,'123456789');
  assert.equal(fb.password,title==='with colon in Facebook password'?'fb:pwd':'fb-pwd');
  assert.equal(fb.secret,title==='with no 2FA key'?'':normalized);
  assert.equal(fb.email,'helper@outlook.com');
  assert.equal(mail.email,'helper@outlook.com');
  assert.equal(mail.password,password);
  assert.equal(fb.cookiesText,cookies);
  if(title==='with backup email')assert.equal(mail.backupEmail,'backup@example.net');
 });
}
test('primary Microsoft email can also be Facebook login in a colon-only row',()=>{
 const data=parseMailCredentials('helper@hotmail.com:mail-password');
 assert.deepEqual(data,{email:'helper@hotmail.com',password:'mail-password',backupEmail:''});
});
test('legacy separators are unchanged',()=>{
 const row='123456789|fb-pwd|'+normalized+'|helper@outlook.com|mail-pwd';
 assert.equal(parseFacebookData(row).email,'helper@outlook.com');
 assert.equal(parseMailCredentials(row).password,'mail-pwd');
});
test('malformed row cannot turn Facebook password into Outlook email',()=>{
 assert.throws(()=>parseMailCredentials('123456789:foo@outlook.com:not-a-key'),/Outlook/);
});
