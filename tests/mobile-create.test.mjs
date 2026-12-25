import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
const compile=(code,names,values)=>new Function(...names,transformSync(code,{loader:'ts'}).code)(...values);
test('creation installs cookies before first mobile tab, for every account in a batch; default remains desktop',async()=>{
 const config={profiles:[]},tabs=new Map(),selectedTabs=new Map(),mobileTabs=new Set(),events=[];let next=0;
 const names=['config','profileFields','proxyPlan','parseFacebookCookies','buildFingerprint','getDefaultPreset','randomUUID','nextProfileOrder','emit','installCookiesInNewSession','session','rememberProxy','switchTo','tabs','selectedTabs','mobileTabs','HOME','save'];
 const values=[config,d=>({name:d.name}),()=>({}),s=>s?[{name:'c_user'}]:[],()=>({}),()=>({id:'default'}),()=>String(++next),()=>next,()=>{},async()=>events.push('cookies'),{fromPartition:()=>({})},()=>{},id=>events.push(tabs.get(id)?.[0]?.mobile?'mobile':'desktop'),tabs,selectedTabs,mobileTabs,'https://www.facebook.com/',()=>events.push('save')];
 const part=source.slice(source.indexOf(" if(action==='create'){"),source.indexOf(" if(action==='add'){"));
 const run=compile('let deleting=false;return async function(action,text){'+part+'}',names,values);
 for(let i=0;i<2;i++)await run('create',JSON.stringify({name:'Mobile',mobileOnCreate:true,cookiesText:'cookies'}));
 await run('create',JSON.stringify({name:'Desktop',cookiesText:'cookies'}));
 assert.deepEqual(events,['cookies','mobile','save','cookies','mobile','save','cookies','desktop','save']);assert.equal(mobileTabs.size,2);assert.equal(config.profiles.length,3);
 await run('create',JSON.stringify({name:'Password only',mobileOnCreate:true,login:'example',password:'example'}));assert.deepEqual(events.slice(-2),['mobile','save']);assert.equal(config.profiles.at(-1).login,'example');
});
test('first load waits for session and mobile setup, including a restored tab',async()=>{
 const events=[],views=new Map(),mobileTabs=new Set();let finishMobile;
 const wc={id:1,setZoomMode(){},on(){},isDestroyed:()=>false,loadURL:async()=>events.push('load')};
 const names=['win','views','mobileTabs','session','installPermissions','WebContentsView','secure','prepareSession','applyMobile','emit','layout'];
 const values=[{contentView:{addChildView(){}}},views,mobileTabs,{fromPartition:()=>({})},()=>{},class{webContents=wc;},()=>{},async()=>events.push('session'),async()=>{events.push('mobile');await new Promise(r=>finishMobile=r);},()=>{},()=>{}];
 const open=compile(source.slice(source.indexOf('function openTab('),source.indexOf('function selectTab('))+';return openTab;',names,values);
 open('p',{id:'tab',url:'https://www.facebook.com/',mobile:true});await new Promise(r=>setImmediate(r));assert.deepEqual(events,['session','mobile']);assert.ok(mobileTabs.has('tab'));
 finishMobile();await new Promise(r=>setImmediate(r));assert.deepEqual(events,['session','mobile','load']);
 events.length=0;open('p',{id:'desktop',url:'https://www.facebook.com/'});await new Promise(r=>setImmediate(r));assert.deepEqual(events,['session','load']);
});
test('mobile startup uses UA without touching debugger, focus or native device metrics',async()=>{
 const calls=[];const wc={isDestroyed:()=>false,setUserAgent:ua=>calls.push(ua),session:{getUserAgent:()=> 'desktop'},get debugger(){throw Error('native debugger must not be used');},focus(){throw Error('focus before load');}};
 const apply=compile(source.slice(source.indexOf('async function applyMobile('),source.indexOf('function injectIphone('))+';return applyMobile;',['IPHONE_UA'],['mobile']);
 await apply(wc,true);await apply(wc,false);assert.deepEqual(calls,['mobile','desktop']);
 wc.isDestroyed=()=>true;await apply(wc,true);assert.equal(calls.length,2);
 const layout=source.slice(source.indexOf('function layout('),source.indexOf('function secure('));assert.ok(!layout.includes('applyMobile('));assert.ok(!source.includes('Emulation.setDeviceMetricsOverride'));
});
test('safe start skips background preparation and automatic profile opening',()=>{
 assert.ok(source.includes("process.argv.includes('--safe-start')"));
 assert.ok(source.includes('if(config.active&&!safeStart)switchTo(config.active);else emit();'));
 assert.ok(!source.includes('for(const p of config.profiles)void prepareSession(p.id)'));
});
