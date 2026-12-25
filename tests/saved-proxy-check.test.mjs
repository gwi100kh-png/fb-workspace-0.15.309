import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
import {createWorkLimiter} from '../src/session-work.mjs';
import {proxyAuthMatches} from '../src/proxy.mjs';
const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
const code=transformSync(source.slice(source.indexOf('const savedProxyChecks='),source.indexOf('function resetProxyCheck(')),{loader:'ts'}).code;
function harness(count=1){
 const pending=[],sessions=[],options=[];let closes=0;
 const config={savedProxies:Array.from({length:count},(_,i)=>({id:'p'+i,proxy:{server:'http://host'+i+':8080',username:'u',passwordEncrypted:'cipher'}}))};
 const session={fromPartition:(name)=>{sessions.push(name);return {name,closeAllConnections:async()=>{},clearAuthCache:async()=>{},setProxy:async()=>{}};}};
 const socksBridges={options:async(id,proxy,password)=>{assert.equal(password,'secret');options.push({id,proxy});return {};},close:async()=>{closes++;}};
 const lookupExit=(ses,auth)=>{const proxy=options.findLast(x=>x.id===ses.name).proxy;assert.deepEqual(auth({isProxy:true,host:new URL(proxy.server).hostname,port:8080}),['u','secret']);assert.equal(auth({isProxy:false,host:'other',port:8080}),undefined);let resolve,reject;const result=new Promise((a,b)=>{resolve=a;reject=b;});pending.push({resolve,reject});return {result,cancel:()=>reject(Error('Отмена'))};};
 const api=new Function('createWorkLimiter','config','emit','session','safeStorage','Buffer','socksBridges','lookupExit','proxyAuthMatches',code+';return {checkSavedProxy,savedProxyChecks,savedProxyCheckSlots};')(createWorkLimiter,config,()=>{},session,{decryptString:()=> 'secret'},Buffer,socksBridges,lookupExit,proxyAuthMatches);
 return {...api,config,pending,sessions,closes:()=>closes};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('library checks queue at most three, deduplicate, report success and use separate reusable sessions',async()=>{
 const h=harness(5);const jobs=h.config.savedProxies.map(p=>h.checkSavedProxy(p.id));await h.checkSavedProxy('p0');await tick();
 assert.equal(h.pending.length,3);assert.equal(h.savedProxyChecks.get('p4').status,'checking');
 h.pending[0].resolve({ip:'203.0.113.1',country:'US'});await tick();assert.equal(h.pending.length,4);
 for(const item of h.pending.slice(1))item.resolve({ip:'203.0.113.2',country:'GB'});await tick();
 assert.equal(h.pending.length,5);h.pending[4].resolve({ip:'203.0.113.3',country:'US'});await Promise.all(jobs);
 assert([...h.savedProxyChecks.values()].every(x=>x.status==='ok'&&x.checkedAt));assert.equal(h.savedProxyCheckSlots.length,3);assert.equal(h.closes(),5);
 assert(h.sessions.every(x=>x.startsWith('proxy-library-check-')&&!x.startsWith('persist:')));assert.equal(new Set(h.sessions).size,3);
});
test('failed checks show reason, release resources and can retry; deleted proxy does not get a result',async()=>{
 const h=harness();let job=h.checkSavedProxy('p0');await tick();h.pending[0].reject(Error('Нет ответа за 15 секунд.'));await job;
 assert.equal(h.savedProxyChecks.get('p0').status,'error');assert.match(h.savedProxyChecks.get('p0').message,/15 секунд/);assert.equal(h.closes(),1);
 job=h.checkSavedProxy('p0');await tick();h.config.savedProxies=[];h.pending[1].resolve({ip:'203.0.113.1',country:'US'});await job;
 assert.equal(h.savedProxyChecks.has('p0'),false);assert.equal(h.savedProxyCheckSlots.length,3);
});
