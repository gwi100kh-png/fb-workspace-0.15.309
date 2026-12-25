import React,{useState} from 'react';
import type {State} from './types';

type InoteRow=NonNullable<State['farmInoteLinks']>[number];

// The same encrypted per-profile history powers two deliberately different
// views: current profile only (top) and every profile (left FARM sidebar).
export function FarmInoteLinks({items,run,scope,selectedCount}:{items:InoteRow[];run:(action:string,value?:string)=>Promise<boolean>;scope:'profile'|'all';selectedCount?:number}){
 const [expanded,setExpanded]=useState(false);
 const [copied,setCopied]=useState('');
 const limit=scope==='all'?8:2;
 const visible=expanded?items:items.slice(0,limit);
 if(!items.length&&scope!=='all')return null;
 const copy=async(item:InoteRow)=>{
  if(!await run('farm-inote-copy',JSON.stringify({profileId:item.profileId,id:item.id})))return;
  const key=item.profileId+'|'+item.id;
  setCopied(key);
  setTimeout(()=>setCopied(previous=>previous===key?'':previous),1200);
 };
 return <section className={'farm-inote-links farm-inote-'+scope} aria-label={scope==='all'?'Общие ссылки заметок всех профилей':'Ссылки заметок текущего профиля'}>
  <div className="farm-inote-heading"><b>{scope==='all'?'Заметки · Последний FARM':'Заметки · Этот профиль'} ({items.length}{scope==='all'&&selectedCount?' / '+selectedCount:''})</b>{items.length>limit&&<button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Свернуть':'Все ссылки'}</button>}</div>
  {!items.length&&<small className="hint">Нет созданных ссылок в этом запуске.</small>}
  <div className="farm-inote-list">{visible.map(item=>{
   const key=item.profileId+'|'+item.id;
   const label=/rentry\.co/.test(item.url)?'rentry':'inote';
   return <div className="farm-inote-row" key={key}>
    {scope==='all'&&<strong title={item.name}>{item.name}</strong>}
    <span className="farm-note-kind" title={label}>{label}</span>
    <input readOnly aria-label={'Ссылка '+label+' профиля '+item.name} title={item.url} value={item.url} onFocus={event=>event.currentTarget.select()}/>
    <button type="button" className={copied===key?'copy-confirmed':''} title={copied===key?'Скопировано':'Копировать ссылку '+label} aria-label={'Копировать '+label+' '+item.name} onClick={()=>void copy(item)}>{copied===key?'✓':'⧉'}</button>
   </div>;
  })}</div>
 </section>;
}
