import {app,BrowserWindow,dialog,ipcMain,safeStorage} from 'electron';
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {hostname} from 'node:os';
import {CrmAccess,dailySlot} from './crm-access.mjs';
declare const FBW_CRM_URL:string;
// Import runs before main.ts redirects the worker's userData directory.
const authRoot=app.getPath('userData'),authFile=join(authRoot,'crm-session.bin'),credentialsFile=join(authRoot,'crm-remembered-login.bin');
let gate:CrmAccess|null=null;
export function assertCrmAccess(){if(!gate)throw Error('Войди в CRM.');gate.assert();}
async function request(path:string,body?:Record<string,string>,token?:string){
 const response=await fetch(FBW_CRM_URL+path,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(5000)});
 if(!response.ok){let message='CRM недоступна. Проверь подключение к интернету.';try{const data=await response.json();if(typeof data.error==='string')message=data.error;}catch{}throw Object.assign(new Error(message),{status:response.status});}
 return response.json();
}
function readSession(){
 if(!safeStorage.isEncryptionAvailable())throw Error('Для сохранения входа нужен macOS Keychain.');
 if(!existsSync(authFile))return '';
 try{const data=JSON.parse(safeStorage.decryptString(readFileSync(authFile)));return data.origin===FBW_CRM_URL&&data.launchId===process.env.FBW_CRM_LAUNCH_ID&&typeof data.token==='string'?data:null;}catch{return '';}
}
function saveToken(token:string){mkdirSync(authRoot,{recursive:true});const temp=authFile+'.'+process.pid+'.tmp';writeFileSync(temp,safeStorage.encryptString(JSON.stringify({origin:FBW_CRM_URL,token,user:gate!.user,launchId:process.env.FBW_CRM_LAUNCH_ID})),{mode:0o600});renameSync(temp,authFile);}

function readRememberedLogin(){
 if(!safeStorage.isEncryptionAvailable()||!existsSync(credentialsFile))return null;
 try{
  const saved=JSON.parse(safeStorage.decryptString(readFileSync(credentialsFile)));
  if(saved.origin!==FBW_CRM_URL||typeof saved.username!=='string'||!saved.username||saved.username.length>64||typeof saved.password!=='string'||!saved.password||saved.password.length>256)return null;
  return {username:saved.username,password:saved.password};
 }catch{return null;}
}
function rememberLogin(username:string,password:string){
 if(!safeStorage.isEncryptionAvailable())throw Error('Для сохранения пароля нужен macOS Keychain.');
 mkdirSync(authRoot,{recursive:true});
 const temp=credentialsFile+'.'+randomUUID()+'.tmp';
 try{writeFileSync(temp,safeStorage.encryptString(JSON.stringify({origin:FBW_CRM_URL,username,password})),{mode:0o600});renameSync(temp,credentialsFile);}
 finally{rmSync(temp,{force:true});}
}

async function signIn(){
 const url=pathToFileURL(join(__dirname,'crm-login.html')).href;
 const w=new BrowserWindow({width:390,height:435,resizable:false,title:'FB Workspace',backgroundColor:'#f6f7fb',webPreferences:{preload:join(__dirname,'crm-preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,devTools:false}});
 w.webContents.setWindowOpenHandler(()=>({action:'deny'}));w.webContents.on('will-navigate',e=>e.preventDefault());
 let busy=false,done=false;
 await new Promise<void>((resolve,reject)=>{
  const authorize=(event:Electron.IpcMainInvokeEvent)=>{
   if(done||event.sender!==w.webContents||event.senderFrame!==w.webContents.mainFrame||event.senderFrame.url!==url)throw Error('Unauthorized');
  };
  ipcMain.handle('crm:remembered',event=>{authorize(event);return readRememberedLogin();});
  ipcMain.handle('crm:forget',event=>{authorize(event);rmSync(credentialsFile,{force:true});return {ok:true};});
  ipcMain.handle('crm:login',async(event,input:unknown)=>{
   authorize(event);
   if(busy)return {error:'Проверяем вход…'};
   if(!input||typeof input!=='object'||!('username' in input)||!('password' in input)||typeof input.username!=='string'||typeof input.password!=='string'||input.username.length>64||input.password.length>256)return {error:'Введи логин и пароль.'};
   busy=true;
   try{if(!('remember' in input&&input.remember===true))rmSync(credentialsFile,{force:true});await gate!.login(input.username.trim(),input.password,hostname().slice(0,80));saveToken(gate!.token);if('remember' in input&&input.remember===true)rememberLogin(input.username.trim(),input.password);done=true;resolve();setImmediate(()=>w.close());return {ok:true};}
   catch(e){return {error:e instanceof Error?e.message:'Не удалось войти.'};}finally{busy=false;}
  });
  w.on('closed',()=>{for(const channel of ['crm:login','crm:remembered','crm:forget'])ipcMain.removeHandler(channel);if(!done)reject(Error('Вход отменён.'));});
  void w.loadURL(url).catch(reject);
 });
}
export async function initializeCrmAccess(worker:boolean,onDenied:()=>void|Promise<void>){
 if(!FBW_CRM_URL)throw Error('Укажи адрес CRM перед сборкой приложения.');
 const endpoint=new URL(FBW_CRM_URL);
 if(endpoint.protocol!=='https:'&&!['127.0.0.1','localhost','[::1]'].includes(endpoint.hostname))throw Error('Для рабочего сервера CRM требуется HTTPS.');
 let stopped=false,refreshing=false;
 let checkedSlot=dailySlot();
 gate=new CrmAccess({request,onDenied:async()=>{
  if(stopped)return;stopped=true;clearInterval(refreshTimer);clearInterval(enforceTimer);
  if(gate?.denied&&!worker)rmSync(authFile,{force:true});
  try{await onDenied();}catch{console.error('Не удалось полностью остановить автоматизацию.');}
  if(!worker)void dialog.showMessageBox({type:'warning',title:'Доступ к FB Workspace',message:'Доступ к программе закрыт.',detail:'CRM отклонила текущую сессию: доступ отозван либо срок входа истёк. Автоматизация остановлена. Программа завершает работу со штатным сохранением данных.'});
  app.quit();
 }});
 if(worker){
  const session=readSession();
  if(!session||!process.env.FBW_CRM_LAUNCH_ID)throw Error('Для запуска потока войди в основном окне.');
  gate.inherit(session.token,session.user);

 }else{
  process.env.FBW_CRM_LAUNCH_ID=randomUUID();
  rmSync(authFile,{force:true});
  if(!safeStorage.isEncryptionAvailable())throw Error('Для сохранения входа нужен macOS Keychain.');
  await signIn();
 }
 gate.assert();
 const refreshTimer=setInterval(async()=>{if(stopped||refreshing||checkedSlot===dailySlot())return;refreshing=true;const slot=dailySlot();try{await gate!.check();checkedSlot=slot;}catch{}finally{refreshing=false;}},60000);
 const enforceTimer=setInterval(()=>{if(!stopped)void gate!.enforce();},1000);
 refreshTimer.unref();enforceTimer.unref();
 app.once('before-quit',()=>{stopped=true;clearInterval(refreshTimer);clearInterval(enforceTimer);if(!worker)rmSync(authFile,{force:true});});
}


// Update requests keep the desktop session token in the main process.
export async function fetchDesktopUpdate(path:string,options:{signal?:AbortSignal}={}){
 assertCrmAccess();
 if(!path.startsWith('/api/desktop/updates/'))throw Error('Недопустимый адрес обновления.');
 return fetch(FBW_CRM_URL+path,{headers:{Authorization:'Bearer '+gate!.token},redirect:'error',signal:options.signal});
}




export async function reportWorkTime(payload:unknown){
 assertCrmAccess();
 const response=await fetch(FBW_CRM_URL+'/api/desktop/work-time',{method:'POST',headers:{Authorization:'Bearer '+gate!.token,'Content-Type':'application/json'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Учёт времени недоступен.');
}
