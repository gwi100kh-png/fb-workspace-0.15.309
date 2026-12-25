import {readFileSync as read} from 'node:fs';
import {test} from 'node:test';
import {transformSync} from 'esbuild';
import {compileFunction} from 'node:vm';
import {randomUUID} from 'node:crypto';
import {EventEmitter} from 'node:events';
import assert from 'node:assert/strict';
import {bulkProxyPlans} from '../src/bulk-proxy-plans.mjs';
import {validConfig,parseLinkList,webURL} from '../src/policy.mjs';
import {requireTargets,checkedGeo,batchNames} from '../src/profile-guards.mjs';
import {confirmStops,stopAutomations} from '../src/stop-automations.mjs';
// Exercise the real handlers in isolation. No Electron, real windows, account files or network.
const main=read(new URL('../src/main.ts',import.meta.url),'utf8');
function section(a,b){const start=main.indexOf(a);const end=main.indexOf(b,start);assert.ok(start>0&&end>start,'missing '+a+' '+b);return main.slice(start,end);}
const noop=()=>{};
function setup(){
 const profiles=Array.from({length:1150},(_,i)=>({id:randomUUID(),name:'Тест '+(i+1),geo:'US'}));
 const config={version:1,profiles,active:profiles[0].id};
 return {config,emit:noop,requireTargets,parseLinkList,webURL,bulkProxyPlans,batchNames,checkedGeo,randomUUID,save:()=>assert.ok(validConfig(config)),scheduleSave:noop,tabs:new Map(),selectedTabs:new Map(),views:new Map(),errors:new Map(),mobileTabs:new Set(),crashedTabs:new Set(),geoRunner:{jobs:new Map()},deleting:false,win:{},layout:noop,openTab:noop};
}
function handler(scope,fields,actions,result='command'){
 const src=fields+'\nasync function command(action,text){'+actions+'\n}\nreturn '+result;
 return compileFunction(transformSync(src,{loader:'ts',target:'es2022'}).code,Object.keys(scope))(...Object.values(scope));
}
test('real command blocks empty list, asks before large action, cancels cleanly',async()=>{
 const env=setup();const calls=[],prompts=[];
 const command=handler({...env,dialog:{showMessageBox:async(_w,d)=>{prompts.push(d);return {response:0};}},newTab:id=>calls.push(id),scheduleSleep:noop},'',section("if(action==='tabs-open'||","if(action==='tabs-close-others-visible'"));
 const open=ids=>command('tabs-open-all',JSON.stringify({profileId:env.config.active,links:'https://example.invalid/',ids}));
 await assert.rejects(open([]),/профилей/);
 await open(env.config.profiles.map(p=>p.id));
 assert.equal(prompts.length,1);assert.match(prompts[0].message,/1150/);assert.deepEqual(calls,[]);
 const ids=env.config.profiles.slice(0,3).reverse().map(p=>p.id);await open(ids);assert.deepEqual(calls,ids);
});
test('real command checks all names and geographic codes before any mutation, supports undo',async()=>{
 const env=setup();const before=structuredClone(env.config);const ids=[8,2,6].map(i=>before.profiles[i-1].id);
 const command=handler(env,section('const profileHistory:string[]','const nameStatus='),section("if(action==='undo-profiles')","if(action==='cookies-add')"));
 const edit=(name,geo)=>command('bulk-edit',JSON.stringify({ids,name,geo}));
 await assert.rejects(edit('Поз. 1','U'));await assert.rejects(edit('A'.repeat(60),'DE'));assert.deepEqual(env.config,before);
 await edit('Поз. 1','de');
 const target=()=>ids.map(id=>env.config.profiles.find(p=>p.id===id));
 assert.deepEqual(target().map(p=>p.name),['Поз. 1','Поз. 2','Поз. 3']);
 assert.ok(target().every(p=>p.geo==='DE'));
 await command('undo-profiles','');assert.ok(target().every(p=>p.geo==='US'));
 assert.deepEqual(target().map(p=>p.name),['Тест 8','Тест 2','Тест 6']);
});
test('group close respects unsaved pages, preserves pins and restores by owner in original order',async()=>{
 const env=setup();const owners=env.config.profiles.slice(0,2).map(p=>p.id);
 const [one,two]=owners;
 const make=(i,extra={})=>({id:randomUUID(),url:'https://example.invalid/'+i,title:String(i),...extra});
 for(const owner of owners){
  const list=[make(1),make(2),make(3,{pinned:true}),make(4,{mobile:true}),make(5)];
  env.tabs.set(owner,list);env.selectedTabs.set(owner,list[4].id);
 }
 const protectedId=env.tabs.get(one)[1].id;const wc=new EventEmitter();
 wc.close=({waitForBeforeUnload})=>{assert.equal(waitForBeforeUnload,true);wc.emit('will-prevent-unload');};
 env.views.set(protectedId,{webContents:wc});
 let response=0,refresh=0;
 const command=handler({...env,emit:()=>refresh++,dialog:{showMessageBox:async()=>({response})},selectTab:id=>env.selectedTabs.set(env.config.active,id)},section('type ClosedGroup=','const tabs=new Map')+section('let pendingTabRefresh','function switchTo('),section("if(action==='tabs-close-others-visible'","if(action==='mail-open')")+section("if(action==='tab-restore')","if(action==='quick-open')"));
 const close=()=>command('tabs-close-others-visible',JSON.stringify(owners));
 const titles=owner=>env.tabs.get(owner).map(t=>t.title).join(',');
 await close();assert.equal(titles(one),'1,2,3,4,5');
 response=1;await close();
 assert.equal(refresh,1);assert.equal(titles(one),'1,2,3');assert.equal(titles(two),'1,3');
 assert.equal(wc.listenerCount('destroyed'),0);
 await command('tab-restore','');assert.equal(titles(one),'1,2,3,4,5');assert.equal(titles(two),'1,3');assert.ok(env.tabs.get(one)[3].mobile);
 env.config.active=two;await command('tab-restore','');assert.equal(titles(two),'1,2,3,4,5');
 await assert.rejects(command('tab-restore',''),/Нет закрытых/);
});
test('temporary bad navigation cannot break profile saving or replace good tab URL',()=>{
 const env=setup();const p=env.config.profiles[0],id=randomUUID();p.tabs=[{id,url:'https://example.invalid/',title:'original'}];p.selectedTab=id;
 env.tabs.set(p.id,[{id,url:'https://example.invalid/'+'0'.repeat(9000),title:'x'}]);
 const snapshot=handler(env,section('function configSnapshot()','function save()'),'','configSnapshot');
 assert.ok(validConfig(snapshot()));assert.equal(p.tabs[0].title,'original');
});
test('first write failure rolls back the row, window failure after successful save never queues a duplicate',async()=>{
 const env=setup();const warnings=[];let fail=true;
 const command=handler({...env,creationWarnings:warnings,MAX_PROFILES:2000,profileFields:d=>({name:d.name,fingerprint:{}}),proxyPlan:()=>({}),nextProfileOrder:()=>1,session:{fromPartition:noop},cookiesForNewProfile:noop,parseFacebookData:()=>({}),switchTo:()=>{throw Error('window');},save:()=>{if(fail)throw Error('disk');}},'',section("if(action==='create')","if(action==='add')"));
 const add=()=>command('create',JSON.stringify({name:'Тестовый пример'}));
 await assert.rejects(add(),/disk/);assert.equal(env.config.profiles.length,1150);
 fail=false;assert.equal(await add(),env.config.profiles.at(-1).id);assert.equal(env.config.profiles.length,1151);
 assert.equal(warnings.length,1);
});
test('failed delivery returns false and names the missing window',async()=>{
 const env=setup();const noopRunner={jobs:new Map(),stop:noop};const {command,message}=handler({...env,confirmStops,stopAutomations,farmWorkerGroup:{active:true,workers:[{id:2}]},farmWorkerSend:()=>{throw Error('offline');},outlookStop:noop,fbLoginStop:noop,twoFaStop:noop,farmQueue:{stop:noop,running:()=>false},setupRunner:noopRunner,photoRunner:noopRunner,bmRunner:noopRunner,fpRunner:noopRunner,proRunner:noopRunner,bmCheckRunner:noopRunner,nameJobs:new Map(),stopName:noop},'let automationEpoch=0,automationStopMessage,inoteBusy,rentryBusy,inoteController,rentryController;',section("if(action==='automations-stop-all')","const commandEpoch="),'{command,message:()=>automationStopMessage}');
 assert.equal(await command('automations-stop-all',''),false);
 assert.match(message(),/Нет подтверждения.*2/);
});
test('1150 progress events send only start and end full states with separate progress messages',async()=>{
 let time=0,count=0;const messages=[];const runner={running:()=>false};
 const env=setup();
 const {command,message}=handler({...env,fbLoginJob:null,outlookJob:null,twoFaJob:null,setupRunner:{snapshot:()=>({})},nameJobs:new Map(),fpRunner:runner,proRunner:runner,bmRunner:runner,join:noop,app:{getPath:noop},performance:{now:()=>time},emit:()=>count++,win:{isDestroyed:()=>false,webContents:{send:(event,msg)=>messages.push([event,msg])}},clearVerifiedProfileCaches:async(ids,_a,_b,progress)=>{for(let i=0;i<=ids.length;i++){progress(i,ids.length);time+=3;}return {byCategory:{},freed:0,remaining:0,completed:ids.length,failed:[]};}},'let cacheCleanupMessage;',section("if(action==='cache-clear-all')","if(action==='profiles-export'||"),'{command,message:()=>cacheCleanupMessage}');
 await command('cache-clear-all','');assert.equal(count,2);assert.match(message(),/1150/);assert.ok(messages.length>0&&messages.length<=18);
});
test('profile summaries omit private values, inactive account data and encrypted proxy values',()=>{
 const env=setup();
 const project=handler({...env,proxyChecks:new Map()},section('function profileForDisplay(','function state():State'),'','profileForDisplay');
 const sample={...env.config.profiles[0],login:'demo',password:'demo',twoFactorSecretEncrypted:'demo',accountData:'local example',proxy:{server:'example.invalid',username:'',passwordEncrypted:'demo'}};
 const shown=project(sample);
 assert.equal(shown.accountData,sample.accountData);
 assert.ok(!JSON.stringify(shown).includes('demo'));
 env.config.active=env.config.profiles[1].id;
 assert.ok(!Object.hasOwn(project(sample),'accountData'));
 assert.equal(sample.accountData,'local example');
});
test('clipboard timeout respects async reads and never clears newer user content',async()=>{
 let content='',timer,resolveRead;
 const clipboard={writeText:v=>{content=v;},readText:async()=>content,clear:()=>{content='';}};
 const copy=handler({clipboard,setTimeout:(fn,delay)=>{assert.equal(delay,60000);timer=fn;}},
  section('let clipToken=0;','const safeStart='),'','copySensitive');
 copy('demo one');await timer();assert.equal(content,'');
 copy('demo two');content='other text';await timer();assert.equal(content,'other text');
 clipboard.readText=()=>new Promise(resolve=>{resolveRead=resolve;});
 copy('demo three');const pending=timer();copy('demo four');resolveRead('demo three');await pending;
 assert.equal(content,'demo four');
 clipboard.readText=async()=>{throw Error('denied');};
 await timer();assert.equal(content,'demo four');
});
