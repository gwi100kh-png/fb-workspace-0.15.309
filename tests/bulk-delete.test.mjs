import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
function fixture(response=1,failId=''){
 const calls=[],dialogs=[];
 const config={profiles:[{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C'}],active:null};
 const dialog={showMessageBox:async(_win,opts)=>{dialogs.push(opts);return {response};}};
 const js=transformSync(source.slice(source.indexOf('async function deleteProfiles('),source.indexOf('function authorized(')),{loader:'ts'}).code;
 const api=new Function('config','dialog','deleteProfileData',`let deleting=false;const win={isDestroyed:()=>false};const emit=()=>{},current=()=>null,switchTo=()=>{},awakeProfiles=()=>[],scheduleSleep=()=>{};${js};return {deleteProfiles,deleteProfile,busy:()=>deleting};`)(config,dialog,async id=>{if(id===failId)throw Error('test failure');calls.push(id);config.profiles=config.profiles.filter(p=>p.id!==id);});
 return {...api,calls,dialogs,config};
}
test('one confirmation deletes selected profiles once, preserves unselected',async()=>{
 const f=fixture();await f.deleteProfiles(['b','a','a','unknown']);assert.deepEqual(f.calls,['a','b']);assert.equal(f.dialogs.length,1);assert.match(f.dialogs[0].message,/2/);assert.deepEqual(f.config.profiles.map(p=>p.id),['c']);assert.equal(f.busy(),false);
});
test('cancel deletes nothing and releases busy state',async()=>{
 const f=fixture(0);await f.deleteProfiles(['a','b']);assert.deepEqual(f.calls,[]);assert.equal(f.config.profiles.length,3);assert.equal(f.busy(),false);
});
test('failure stops batch, reports completed count and leaves other profiles',async()=>{
 const f=fixture(1,'b');await assert.rejects(f.deleteProfiles(['a','b','c']),/1 из 3/);assert.deepEqual(f.calls,['a']);assert.deepEqual(f.config.profiles.map(p=>p.id),['b','c']);assert.equal(f.busy(),false);
});
test('single delete uses same cleanup; missing selection is no-op',async()=>{
 const f=fixture();await f.deleteProfile('b');assert.deepEqual(f.calls,['b']);assert.equal(f.dialogs[0].message,'Удалить «B»?');await f.deleteProfiles(['missing']);assert.equal(f.dialogs.length,1);
});
