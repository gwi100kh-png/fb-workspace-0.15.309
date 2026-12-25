import test from 'node:test';
import assert from 'node:assert/strict';
import {validateTwoFaCheckpoint,planCookieUpdates} from '../src/farm-2fa-recovery.mjs';
import {cookieDetails} from '../src/farm-processes.mjs';
import {mergeFarmHistory} from '../src/farm-profile-history.mjs';

const RUN='1b01c236-0102-4100-8100-ffffffffffff';
const cipher='ZW5jcnlwdGVk'; // opaque stand-in; plaintext is never in checkpoint logs

test('checkpoint contains only encrypted per-profile values and correct run id',()=>{
 const input={version:1,runId:RUN,secrets:[{profileId:'p1',encrypted:cipher,updatedAt:1780000000000}]};
 assert.deepEqual(validateTwoFaCheckpoint(input,RUN,['p1']),input.secrets);
 assert.throws(()=>validateTwoFaCheckpoint({...input,runId:'another'},RUN,['p1']));
 assert.throws(()=>validateTwoFaCheckpoint(input,RUN,['p2']));
 assert.throws(()=>validateTwoFaCheckpoint({...input,secrets:[...input.secrets,...input.secrets]},RUN,['p1']));
 assert.throws(()=>validateTwoFaCheckpoint({...input,secrets:[{profileId:'p1',encrypted:'TOTP-CLEARTEXT'}]},RUN,['p1']));
});

test('unchanged HttpOnly cookies are not set again (regardless of renewed expiry)',()=>{
 const old={domain:'.facebook.com',path:'/',name:'xs',value:'secret1',secure:true,httpOnly:true,sameSite:'no_restriction',expirationDate:100};
 const next={...old,domain:'facebook.com',expirationDate:200};
 const plan=planCookieUpdates([old],[next],cookieDetails);
 assert.equal(plan.toSet.length,0);assert.equal(plan.toRemove.length,0);
});

test('a changed HttpOnly cookie keeps its protected flag during a retry',()=>{
 const old={domain:'.facebook.com',path:'/',name:'xs',value:'original',secure:true,httpOnly:true};
 const incoming={...old,value:'new',httpOnly:false};
 const plan=planCookieUpdates([old],[incoming],cookieDetails);
 assert.equal(plan.toSet.length,1);
 assert.equal(plan.toSet[0].httpOnly,true);
});

test('history marker survives repeated merge with no leaked secret',()=>{
 const marker={id:RUN+':p1',kind:'2FA',message:'Секрет сохранён в защищённом профиле',at:1780000000000};
 const a=mergeFarmHistory(null,{entries:[marker]});
 const b=mergeFarmHistory(a,{entries:[marker]});
 assert.equal(b.entries.length,1);
 assert.equal(JSON.stringify(b).includes('ABCDEFGHIJKLMNOP'),false);
});
