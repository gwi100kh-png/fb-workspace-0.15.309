import React,{useState} from 'react';
export function CookieAppend({profileId,disabled,onBusy}:{profileId:string;disabled:boolean;onBusy:(busy:boolean)=>void}){
 const [open,setOpen]=useState(false),[text,setText]=useState(''),[message,setMessage]=useState('');
 async function add(){
  onBusy(true);setMessage('');
  try{
   const count=await window.workspace.command('cookies-add',JSON.stringify({id:profileId,cookiesText:text}));
   setText('');setMessage(`Готово. Добавлено или обновлено: ${count}. Обнови страницу профиля, чтобы применить cookies.`);
  }catch(e){setMessage(e instanceof Error?e.message:'Не удалось добавить cookies.');}
  finally{onBusy(false);}
 }
 return <section className="cookie-append"><div className="actions"><button type="button" disabled={disabled} aria-expanded={open} onClick={()=>setOpen(!open)}>Добавить cookies</button></div>{open&&<>
 <label htmlFor="appendCookies">Cookies · JSON или name=value; name=value</label>
 <textarea id="appendCookies" rows={3} maxLength={65536} autoComplete="off" spellCheck={false} disabled={disabled} value={text} onChange={e=>{setText(e.target.value);setMessage('');}}/>
 <label htmlFor="appendCookiesFile">Загрузить из файла</label><input id="appendCookiesFile" type="file" accept=".json,.txt,application/json,text/plain" disabled={disabled} onChange={async e=>{
  const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;
  onBusy(true);setMessage('');
  try{if(file.size>65536)throw Error('Файл должен быть не больше 64 КБ.');setText(await file.text());}
  catch(e){setMessage(e instanceof Error?e.message:'Не удалось прочитать файл.');}
  finally{onBusy(false);}
 }}/>
 <p className="cookie-append-help">Остальные cookies сохраняются. Совпадающие имя, домен и путь обновляются. Добавление применяется сразу.</p>
 <div className="actions"><button type="button" disabled={disabled||!text.trim()} onClick={()=>void add()}>Добавить в профиль</button></div>
 </>}{message&&<p className="cookie-append-help" role="status">{message}</p>}</section>;
}
