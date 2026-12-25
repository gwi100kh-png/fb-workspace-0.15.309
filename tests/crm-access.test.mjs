import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CrmAccess,dailySlot} from '../src/crm-access.mjs';
const user={id:'employee',active:true,deleted:false,role:'employee'},token='a'.repeat(43);
const ok={user,token,validForSeconds:60};
test('CRM gate requires online startup; cached token alone grants no access',async()=>{const gate=new CrmAccess({request:async()=>{throw Error('offline');}});await assert.rejects(gate.resume(token));assert.throws(()=>gate.assert());});
test('revoked session stops work and calls shutdown once',async()=>{let revoked=false,stops=0;const gate=new CrmAccess({request:async()=>{if(revoked)throw Object.assign(Error('revoked'),{status:401});return ok;},onDenied:()=>{stops++;}});await gate.resume(token);gate.assert();revoked=true;await assert.rejects(gate.check());assert.throws(()=>gate.assert());await gate.enforce();await gate.enforce();assert.equal(stops,1);});
test('network outage and sleep keep session until confirmed revocation',async()=>{let time=0,offline=false,revoked=false,stops=0;const gate=new CrmAccess({clock:()=>time,request:async()=>{if(offline)throw Error('offline');if(revoked)throw Object.assign(Error('revoked'),{status:403});return ok;},onDenied:()=>{stops++;}});await gate.resume(token);offline=true;time=86400000;await assert.rejects(gate.check());gate.assert();await gate.enforce();assert.equal(stops,0);offline=false;revoked=true;await assert.rejects(gate.check());await gate.enforce();assert.equal(stops,1);});
test('bad response, inactive/deleted accounts and excessive cache lifetime cannot authorize',async()=>{for(const response of [{...ok,user:{...user,active:false}},{...ok,user:{...user,deleted:true}},{...ok,validForSeconds:86400},{token,user:null,validForSeconds:60}]){const gate=new CrmAccess({request:async()=>response});await assert.rejects(gate.resume(token));assert.throws(()=>gate.assert());}});
test('valid login supplies same username/password and persists only token at integration boundary',async()=>{let sent;const gate=new CrmAccess({request:async(path,body)=>{sent={path,body};return ok;}});await gate.login('alex','password','Mac');assert.deepEqual(sent,{path:'/api/desktop/login',body:{username:'alex',password:'password',deviceName:'Mac'}});assert.equal(gate.token,token);gate.assert();assert.ok(!Object.values(gate).includes('password'));});

test('cloud CRM hexadecimal token is accepted and disabled program access is rejected',async()=>{
 const cloud={...ok,token:'b'.repeat(64),user:{...user,appAccess:true},validForSeconds:45};
 const gate=new CrmAccess({request:async()=>cloud});await gate.login('alex','password','Mac');assert.equal(gate.token,cloud.token);gate.assert();
 const denied=new CrmAccess({request:async()=>({...cloud,user:{...cloud.user,appAccess:false}})});await assert.rejects(denied.resume(cloud.token));assert.throws(()=>denied.assert());
});

test('Warsaw daily slot handles winter, summer and date boundaries',()=>{
 for(const [now,slot] of [['2026-12-06T07:59:00Z','2026-12-05'],['2026-12-06T08:00:00Z','2026-12-06'],['2026-06-06T06:59:00Z','2026-06-05'],['2026-06-06T07:00:00Z','2026-06-06'],['2027-01-01T00:00:00Z','2026-12-31']])assert.equal(dailySlot(new Date(now)),slot);
});
