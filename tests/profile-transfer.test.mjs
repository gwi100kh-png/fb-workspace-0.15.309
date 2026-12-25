import test from 'node:test';
import assert from 'node:assert/strict';
import {exportEntry,parseTransfer,installTransfer} from '../src/profile-transfer.mjs';
const id='12345678-1234-1234-1234-123456789abc';
const cookie={domain:'.facebook.com',path:'/',name:'xs',value:'session',secure:true,httpOnly:true,session:true,sameSite:'no_restriction'};
const profile={id,name:'FB 01',note:'note',group:'farm',proxyPresetId:id,proxy:{server:'http://localhost:8080',username:'user',passwordEncrypted:'b2xk'},tabs:[{id,url:'https://facebook.com/',title:'Facebook'}],selectedTab:id};
const pack=entries=>JSON.stringify({format:'fb-workspace-profiles',version:1,profiles:entries});
test('portable round trip rekeys profiles/tabs and reencrypts proxy passwords',()=>{
 const before=structuredClone(profile);
 const entry=exportEntry(profile,[cookie],()=> 'proxy-password');
 assert.equal(entry.profile.proxy.password,'proxy-password');
 assert.equal(entry.profile.proxy.passwordEncrypted,undefined);
 const [result]=parseTransfer(pack([entry]),p=>{assert.equal(p,'proxy-password');return 'bmV3';});
 assert.notEqual(result.profile.id,id);assert.notEqual(result.profile.tabs[0].id,id);
 assert.equal(result.profile.selectedTab,result.profile.tabs[0].id);
 assert.equal(result.profile.proxy.passwordEncrypted,'bmV3');
 assert.equal(result.profile.proxyPresetId,undefined);
 assert.equal(result.cookies[0].httpOnly,true);assert.equal(result.cookies[0].expirationDate,undefined);
 assert.deepEqual(profile,before);
});
test('host-only, expiry and duplicate import isolation',()=>{
 const entry=exportEntry({id,name:'Host'},[{...cookie,hostOnly:true,domain:'facebook.com',session:false,expirationDate:Date.now()/1000+5000}],()=> '');
 const [a,b]=parseTransfer(pack([entry,entry]),()=> '');
 assert.equal(a.cookies[0].domain,undefined);assert.ok(a.cookies[0].expirationDate);
 assert.notEqual(a.profile.id,b.profile.id);
});
test('invalid files and unsafe cookie/tab data fail before installation',()=>{
 const entry=exportEntry(profile,[cookie],()=> 'pw');
 assert.throws(()=>parseTransfer(pack([entry]),()=> 'bmV3',2000));
 assert.throws(()=>parseTransfer('{"version":9}',()=>''));
 entry.profile.tabs[0].url='file:///etc/passwd';assert.throws(()=>parseTransfer(pack([entry]),()=> 'bmV3'));
 assert.throws(()=>exportEntry(profile,[{...cookie,partitionKey:{}}],()=>''));
});
test('failed cookie import cleans only new sessions and never commits',async()=>{
 const entries=[{profile:{id:'new-a'},cookies:[{}]},{profile:{id:'new-b'},cookies:[{}]}];
 const removed=[],forgot=[];let committed=false;
 await assert.rejects(installTransfer(entries,{sessionFor:id=>({cookies:{set:async()=>{if(id==='new-b')throw Error('disk');},flushStore:async()=>{}},clearData:async()=>{removed.push(id);}}),start:async()=>{},flush:async()=>{},forget:async id=>{forgot.push(id);},commit:async()=>{committed=true;}}));
 assert.equal(committed,false);assert.deepEqual(removed,['new-a','new-b']);assert.deepEqual(forgot,removed);
});
test('commit failure rolls back sessions; success commits after flush',async()=>{
 const log=[],entries=[{profile:{id:'new'},cookies:[]}];
 const opts={sessionFor:()=>({cookies:{set:async()=>{},flushStore:async()=>{}},clearData:async()=>log.push('clean')}),start:async()=>log.push('start'),flush:async()=>log.push('flush'),forget:async()=>log.push('forget'),commit:async()=>{log.push('commit');throw Error('save');}};
 await assert.rejects(installTransfer(entries,opts));assert.deepEqual(log,['start','flush','commit','forget','clean']);
});
