import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {transformSync} from 'esbuild';import {createWorkLimiter} from '../src/session-work.mjs';
test('actual prepareSession caches success, shares concurrent attempt, evicts failure and retries',async()=>{
 const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');const code=source.slice(source.indexOf('function prepareSession('),source.indexOf('async function changeProfile('));
 const ready=new Map(),blocked=new Set(),errors=new Map();let attempts=0;
 const ses={webRequest:{onBeforeRequest(){},onBeforeSendHeaders(){}},closeAllConnections:async()=>{},clearAuthCache:async()=>{},setProxy:async()=>{},setUserAgent(){},setWebRTCIPHandlingPolicy(){}};
 const names=['proxyReady','session','blocked','tabs','views','isFacebookPost','blockFastRequest','config','sessionWork','clearProfileResourceCache','sessionKeeper','socksBridges','ensureFingerprint','nativeChrome','clientHintHeaders','isMobileContents','IPHONE_UA','installPermissions','networkErrors'];
 const values=[ready,{fromPartition:()=>ses},blocked,new Map(),new Map(),()=>false,()=>false,{profiles:[{id:'p'}]},createWorkLimiter(3),async()=>{if(++attempts===1)throw Error('Transient failure');return [];},{start:async()=>{}},{options:async()=>({})},()=>null,()=>({userAgent:'test'}),()=>({}),()=>false,'test',()=>{},errors];
 const prepare=new Function(...names,transformSync(code+';return prepareSession;',{loader:'ts'}).code)(...values);
 const first=prepare('p');assert.equal(prepare('p'),first);await assert.rejects(first);assert.equal(ready.has('p'),false);assert.equal(blocked.has('p'),true);
 await prepare('p');assert.equal(attempts,2);assert.equal(blocked.has('p'),false);assert.equal(errors.has('p'),false);await prepare('p');assert.equal(attempts,2);
});
