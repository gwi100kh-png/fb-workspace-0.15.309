import {createHash} from 'node:crypto';
import {mkdir,open,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
export const validVersion=v=>typeof v==='string'&&/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(v);
export function newerVersion(a,b){if(!validVersion(a)||!validVersion(b))return false;const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++){if(x[i]!==y[i])return x[i]>y[i];}return false;}
export function validateRelease(r,arch){
 if(!r||!validVersion(r.version)||!['x64','arm64'].includes(arch))throw Error('Неверные данные обновления.');
 const f=r.files?.[arch];if(!f||!Number.isSafeInteger(f.size)||f.size<=0||f.size>536870912||!/^[a-f0-9]{64}$/.test(f.sha256))throw Error('Нет подходящей сборки для этого Mac.');
 return {version:r.version,notes:typeof r.notes==='string'?r.notes.slice(0,2000):'',size:f.size,sha256:f.sha256};
}
export class DesktopUpdates{
 constructor({version,arch,request,directory,onChange=()=>{}}){
  Object.assign(this,{version,arch,request,directory,onChange});
  this.state={status:'idle',version:'',progress:0,message:'',file:'',downloads:{},availableArchs:[]};
  this.release=null;
  this.operation=false;
 }
 snapshot(){
  const notes=this.release?.files[this.arch]?.notes.trim()||'';
  return {...this.state,notes,downloads:{...this.state.downloads},availableArchs:[...this.state.availableArchs]};
 }
 change(patch){Object.assign(this.state,patch);this.onChange();}
 reset(status,message){
  this.release=null;
  this.change({status,message,version:'',file:'',downloads:{},progress:0,availableArchs:[],downloadArch:undefined});
 }
 async check(){
  if(this.operation)return;
  this.operation=true;
  const previous=this.state.status;
  this.change({status:'checking',message:'Проверяем обновления…'});
  try{
   const response=await this.request('/api/desktop/updates/latest',{signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw Error('Не удалось проверить обновления. Попробуй позже.');
   const {release}=await response.json();
   if(release===null){this.reset('idle','Сборки пока не опубликованы.');return;}
   const availableArchs=['x64','arm64'];
   const files=Object.fromEntries(availableArchs.map(arch=>[arch,validateRelease(release,arch)]));
   const version=release.version;
   if(newerVersion(this.version,version)){
    this.reset('current','Установленная версия новее опубликованной.');return;
   }
   const downloads={};
   if(this.release?.version===version){
    for(const arch of availableArchs){
     const prior=this.release.files[arch];
     if(this.state.downloads[arch]&&prior.sha256===files[arch].sha256&&prior.size===files[arch].size)
      downloads[arch]=this.state.downloads[arch];
    }
   }
   this.release={version,files};
   const last=downloads[this.state.downloadArch]?this.state.downloadArch:Object.keys(downloads)[0];
   if(last){this.change({status:'downloaded',downloads,downloadArch:last,file:downloads[last],progress:100,message:'DMG сохранён.'});return;}
   const current=version===this.version;
   this.change({status:current?'current':'available',version,downloads,file:'',progress:0,availableArchs,downloadArch:undefined,
    message:current?'Установлена актуальная версия.':'Доступна версия '+version+'.'});
  }catch(error){this.change({status:this.release?previous:'error',message:error.message});}
  finally{this.operation=false;}
 }
 forgetDownload(arch){
  const downloads={...this.state.downloads};
  delete downloads[arch];
  const last=Object.keys(downloads)[0];
  this.change({downloads,file:last?downloads[last]:'',downloadArch:last,progress:last?100:0,
   status:last?'downloaded':this.state.version===this.version?'current':'available',message:'Файл удалён. Скачай его заново.'});
 }
 async download(arch=this.arch){
  if(this.operation||!this.release)return;
  if(!['x64','arm64'].includes(arch))throw Error('Выбери Intel или Apple Silicon.');
  const release=this.release.files[arch];
  const platform=arch==='x64'?'Intel':'Apple Silicon';
  this.operation=true;
  let file,partial;
  const previous=this.state.downloadArch;
  this.change({status:'downloading',downloadArch:arch,progress:0,message:'Скачиваем DMG для '+platform+'…'});
  try{
   const name=`FB-Workspace-${release.version}-${arch}.dmg`;
   await mkdir(this.directory,{recursive:true});const target=join(this.directory,name);partial=target+'.'+process.pid+'.partial';
   const response=await this.request(`/api/desktop/updates/files/${release.version}/${arch}`,{signal:AbortSignal.timeout(600000)});
   if(!response.ok||!response.body)throw Error('Не удалось скачать обновление. Повтори попытку.');
   file=await open(partial,'wx',0o600);const hash=createHash('sha256');let received=0;
   for await(const chunk of response.body){received+=chunk.length;if(received>release.size)throw Error('Размер обновления не совпадает.');hash.update(chunk);await file.writeFile(chunk);const progress=Math.floor(received*100/release.size);if(progress!==this.state.progress)this.change({progress});}
   if(received!==release.size||hash.digest('hex')!==release.sha256)throw Error('Файл повреждён. Скачай обновление ещё раз.');
   await file.close();file=null;await rename(partial,target);partial=null;
   this.change({status:'downloaded',downloads:{...this.state.downloads,[arch]:target},progress:100,file:target,message:'DMG '+release.version+' для '+platform+' сохранён.'});
  }catch(error){this.change({status:this.state.file?'downloaded':release.version===this.version?'current':'available',downloadArch:previous,message:error.message,progress:this.state.file?100:0});}finally{if(file)await file.close().catch(()=>{});if(partial)await rm(partial,{force:true}).catch(()=>{});this.operation=false;}
 }
}
