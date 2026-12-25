import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
import {parseProxyLine} from '../src/proxy.mjs';
const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
function harness(config,speedJob=null,proxySpeeds=new Map()){
 const start=source.indexOf('function proxyPlan('),end=source.indexOf('function rememberProxy',start);
 const js=transformSync(source.slice(start,end),{loader:'ts'}).code;
 const plan=new Function('config','parseProxyLine','storedProxy','randomUUID',js+';return proxyPlan;')(config,parseProxyLine,p=>p,()=> 'new-id');
 const deletion=source.slice(source.indexOf(" if(action==='delete-proxy'||"),source.indexOf(" if(action==='save-proxies')"));
 let saves=0;
 return {plan,remove:id=>new Function('config','action','text','save','emit','speedJob','proxySpeeds',transformSync('async function execute(){'+deletion+'};return execute();',{loader:'ts'}).code)(config,'delete-proxy',id,()=>saves++,()=>{},speedJob,proxySpeeds),saves:()=>saves};
}
const saved=()=>({id:'p1',name:'Poland',proxy:{server:'http://example.test:8080',username:'u',passwordEncrypted:'cipher'}});
test('select existing proxy without name, preserve encrypted credentials and do not rename',()=>{
 const c={savedProxies:[saved()],profiles:[]};const h=harness(c);const p=h.plan({proxyChoice:'p1',proxyName:'stale'});
 assert.deepEqual(p.proxy,c.savedProxies[0].proxy);assert.equal(p.id,'p1');assert.equal(c.savedProxies[0].name,'Poland');assert.equal(p.preset,undefined);
});
test('no proxy and stale selection',()=>{const h=harness({savedProxies:[],profiles:[]});assert.deepEqual(h.plan({proxyChoice:''}),{});assert.throws(()=>h.plan({proxyChoice:'gone'}),/не найден/);});
test('delete unused proxy, persist result, reject missing id',async()=>{const c={savedProxies:[saved()],profiles:[]};const h=harness(c);await h.remove('p1');assert.equal(c.savedProxies.length,0);assert.equal(h.saves(),1);await assert.rejects(()=>h.remove('p1'),/не найден/);});
test('delete assigned proxy preserves current connection and prevents startup reimport',async()=>{const c={savedProxies:[saved()],profiles:[{proxyPresetId:'p1',proxy:saved().proxy}]};const h=harness(c);await h.remove('p1');assert.equal(c.savedProxies.length,0);assert.equal(c.profiles[0].proxyPresetId,'');assert.deepEqual(c.profiles[0].proxy,saved().proxy);
 const start=source.indexOf('function migrateProxyNames()'),end=source.indexOf('function ensureFingerprint',start);
 new Function('config','randomUUID',transformSync(source.slice(start,end),{loader:'ts'}).code+';migrateProxyNames();')(c,()=> 'new-id');
 assert.equal(c.savedProxies.length,0);
});
test('add named proxy and reject duplicate names',()=>{const h=harness({savedProxies:[saved()],profiles:[]});assert.throws(()=>h.plan({proxyChoice:'new',proxyText:'example.test:8080',proxyName:'poland'}),/занято/);const p=h.plan({proxyChoice:'new',proxyText:'example.test:8080:user:pass@New'});assert.equal(p.preset.name,'New');assert.equal(p.proxy.server,'http://example.test:8080');});

function addBatch(config,lines,protocol){
 const h=harness(config);
 const section=source.slice(source.indexOf(" if(action==='save-proxies')"),source.indexOf(" if(action==='save-proxy')"));
 return new Function('config','action','text','proxyPlan','save','emit',transformSync('function batch(){'+section+'}',{loader:'ts'}).code+';return batch();')(config,'save-proxies',JSON.stringify({lines,protocol}),h.plan,()=>{},()=>{});
}
test('batch saves ten named proxies',()=>{const c={savedProxies:[],profiles:[]};addBatch(c,Array.from({length:10},(_,i)=>`host.test:8080:u:p@Proxy ${i}`).join('\n'));assert.equal(c.savedProxies.length,10);assert.equal(c.savedProxies[9].name,'Proxy 9');});
test('batch rejects invalid line without partial writes',()=>{const c={savedProxies:[],profiles:[]};assert.throws(()=>addBatch(c,'host.test:8080:u:p@First\nbad'),/Строка 2/);assert.equal(c.savedProxies.length,0);});
test('batch rejects duplicate names and more than ten lines',()=>{const c={savedProxies:[],profiles:[]};assert.throws(()=>addBatch(c,'host.test:8080:u:p@Same\nhost.test:8080:u:p@same'),/Строка 2/);assert.equal(c.savedProxies.length,0);assert.throws(()=>addBatch(c,Array(11).fill('host.test:8080:u:p@A').join('\n')),/от 1 до 10/);});

test('selected protocol applies to every standard-format proxy and overrides pasted prefixes',()=>{
 for(const protocol of ['http','socks5']){
  const c={savedProxies:[],profiles:[]};
  addBatch(c,'host.test:8080:user:pass@One\nhttp://other.test:1080:user:pass@Two\nsocks5://third.test:1080:user:pass@Three',protocol);
  assert.equal(c.savedProxies.length,3);
  assert(c.savedProxies.every(p=>p.proxy.server.startsWith(protocol+'://')&&p.proxy.username==='user'&&p.proxy.password==='pass'));
 }
});
test('invalid protocol cannot write a batch',()=>{
 const c={savedProxies:[],profiles:[]};assert.throws(()=>addBatch(c,'host.test:8080:u:p@One','invalid'),/HTTP или SOCKS5/);assert.equal(c.savedProxies.length,0);
});

test('deleting a proxy cancels its speed test and clears its transient result',async()=>{
 const c={savedProxies:[saved()],profiles:[]},speeds=new Map([['p1',{status:'checking'}]]);let cancelled=0;
 await harness(c,{id:'p1',cancel:()=>cancelled++},speeds).remove('p1');
 assert.equal(cancelled,1);assert.equal(speeds.size,0);
});
