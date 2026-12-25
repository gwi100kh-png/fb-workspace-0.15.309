import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {build} from 'esbuild';
const require=createRequire(import.meta.url),token='a'.repeat(43),origin='https://crm.example.com';
async function runtime(t,{keychain=true,matchingLaunch=true,directory}={}){
 const dir=directory||mkdtempSync(join(tmpdir(),'crm-electron-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 writeFileSync(join(dir,'crm-session.bin'),JSON.stringify({origin,token,user:{id:"employee",active:true,role:"employee"},launchId:matchingLaunch?"current":"old"}));
 const state={path:dir,revoked:false,offline:false,quit:0,requests:[],stops:0,timers:new Map(),beforeQuit:null,logins:0,remember:true,forgetBeforeSubmit:false,prefilled:null,submitted:null,now:Date.parse("2026-12-06T07:00:00Z")};
 const handlers=new Map();
 const electron={app:{getPath:()=>state.path,once:(event,fn)=>{if(event==='before-quit')state.beforeQuit=fn;},quit:()=>{state.quit++;}},safeStorage:{isEncryptionAvailable:()=>keychain,encryptString:s=>Buffer.from('test-encrypted:'+Buffer.from(s).toString('base64')),decryptString:b=>b.toString().startsWith('test-encrypted:')?Buffer.from(b.toString().slice(15),'base64').toString():b.toString()},dialog:{showMessageBox:async()=>{}},ipcMain:{handle:(name,fn)=>handlers.set(name,fn),removeHandler:name=>handlers.delete(name)},BrowserWindow:class{
 constructor(){state.logins++;this.webContents={mainFrame:{url:''},setWindowOpenHandler(){},on(){}};}
 on(){} close(){}
 async loadURL(url){
  this.webContents.mainFrame.url=url;const event={sender:this.webContents,senderFrame:this.webContents.mainFrame};
  assert.throws(()=>handlers.get('crm:remembered')({...event,sender:{}}),/Unauthorized/);
  assert.throws(()=>handlers.get('crm:remembered')({...event,senderFrame:{url:'https://evil.example'}}),/Unauthorized/);
  state.prefilled=await handlers.get('crm:remembered')(event);
  if(state.forgetBeforeSubmit)await handlers.get('crm:forget')(event);
  state.submitted={...(state.prefilled||{username:'alex',password:'example-password'}),remember:state.remember};
  const result=await handlers.get('crm:login')(event,state.submitted);if(result.error)throw Error(result.error);
 }
 }};
 const output=await build({entryPoints:[new URL('../src/crm-auth.ts',import.meta.url).pathname],bundle:true,format:'cjs',platform:'node',external:['electron'],write:false,define:{FBW_CRM_URL:JSON.stringify(origin)}});
 const module={exports:{}};
 runInNewContext(output.outputFiles[0].text,{module,exports:module.exports,require:n=>n==='electron'?electron:require(n),__dirname:dir,Buffer,URL,AbortSignal,console,process:{pid:process.pid,env:{FBW_CRM_LAUNCH_ID:'current'}},Date:class extends Date{constructor(...a){super(...(a.length?a:[state.now]));}},performance,setImmediate,setInterval:(fn,delay)=>{const entry={fn,unref(){}};state.timers.set(delay,entry);return entry;},clearInterval:entry=>{for(const [k,v] of state.timers)if(v===entry)state.timers.delete(k);},fetch:async(url,options)=>{
  state.requests.push({url,options});if(state.offline)throw Error('offline');return {ok:!state.revoked,status:state.revoked?401:200,json:async()=>state.revoked?{error:'Доступ заблокирован'}:{token,user:{id:'employee',active:true,deleted:false,role:'employee'},validForSeconds:60}};
 }});
 return {api:module.exports,state,dir};
}
test('worker inherits current launch offline without another login',async t=>{const {api,state}=await runtime(t);state.offline=true;await api.initializeCrmAccess(true,async()=>{});api.assertCrmAccess();assert.equal(state.logins,0);assert.equal(state.requests.length,0);});
test('worker rejects a previous launch session',async t=>{const {api}=await runtime(t,{matchingLaunch:false});await assert.rejects(api.initializeCrmAccess(true,async()=>{}));assert.throws(()=>api.assertCrmAccess());});
test('main requires credentials and checks once daily, retries offline without logout',async t=>{
 const {api,state,dir}=await runtime(t);await api.initializeCrmAccess(false,async()=>{state.stops++;assert.equal(state.quit,0);});assert.equal(state.logins,1);assert.ok(state.requests[0].url.endsWith('/login'));
 await state.timers.get(60000).fn();assert.equal(state.requests.length,1);
 state.now=Date.parse('2026-12-06T08:00:00Z');state.offline=true;await state.timers.get(60000).fn();await state.timers.get(1000).fn();api.assertCrmAccess();assert.equal(state.quit,0);
 state.offline=false;await state.timers.get(60000).fn();const count=state.requests.length;await state.timers.get(60000).fn();assert.equal(state.requests.length,count);
 state.now=Date.parse('2026-12-07T10:00:00Z');state.revoked=true;await state.timers.get(60000).fn();await state.timers.get(1000).fn();await new Promise(r=>setImmediate(r));assert.equal(state.stops,1);assert.equal(state.quit,1);assert.equal(existsSync(join(dir,'crm-session.bin')),false);
});
test('secure storage is required',async t=>{const {api}=await runtime(t,{keychain:false});await assert.rejects(api.initializeCrmAccess(false,async()=>{}),/Keychain/);});

test('remembered credentials survive restart, are encrypted and still require CRM login',async t=>{
 const first=await runtime(t);await first.api.initializeCrmAccess(false,async()=>{});first.state.beforeQuit();
 const file=join(first.dir,'crm-remembered-login.bin'),stored=readFileSync(file,'utf8');
 assert.ok(stored.startsWith('test-encrypted:'));assert.ok(!stored.includes('example-password'));
 const second=await runtime(t,{directory:first.dir});await second.api.initializeCrmAccess(false,async()=>{});
 assert.equal(second.state.prefilled.username,'alex');assert.equal(second.state.prefilled.password,'example-password');
 assert.equal(second.state.requests.length,1);assert.ok(second.state.requests[0].url.endsWith('/login'));
});
test('blocked employee cannot enter using remembered credentials',async t=>{
 const first=await runtime(t);await first.api.initializeCrmAccess(false,async()=>{});first.state.beforeQuit();
 const second=await runtime(t,{directory:first.dir});second.state.revoked=true;
 await assert.rejects(second.api.initializeCrmAccess(false,async()=>{}),/заблокирован/);assert.equal(second.state.prefilled.username,'alex');assert.throws(()=>second.api.assertCrmAccess());
});
test('offline startup is not authorized by stored credentials',async t=>{
 const first=await runtime(t);await first.api.initializeCrmAccess(false,async()=>{});first.state.beforeQuit();
 const second=await runtime(t,{directory:first.dir});second.state.offline=true;
 await assert.rejects(second.api.initializeCrmAccess(false,async()=>{}),/Не удалось войти/);assert.throws(()=>second.api.assertCrmAccess());
});
test('unchecking remember removes credentials even when subsequent login fails',async t=>{
 const first=await runtime(t);await first.api.initializeCrmAccess(false,async()=>{});first.state.beforeQuit();
 const second=await runtime(t,{directory:first.dir});second.state.remember=false;second.state.forgetBeforeSubmit=true;second.state.offline=true;
 await assert.rejects(second.api.initializeCrmAccess(false,async()=>{}));assert.equal(existsSync(join(first.dir,'crm-remembered-login.bin')),false);
});
test('another CRM origin and corrupt saved credentials are not prefilled',async t=>{
 for(const contents of [JSON.stringify({origin:'https://other.example',username:'alex',password:'example-password'}),'corrupt']){
  const r=await runtime(t);writeFileSync(join(r.dir,'crm-remembered-login.bin'),contents);
  await r.api.initializeCrmAccess(false,async()=>{});assert.equal(r.state.prefilled,null);
 }
});

test('successful login without remember leaves no saved password',async t=>{
 const r=await runtime(t);r.state.remember=false;await r.api.initializeCrmAccess(false,async()=>{});r.api.assertCrmAccess();
 assert.equal(existsSync(join(r.dir,'crm-remembered-login.bin')),false);
});

