import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
const part=source.slice(source.indexOf(" if(action==='bulk-edit'){"),source.indexOf(" if(action==='edit'){"));
const js=transformSync('async function execute(action,text){'+part+'}',{loader:'ts'}).code;
function fixture(){
 const old={server:'http://old:80'},next={server:'http://next:80'};
 const config={profiles:[{id:'a',proxy:old,proxyPresetId:'old',fingerprint:{id:'keep'}},{id:'b',proxy:old,proxyPresetId:'old'}]};
 const calls=[];
 const run=new Function('config','snapshotProfiles','proxyPlan','changeProfile','rememberProxy','save','emit',js+';return execute;')(config,()=>{},d=>{if(d.proxyChoice!=='new')throw Error('missing');return {proxy:next,id:'new'};},async(p,fields,proxy)=>{calls.push(p.id);Object.assign(p,fields,{proxy});},(plan,p)=>{p.proxyPresetId=plan.id;},()=>{},()=>{});
 return {config,calls,run:data=>run('bulk-edit',JSON.stringify({ids:['a','b'],...data}))};
}
test('bulk proxy change applies connection and preset to each selected profile',async()=>{const f=fixture();await f.run({proxyChoice:'new'});assert.deepEqual(f.calls,['a','b']);assert.ok(f.config.profiles.every(p=>p.proxyPresetId==='new'&&p.proxy.server==='http://next:80'));assert.deepEqual(f.config.profiles[0].fingerprint,{id:'keep'});});
test('remove proxy updates connections and clears preset',async()=>{const f=fixture();await f.run({proxyChoice:'none'});assert.deepEqual(f.calls,['a','b']);assert.ok(f.config.profiles.every(p=>p.proxy===undefined&&p.proxyPresetId===undefined));});
test('unchanged proxy does not reconnect; invalid preset is rejected before mutation',async()=>{const f=fixture();await f.run({proxyChoice:'',name:'TEST'});assert.deepEqual(f.calls,[]);assert.equal(f.config.profiles[0].name,'TEST 1');await assert.rejects(f.run({proxyChoice:'missing'}));assert.ok(f.config.profiles.every(p=>p.proxyPresetId==='old'));});
