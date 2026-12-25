import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseConfig,repairConfig} from '../src/config-recovery.mjs';
import {validConfig} from '../src/policy.mjs';
const id='12345678-1234-1234-1234-123456789abc';
function oldConfig(){return {version:1,active:id,fast:true,sleepEnabled:false,savedProxies:[],extensionLibrary:[{path:'/external/do-not-delete'}],profiles:[{id,name:'Existing',proxyPresetId:'',proxy:{server:'http://example.com:8080',username:'u',passwordEncrypted:'cipher'},extensions:[{path:'/external/do-not-delete'}],accountData:'existing data',geo:'PL',note:'retain'}]};}
test('normal loading drops only extension metadata from old settings',()=>{
 const original=oldConfig();const result=parseConfig(Buffer.from(JSON.stringify(original)),validConfig);
 const expected=structuredClone(original);delete expected.extensionLibrary;delete expected.profiles[0].extensions;
 assert.deepEqual(result,expected);assert.ok(original.profiles[0].extensions);
});
test('repair cannot restore removed extension metadata',()=>{
 const result=repairConfig(Buffer.from(JSON.stringify(oldConfig())));
 assert.equal('extensionLibrary' in result,false);assert.equal('extensions' in result.profiles[0],false);
 assert.equal(result.profiles[0].proxy.passwordEncrypted,'cipher');assert.equal(result.profiles[0].accountData,'existing data');
});
test('invalid non-extension settings are still rejected',()=>{
 const value=oldConfig();value.profiles[0].proxy.server='bad://server';
 assert.throws(()=>parseConfig(Buffer.from(JSON.stringify(value)),validConfig));
});
