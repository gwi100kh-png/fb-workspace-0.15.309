import {mkdirSync,readdirSync,statSync,readFileSync,writeFileSync,renameSync,openSync,closeSync,unlinkSync} from 'node:fs';
import {join,basename} from 'node:path';
import {randomInt} from 'node:crypto';
export class PhotoPool{
 constructor(directory,stateFile,random=randomInt){this.directory=directory;this.stateFile=stateFile;this.random=random;}
 list(){
  mkdirSync(this.directory,{recursive:true});
  return readdirSync(this.directory,{withFileTypes:true}).filter(e=>e.isFile()&&/\.(jpe?g|png|webp)$/i.test(e.name)).map(e=>e.name).filter(name=>{
   try{const s=statSync(join(this.directory,name));return s.size>0&&s.size<=20*1024*1024;}catch{return false;}
  }).sort();
 }
 check(){const files=this.list();if(!files.length)throw Error('Photo: добавь JPG, PNG или WebP (до 20 МБ) в папку фотографий.');return files;}
 next(){
  const files=this.check();
  // Separate Electron processes share one photo cycle. An exclusive lock
  // protects the read/choose/write operation from duplicate selection.
  const lock=this.stateFile+'.lock';let fd=null;
  const started=Date.now();
  while(fd===null){
   try{mkdirSync(join(this.stateFile,'..'),{recursive:true});fd=openSync(lock,'wx',0o600);}
   catch(error){
    if(error.code!=='EEXIST')throw error;
    // A crashed process can leave a stale lock; never remove a live lock.
    try{if(Date.now()-statSync(lock).mtimeMs>30000)unlinkSync(lock);}catch{}
    if(Date.now()-started>5000)throw Error('Photo: другой поток долго выбирает фотографию. Повтори действие.');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,25);
   }
  }
  try{return this.chooseLocked(files);}finally{try{closeSync(fd);}finally{try{unlinkSync(lock);}catch{}}}
 }
 chooseLocked(files){
  let state={used:[],last:''};
  try{state=JSON.parse(readFileSync(this.stateFile,'utf8'));}catch(e){if(e.code!=='ENOENT')throw Error('Photo: не удалось прочитать порядок фотографий.');}
  if(!Array.isArray(state.used)||state.used.some(n=>typeof n!=='string'))throw Error('Photo: повреждён порядок фотографий.');
  let used=state.used.filter(n=>files.includes(n)),available=files.filter(n=>!used.includes(n));
  if(!available.length){used=[];available=files.length>1?files.filter(n=>n!==state.last):files;}
  const name=available[this.random(available.length)];
  mkdirSync(join(this.stateFile,'..'),{recursive:true});
  writeFileSync(this.stateFile+'.tmp',JSON.stringify({used:[...used,name],last:name}),{mode:0o600});renameSync(this.stateFile+'.tmp',this.stateFile);
  return {path:join(this.directory,name),name:basename(name)};
 }
}
