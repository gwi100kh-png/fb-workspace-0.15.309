import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
const code=transformSync(source.slice(source.indexOf('type ProxySpeed='),source.indexOf('function resetProxyCheck(')),{loader:'ts'}).code;
function setup(fail=false){
 const events=[];let complete,reject,tests=0;
 const ses={closeAllConnections:async()=>events.push('close'),clearAuthCache:async()=>events.push('auth-clear'),setProxy:async()=>{if(fail)throw Error('setup');}};
 const dependencies={stopSavedProxyChecks:false,config:{savedProxies:[{id:'p',proxy:{server:'http://proxy:80'}}]},session:{fromPartition:(id)=>{events.push(id);return ses;}},emit(){},safeStorage:{},socksBridges:{options:async()=>({}),close:async id=>events.push('bridge-close:'+id)},net:{},proxyAuthMatches:()=>false,measureProxySpeed:()=>{tests++;return {result:new Promise((a,b)=>{complete=a;reject=b;}),cancel:()=>reject(Error('stopped'))};}};
 const api=new Function(...Object.keys(dependencies),code+';return {run:checkProxySpeed,results:proxySpeeds,cancel:()=>speedJob?.cancel()};')(...Object.values(dependencies));
 return {api,events,get tests(){return tests;},complete:()=>complete({mbps:10,bytes:100}),tick:()=>new Promise(r=>setImmediate(r))};
}
test('speed test uses one isolated session, ignores concurrent starts and closes all resources',async()=>{
 const h=setup();const run=h.api.run('p');await h.tick();await h.api.run('p');assert.equal(h.tests,1);
 h.complete();await run;assert.equal(h.api.results.get('p').status,'ok');
 assert.deepEqual(h.events,['proxy-library-speed','close','auth-clear','close','auth-clear','bridge-close:proxy-library-speed']);
});
test('cancel and setup failure both clean up temporary connections',async()=>{
 for(const fail of [false,true]){
  const h=setup(fail);const run=h.api.run('p');if(!fail){await h.tick();h.api.cancel();}await run;
  assert.equal(h.api.results.get('p').status,'error');assert.equal(h.events.at(-1),'bridge-close:proxy-library-speed');
 }
});
