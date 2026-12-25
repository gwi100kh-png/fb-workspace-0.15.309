import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';

test('profile lifecycle: sleep, wake, cancel, scoped deletion, failure recovery and empty restart',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'fb-lifecycle-'));
 const sessions=new Map(),handlers=new Map(),timers=new Map();
 let window,answer=0,fail=false,nextTimer=0;
 const cleared=[],createdViews=[],proxyCalls=[],checkRequests=[];let proxyFail=false,geoFail=false,cookieFail=false;const cookieWrites=[],cookieCleanups=[],loadSnapshots=[];
 const getSession=id=>{if(!sessions.has(id))sessions.set(id,{extensions:{getExtension:()=>null,getAllExtensions:()=>[],removeExtension(){}},webRequest:{onBeforeRequest(fn){this.gate=fn;}},setProxy:async options=>{proxyCalls.push({id,options});if(proxyFail)throw Error('proxy setup');},flushStorageData(){},setPermissionRequestHandler(){},setPermissionCheckHandler(){},closeAllConnections:async()=>{},clearData:async()=>{if(fail)throw Error('disk');cleared.push(id);},clearCache:async()=>{},clearAuthCache:async()=>{},clearCodeCaches:async()=>{},clearStorageData:async options=>{cookieCleanups.push({id,options});},cookies:{on(){},removeListener(){},get:async()=>[],set:async cookie=>{if(cookieFail&&cookie.name==='second')throw Error('SECRET_TEST_BACKEND');cookieWrites.push({id,cookie});},flushStore:async()=>{}}});return sessions.get(id);};
 class WC extends EventEmitter{
  constructor(ses){super();this.session=ses;this.url='';this.dead=false;this.navigationHistory={canGoBack:()=>false,canGoForward:()=>false};this.mainFrame={url:''};}
  send(_event,state){this.state=state;} getURL(){return this.url;}isLoading(){return false;}setWindowOpenHandler(fn){this.openHandler=fn;}focus(){}setZoomMode(mode){this.zoomMode=mode;}setZoomFactor(value){this.zoom=value;}
  async loadURL(url){if(this.session.webRequest.gate){let result;this.session.webRequest.gate({},v=>{result=v;});assert.equal(result.cancel,false,'navigation waits for proxy configuration');}loadSnapshots.push({session:this.session,cookies:[...cookieWrites]});this.url=url;}close(){if(this.preventClose){this.emit('will-prevent-unload');return;}this.dead=true;this.emit('destroyed');}
 }
 class BW extends EventEmitter{
  constructor(){super();window=this;this.webContents=new WC(getSession('shell'));this.contentView={addChildView(){},removeChildView(){}};}
  getContentSize(){return [1200,800];}isDestroyed(){return false;}async loadFile(){this.webContents.mainFrame.url=pathToFileURL(join(dir,'index.html')).href;}
 }
 class View{constructor(opts){this.webContents=new WC(opts.webPreferences.session);createdViews.push(this);}setBounds(){}setVisible(value){this.visible=value;}}
 const app=new EventEmitter();Object.assign(app,{requestSingleInstanceLock:()=>true,whenReady:async()=>{},getPath:()=>dir,quit(){}});
 globalThis.__fbMock={net:{request(options){
  checkRequests.push(options);const request=new EventEmitter();request.setHeader=()=>{};request.abort=()=>{request.aborted=true;};
  request.end=()=>queueMicrotask(()=>{if(request.aborted)return;const response=new EventEmitter();response.statusCode=geoFail?429:200;request.emit('response',response);if(!request.aborted){response.emit('data',Buffer.from(JSON.stringify({success:true,ip:'203.0.113.1',country_code:'AU'})));response.emit('end');}});
  return request;
 }},safeStorage:{isEncryptionAvailable:()=>true,getSelectedStorageBackend:()=> 'gnome_libsecret',encryptString:s=>Buffer.from('encrypted:'+s),decryptString:b=>b.toString().slice(10)},app,BrowserWindow:BW,WebContentsView:View,session:{fromPartition:getSession},ipcMain:{handle:(key,fn)=>handlers.set(key,fn)},Menu:{buildFromTemplate:x=>x,setApplicationMenu(){}},dialog:{showMessageBox:async()=>({response:answer}),showErrorBox:(_title,msg)=>{throw Error(msg);}}};
 globalThis.__fbTimer={set:(fn)=>{const id=++nextTimer;timers.set(id,fn);return id;},clear:id=>timers.delete(id)};
 try{
  const output=join(dir,'main.cjs');
  await build({entryPoints:['src/main.ts'],bundle:true,platform:'node',format:'cjs',outfile:output,banner:{js:'const setTimeout=globalThis.__fbTimer.set; const clearTimeout=globalThis.__fbTimer.clear;'},plugins:[{name:'mock-electron',setup(b){b.onResolve({filter:/^electron$/},()=>({path:'electron',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'module.exports=globalThis.__fbMock;',loader:'js'}));}}]});
  createRequire(import.meta.url)(output);await new Promise(resolve=>setImmediate(resolve));
  const event=()=>({sender:window.webContents,senderFrame:window.webContents.mainFrame});
  const state=()=>handlers.get('state')(event());
  const command=(a,v)=>handlers.get('command')(event(),a,v);
  const [a,b]=state().profiles.map(p=>p.id);
  assert.deepEqual(state().awake,[a]);
  assert.equal('extensionLibrary' in state(),false);
  assert.equal('extensions' in state(),false);
  assert.equal(createdViews[0].visible,true);
  const firstTab=state().activeTab;
  await command('tab-new');const secondTab=state().activeTab;
  assert.equal(state().tabs.length,2);assert.notEqual(firstTab,secondTab);
  const savedTabs=JSON.parse(readFileSync(join(dir,'profiles.json'),'utf8')).profiles[0];assert.equal(savedTabs.tabs.length,2);assert.equal(savedTabs.selectedTab,secondTab);
  assert.equal(createdViews[0].webContents.session,createdViews[1].webContents.session,'tabs in a profile share one session');
  await command('tab-select',firstTab);assert.equal(state().activeTab,firstTab);
  await command('switch',b);assert.equal(state().tabs.length,1);
  assert.notEqual(createdViews[0].webContents.session,createdViews[2].webContents.session,'profiles remain isolated');
  await command('tab-close',firstTab);assert.equal(state().tabs.length,1,'cannot close another profile tab');
  await command('switch',a);assert.equal(state().tabs.length,2);assert.equal(state().activeTab,firstTab);
  const source=createdViews[0].webContents;
  assert.deepEqual(source.openHandler({url:'https://www.facebook.com/groups/',disposition:'background-tab'}),{action:'deny'});
  assert.equal(state().tabs.length,3);assert.equal(state().activeTab,firstTab);
  assert.equal(state().tabs[2].url,'https://www.facebook.com/groups/');
  await command('tab-close',state().tabs[2].id);
  await command('tab-close',secondTab);assert.equal(state().tabs.length,1);
  await command('tab-close',firstTab);assert.equal(state().tabs.length,1,'last closed tab replaced with home');
  assert.notEqual(state().activeTab,firstTab);

  const retained=state().tabs[0].id;
  await assert.rejects(()=>command('tabs-open',JSON.stringify({profileId:b,links:'https://example.org/'})),/Профиль изменился/);
  await assert.rejects(()=>command('tabs-open',JSON.stringify({profileId:a,links:'https://example.org/\nfile:///tmp/private'})),/Строка 2/);
  assert.equal(state().tabs.length,1,'invalid batch creates no partial tabs');
  await command('tabs-open',JSON.stringify({profileId:a,links:' https://example.org/one \r\n\r\nhttps://example.org/two'}));
  assert.equal(state().tabs.length,3);assert.equal(state().activeTab,retained,'bulk opening keeps current tab');
  assert.deepEqual(state().tabs.slice(1).map(t=>t.url),['https://example.org/one','https://example.org/two']);
  const protectedView=createdViews.at(-1).webContents;protectedView.preventClose=true;
  await command('tab-select',state().tabs.at(-1).id);
  await command('tabs-close-others',a);
  assert.equal(state().activeTab,retained);assert.equal(state().tabs.length,2,'unsaved page can prevent closing');
  protectedView.preventClose=false;
  await command('tabs-close-others',a);
  assert.deepEqual(state().tabs.map(t=>t.id),[retained]);
  await command('switch',b);assert.equal(state().tabs.length,1,'other profile untouched');
  await command('switch',a);

  const beforeAll=JSON.parse(readFileSync(join(dir,'profiles.json'),'utf8')).profiles;
  await assert.rejects(()=>command('tabs-open-all',JSON.stringify({profileId:b,links:'https://example.org/'})),/Профиль изменился/);
  await assert.rejects(()=>command('tabs-open-all',JSON.stringify({profileId:a,links:'https://example.org/ok\nfile:///tmp/private'})),/Строка 2/);
  assert.deepEqual(JSON.parse(readFileSync(join(dir,'profiles.json'),'utf8')).profiles,beforeAll,'invalid batch leaves every profile untouched');
  const viewStart=createdViews.length;
  await command('tabs-open-all',JSON.stringify({profileId:a,links:'https://example.org/all-one\nhttps://example.org/all-two'}));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(state().active,a);assert.equal(state().activeTab,retained);
  const afterAll=JSON.parse(readFileSync(join(dir,'profiles.json'),'utf8')).profiles;
  for(const old of beforeAll){
   const changed=afterAll.find(p=>p.id===old.id);
   assert.deepEqual(changed.tabs.slice(0,old.tabs.length),old.tabs,'existing tabs retained');
   assert.equal(changed.selectedTab,old.selectedTab,'selection in each profile retained');
   assert.deepEqual(changed.tabs.slice(old.tabs.length).map(t=>t.url),['https://example.org/all-one','https://example.org/all-two']);
   const opened=createdViews.slice(viewStart).filter(v=>v.webContents.session===getSession('persist:profile-'+old.id));
   assert.equal(opened.length,2,'each profile gets its own isolated live views');
   assert.deepEqual(opened.map(v=>v.webContents.url),['https://example.org/all-one','https://example.org/all-two'],'background profiles load immediately');
  }
  await command('tabs-close-others',a);
  await command('switch',b);await command('tabs-close-others',b);
  await command('switch',a);

  await command('edit',JSON.stringify({id:a,name:'Работа',geo:'au',gender:'female',note:'Магазин'}));
  assert.equal(state().profiles[0].note,'Магазин');
  await command('move',JSON.stringify({id:a,target:b,position:'after'}));
  assert.deepEqual(state().profiles.map(p=>p.id),[b,a]);assert.equal(state().active,a);
  await command('move',JSON.stringify({id:a,target:b,position:'before'}));
  await command('sleepMinutes','15');assert.equal(state().sleepMinutes,15);
  await assert.rejects(command('sleepMinutes','2'));
  await assert.rejects(command('edit',JSON.stringify({id:a,name:'',geo:'AU',gender:'female',note:''})));
  assert.equal(JSON.parse(readFileSync(join(dir,'profiles.json'),'utf8')).profiles[0].geo,'AU');
  await command('sleepMinutes','1');
  answer=1;
  const editA={id:a,name:'Работа',geo:'AU',gender:'female',note:'Магазин',proxy:{server:'http://proxy.example:8080',username:'alice',password:'test-secret'}};
  await command('edit',JSON.stringify(editA));
  assert.equal(proxyCalls.at(-1).id,'persist:profile-'+a);assert.equal(proxyCalls.at(-1).options.mode,'fixed_servers');
  assert.equal(proxyCalls.at(-1).options.proxyRules,'http://proxy.example:8080');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(state().profiles[0].proxyCheck.status,'ok');assert.equal(state().profiles[0].proxyCheck.country,'AU');
  assert.equal(checkRequests.at(-1).session,getSession('persist:profile-'+a));
  assert.equal(checkRequests.at(-1).useSessionCookies,false);
  geoFail=true;await command('proxy-check',a);assert.equal(state().profiles[0].proxyCheck.status,'error');assert.equal(state().profiles[0].proxyCheck.country,undefined);
  geoFail=false;await command('proxy-check',a);assert.equal(state().profiles[0].proxyCheck.status,'ok');
  assert.ok(state().profiles[0].proxy.hasPassword);assert.equal(state().profiles[0].proxy.passwordEncrypted,undefined);
  const disk=readFileSync(join(dir,'profiles.json'),'utf8');assert.ok(!disk.includes('test-secret'));
  const proxyWC=createdViews.at(-1).webContents;let credentials;
  const login=(auth,first=true)=>{credentials=undefined;proxyWC.emit('login',{preventDefault(){}},{firstAuthAttempt:first},auth,(...args)=>{credentials=args;});};
  login({isProxy:true,host:'proxy.example',port:8080});assert.deepEqual(credentials,['alice','test-secret']);
  login({isProxy:true,host:'other.example',port:8080});assert.deepEqual(credentials,[]);
  login({isProxy:false,host:'proxy.example',port:8080});assert.equal(credentials,undefined);
  login({isProxy:true,host:'proxy.example',port:8080},false);assert.deepEqual(credentials,[]);
  await command('edit',JSON.stringify({...editA,proxy:{...editA.proxy,password:''}}));
  assert.equal(state().profiles[0].proxy.hasPassword,true);
  answer=0;await assert.rejects(command('edit',JSON.stringify({...editA,proxy:{server:''}})),/отменено/);assert.ok(state().profiles[0].proxy);
  answer=1;proxyFail=true;
  await assert.rejects(command('edit',JSON.stringify({...editA,proxy:{server:'http://broken.example:8080',username:'',password:''}})),/применить прокси/);
  let blockedRequest;getSession('persist:profile-'+a).webRequest.gate({},value=>{blockedRequest=value;});assert.equal(blockedRequest.cancel,true);
  proxyFail=false;
  await command('edit',JSON.stringify({...editA,proxy:{server:''}}));
  assert.equal(proxyCalls.at(-1).options.mode,'direct');assert.equal(state().profiles[0].proxy,undefined);assert.equal(state().profiles[0].proxyCheck,undefined);const beforeChecks=checkRequests.length;await command('proxy-check',a);assert.equal(checkRequests.length,beforeChecks);
  assert.deepEqual(cleared,[],'proxy changes do not clear cookies or site storage');
  answer=0;
  answer=1;
  const named={id:a,name:'Работа',geo:'AU',gender:'female',note:'',proxyChoice:'new',proxyName:'',proxyText:'203.0.113.7:6000:test-user:test-password@Test AU'};
  await command('edit',JSON.stringify(named));
  const savedProxy=state().savedProxies.find(p=>p.name==='Test AU');assert.ok(savedProxy);
  const stored=JSON.parse(readFileSync(join(dir,'profiles.json'),'utf8')).savedProxies.find(p=>p.id===savedProxy.id);assert.equal(globalThis.__fbMock.safeStorage.decryptString(Buffer.from(stored.proxy.passwordEncrypted,'base64')),'test-password');
  assert.ok(!JSON.stringify(state().savedProxies).includes('test@region:tail'));
  assert.ok(!readFileSync(join(dir,'profiles.json'),'utf8').includes('test@region:tail'));
  await command('edit',JSON.stringify({id:b,name:'FB 02',geo:'',gender:'',note:'',proxyChoice:savedProxy.id,proxyName:'Test AU'}));
  assert.equal(state().profiles.find(p=>p.id===b).proxyPresetId,savedProxy.id);
  assert.equal(state().profiles.find(p=>p.id===b).proxy.hasPassword,true);
  await command('edit',JSON.stringify({...named,proxyChoice:savedProxy.id,proxyName:'Renamed AU'}));
  assert.equal(state().savedProxies.find(p=>p.id===savedProxy.id).name,'Renamed AU');
  await assert.rejects(command('edit',JSON.stringify({...named,proxyName:'Ignored',proxyText:'203.0.113.7:6000:test-user:test-password@Renamed AU'})),/занято/);
  await command('edit',JSON.stringify({...named,proxyChoice:''}));
  await command('edit',JSON.stringify({id:b,name:'FB 02',geo:'',gender:'',note:'',proxyChoice:''}));
  assert.equal(state().savedProxies.length,1,'reusable proxy remains after detaching');
  answer=0;


  await command('switch',b);assert.equal(state().awake.length,2);
  for(const [id,fn]of [...timers]){timers.delete(id);fn();}
  assert.deepEqual(state().awake,[b]);assert.deepEqual(cleared,[],'sleep never clears a session');
  await command('switch',a);assert.equal(state().active,a);assert.equal(state().awake.length,2);
  await command('sleep','off');assert.equal(timers.size,0);
  await command('delete',a);assert.equal(state().profiles.length,2);assert.deepEqual(cleared,[],'cancel leaves sessions intact');
  answer=1;fail=true;await assert.rejects(command('delete',a),/Очистка не завершена/);assert.equal(state().profiles.length,2);assert.equal(state().busy,false);assert.ok(state().awake.includes(a));
  fail=false;await command('delete',a);assert.deepEqual(cleared,['persist:profile-'+a]);assert.equal(state().active,b);assert.equal(state().profiles.length,1);
  assert.throws(()=>handlers.get('command')({sender:new WC(),senderFrame:{}},'delete',b),/Unauthorized/);
  await command('delete',b);assert.equal(state().active,null);assert.deepEqual(state().awake,[]);assert.equal(state().profiles.length,0);
  const saved=JSON.parse(readFileSync(join(dir,'profiles.json'),'utf8'));assert.deepEqual(saved.profiles,[]);assert.equal(saved.active,null);
  await command('create',JSON.stringify({name:'New',geo:'gb',gender:'male',note:'Новый'}));assert.equal(state().profiles[0].geo,'GB');assert.equal(state().profiles[0].gender,'male');assert.equal(state().profiles.length,1);assert.notEqual(state().active,a);assert.notEqual(state().active,b);

  answer=0;await command('fast','on');assert.equal(state().fast,false);
  answer=1;await command('fast','on');assert.equal(state().fast,true);assert.equal(JSON.parse(readFileSync(join(dir,'profiles.json'),'utf8')).fast,true);
  await new Promise(resolve=>setImmediate(resolve));
  const fastSession=getSession('persist:profile-'+state().active);
  let verdict;fastSession.webRequest.gate({resourceType:'image',method:'GET',url:'https://example.com/pic.jpg'},v=>{verdict=v;});assert.equal(verdict.cancel,true);
  fastSession.webRequest.gate({resourceType:'xhr',method:'POST',url:'https://example.com/upload'},v=>{verdict=v;});assert.equal(verdict.cancel,false);
  await command('tab-new');assert.equal(state().loadedTabs,2);
  await command('sleep','on');
  for(const [id,fn]of [...timers]){timers.delete(id);fn();}
  assert.equal(state().tabs.length,2);assert.equal(state().loadedTabs,1,'background tab of active profile sleeps');
  await command('tab-select',state().tabs[0].id);assert.equal(state().loadedTabs,2);
  await command('fast','off');assert.equal(state().fast,false);assert.equal(state().tabs.length,2);assert.equal(state().loadedTabs,1);
  fastSession.webRequest.gate({resourceType:'image',method:'GET',url:'https://example.com/pic.jpg'},v=>{verdict=v;});assert.equal(verdict.cancel,false);
  await new Promise(resolve=>setImmediate(resolve));
  const mailOwner=state().active;
  await command('mail-open','outlook');await new Promise(resolve=>setImmediate(resolve));
  const outlook=state().activeTab;
  assert.equal(state().tabs.find(t=>t.id===outlook).pinned,'outlook');
  assert.equal(createdViews.at(-1).webContents.url,'https://www.microsoft.com/ru-ru/microsoft-365/outlook/log-in');
  assert.equal(createdViews.at(-1).webContents.session,getSession('persist:profile-'+mailOwner));
  const mailCount=state().tabs.length;
  await command('mail-open','outlook');assert.equal(state().tabs.length,mailCount);assert.equal(state().activeTab,outlook);
  await command('mail-open','backup');await new Promise(resolve=>setImmediate(resolve));
  const backup=state().activeTab;
  assert.equal(createdViews.at(-1).webContents.url,'https://fviainboxes.com/');
  await command('tab-close',backup);assert.equal(state().activeTab,backup,'pinned mail cannot be closed');
  const pinnedCount=state().tabs.length,viewCount=createdViews.length;
  const backupWC=createdViews.at(-1).webContents;
  await command('navigate','https://backup.example.org/inbox');await new Promise(resolve=>setImmediate(resolve));
  backupWC.emit('did-navigate');
  assert.equal(state().activeTab,backup,'address entry stays in the pinned backup tab');
  assert.equal(state().tabs.length,pinnedCount);assert.equal(createdViews.length,viewCount,'navigation reuses the existing renderer');
  assert.equal(backupWC.url,'https://backup.example.org/inbox');
  await command('mail-open','outlook');
  const outlookWC=createdViews.find(v=>v.webContents.url==='https://www.microsoft.com/ru-ru/microsoft-365/outlook/log-in').webContents;
  await command('navigate','mail.example.org');outlookWC.emit('did-navigate');
  assert.equal(state().activeTab,outlook);assert.equal(state().tabs.length,pinnedCount);
  assert.equal(outlookWC.url,'https://mail.example.org/');
  await assert.rejects(command('navigate','file:///tmp/private'),/Введи адрес/);
  assert.equal(outlookWC.url,'https://mail.example.org/');
  await command('mail-open','backup');assert.equal(state().activeTab,backup);
  assert.equal(state().tabs.find(t=>t.id===backup).url,'https://backup.example.org/inbox','shortcut retains the changed address');
  const savedMailURLs=JSON.parse(readFileSync(join(dir,'profiles.json'),'utf8')).profiles.find(p=>p.id===mailOwner).tabs;
  assert.equal(savedMailURLs.find(t=>t.id===backup).url,'https://backup.example.org/inbox');
  assert.equal(savedMailURLs.find(t=>t.id===outlook).url,'https://mail.example.org/');
  await command('tabs-close-others',mailOwner);
  assert.equal(state().tabs.length,3,'first regular tab and both mail tabs survive close others');
  const storedMail=JSON.parse(readFileSync(join(dir,'profiles.json'),'utf8')).profiles[0];
  assert.deepEqual(storedMail.tabs.filter(t=>t.pinned).map(t=>t.pinned),['outlook','backup']);
  await command('create',JSON.stringify({name:'Mail isolation',geo:'',gender:'',note:''}));
  const otherMailOwner=state().active;assert.notEqual(otherMailOwner,mailOwner);
  await command('mail-open','outlook');await new Promise(resolve=>setImmediate(resolve));
  assert.notEqual(state().activeTab,outlook);
  assert.equal(createdViews.at(-1).webContents.session,getSession('persist:profile-'+otherMailOwner));
  await command('switch',mailOwner);await command('mail-open','backup');assert.equal(state().activeTab,backup);
  const priorProfileIds=state().profiles.map(p=>p.id),priorActive=state().active;
  const payload={name:'Imported session',geo:'',gender:'',note:'',cookiesText:'first=TEST_ONLY; second=value=with=equals'};
  await assert.rejects(command('create',JSON.stringify({...payload,cookiesText:'[{invalid]'})),/неверный JSON/);
  assert.deepEqual(state().profiles.map(p=>p.id),priorProfileIds);
  cookieFail=true;await assert.rejects(command('create',JSON.stringify(payload)),error=>/Новая сессия очищена/.test(error.message)&&!error.message.includes('SECRET_TEST_BACKEND'));
  assert.equal(state().active,priorActive);assert.equal(state().busy,false);
  assert.deepEqual(state().profiles.map(p=>p.id),priorProfileIds);
  assert.equal(cookieCleanups.length,1);assert.deepEqual(cookieCleanups[0].options,{storages:['cookies']});
  assert.ok(!priorProfileIds.some(id=>cookieCleanups[0].id==='persist:profile-'+id),'failed import clears only the newly allocated session');
  cookieFail=false;const createdId=await command('create',JSON.stringify(payload));await new Promise(resolve=>setImmediate(resolve));
  assert.equal(createdId,state().active,'creation returns exact profile id for local 2FA binding');
  const importedOwner=state().active,partition='persist:profile-'+importedOwner;
  assert.notEqual(importedOwner,priorActive);
  const importedWrites=cookieWrites.filter(w=>w.id===partition);
  assert.deepEqual(importedWrites.map(w=>[w.cookie.name,w.cookie.value]),[['first','TEST_ONLY'],['second','value=with=equals']]);
  const firstLoad=loadSnapshots.find(x=>x.session===getSession(partition));
  assert.equal(firstLoad.cookies.filter(w=>w.id===partition).length,2,'all cookies installed before first navigation');
  assert.ok(!JSON.stringify(state()).includes('TEST_ONLY'),'state does not expose cookie payload');
  assert.ok(!readFileSync(join(dir,'profiles.json'),'utf8').includes('TEST_ONLY'),'config stores no cookie secrets');
  // Quitting must wait for the asynchronous cookie snapshot, not just flush Chromium.
  let released,quitCount=0,prevented=false;
  const quitGate=new Promise(resolve=>{released=resolve;});
  getSession(partition).cookies.get=async()=>{await quitGate;return [];};
  app.quit=()=>{quitCount++;};
  app.emit('before-quit',{preventDefault(){prevented=true;}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(prevented,true);assert.equal(quitCount,0,'quit waits for session backup');
  released();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(quitCount,1);assert.equal(state().busy,false);
 }finally{delete globalThis.__fbMock;delete globalThis.__fbTimer;rmSync(dir,{recursive:true,force:true});}
});
