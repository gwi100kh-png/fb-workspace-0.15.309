import {writeFileSync,renameSync} from 'node:fs';

// Keep immediate writes for explicit mutations; coalesce navigation/title events.
export class ConfigWriter{
 constructor(path,snapshot,report=(_message='')=>{},io={writeFileSync,renameSync}){this.path=path;this.snapshot=snapshot;this.report=report;this.io=io;this.last=null;}
 schedule(){
  clearTimeout(this.timer);this.timer=setTimeout(()=>this.flush(false),500);
  if(!this.deadline)this.deadline=setTimeout(()=>this.flush(false),2000);
 }
 flush(strict=true){
  clearTimeout(this.timer);clearTimeout(this.deadline);this.timer=null;this.deadline=null;
  try{
   const text=JSON.stringify(this.snapshot(),null,2);
   if(text!==this.last){this.io.writeFileSync(this.path+'.tmp',text,{mode:0o600});this.io.renameSync(this.path+'.tmp',this.path);this.last=text;}
   this.report('');return true;
  }catch(error){
   // Do not clear last successful data or pretend that changes reached disk.
   this.last=null;
   const reason=error?.code==='PROFILE_STORAGE'?'Проверь доступ к связке ключей macOS.':error?.code==='PROFILE_INVALID'?'Настройки не прошли проверку. Предыдущий файл сохранён.':error?.code==='ENOSPC'?'На диске закончилось место.':error?.code==='EACCES'||error?.code==='EPERM'?'Нет доступа к файлу настроек.':'Ошибка записи файла настроек.';
   const message='Настройки не сохранены. '+reason+' Освободи место или восстанови доступ и повтори сохранение. Не закрывай программу без сохранения.';
   this.report(message);if(strict)throw Error(message);return false;
  }
 }
}
