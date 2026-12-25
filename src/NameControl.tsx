import React,{useState} from 'react';
import type {State} from './types';
export function NameControl({state,run}:{state:State|null;run:(action:string,value?:string)=>Promise<boolean>}){
 const [drafts,setDrafts]=useState<Record<string,{first:string;last:string}>>({});
 const id=state?.active||'',draft=drafts[id]||{first:'',last:''};
 const status=state?.nameChange;
 const disabled=!id||state?.busy||status?.running||state?.geoAutomation?.running||state?.farmQueue?.running||state?.setup?.running||state?.fanPage?.running||state?.proMode?.running||state?.businessManager?.running;
 return <section className="name-control" aria-label="Имя личного профиля Facebook">
  <div className="name-fields"><input aria-label="Новое имя Facebook" placeholder="Имя" maxLength={80} disabled={disabled} value={draft.first} onChange={e=>setDrafts({...drafts,[id]:{...draft,first:e.target.value}})}/><input aria-label="Новая фамилия Facebook" placeholder="Фамилия" maxLength={80} disabled={disabled} value={draft.last} onChange={e=>setDrafts({...drafts,[id]:{...draft,last:e.target.value}})}/></div>
  <div className="name-actions"><button disabled={disabled||!draft.first.trim()||!draft.last.trim()} onClick={()=>void run('facebook-name',JSON.stringify({profileId:id,...draft}))}>Изменить</button></div>
 </section>;
}
