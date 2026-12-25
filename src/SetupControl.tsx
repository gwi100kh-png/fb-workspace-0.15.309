import React,{useState,useLayoutEffect,useRef} from 'react';
import type {State,Profile} from './types';
import {getSetupVisibleIds} from './setup-visible-selection.mjs';

export function SetupControl({state,run,orderedProfiles,visibleProfiles}:{orderedProfiles:Profile[];visibleProfiles:Profile[];state:State|null;run:(action:string,value?:string)=>Promise<boolean>}){
 const [open,setOpen]=useState(false);
 const [pick,setPick]=useState<'primary'|'secondary'|null>(null);
 const [primary,setPrimary]=useState<Set<string>>(new Set());
 const [secondary,setSecondary]=useState<Set<string>>(new Set());
 const [search,setSearch]=useState({primary:'',secondary:''});
 const [from,setFrom]=useState<'full'|'roles'>('full');
 const status=state?.setup;
 const logRef=useRef<HTMLDivElement>(null);
 const logContent=JSON.stringify(status?.log||[]);
 useLayoutEffect(()=>{
  const el=logRef.current;
  if(open&&el)el.scrollTop=el.scrollHeight;
 },[open,logContent]);
 const profiles=orderedProfiles;
 const toggle=(id:string)=>{
  if(pick==='primary'){
   const next=new Set(primary);
   if(next.has(id))next.delete(id);else{next.add(id);secondary.delete(id);setSecondary(new Set(secondary));}
   setPrimary(next);
  }else if(pick==='secondary'){
   const next=new Set(secondary);
   if(next.has(id))next.delete(id);else{next.add(id);primary.delete(id);setPrimary(new Set(primary));}
   setSecondary(next);
  }
 };
 const selectVisible=(kind:'primary'|'secondary')=>{
  const ids=getSetupVisibleIds(visibleProfiles,kind,search[kind]),selected=new Set(ids);
  if(kind==='primary'){
   setPrimary(previous=>new Set([...previous,...ids]));
   setSecondary(previous=>new Set([...previous].filter(id=>!selected.has(id))));
  }else{
   setSecondary(previous=>new Set([...previous,...ids]));
   setPrimary(previous=>new Set([...previous].filter(id=>!selected.has(id))));
  }
 };
 const picker=(kind:'primary'|'secondary')=>{
  if(pick!==kind)return null;
  const query=search[kind].trim().toLocaleLowerCase();
  const filtered=profiles.filter(p=>p.name.toLocaleLowerCase().includes(query));
  const chosen=kind==='primary'?primary:secondary;
  return <div className="setup-picker" id={'setup-picker-'+kind}>
   <input className="setup-search" type="search" aria-label={kind==='primary'?'Поиск главных профилей':'Поиск второстепенных профилей'} placeholder="Поиск по названию…" value={search[kind]} onChange={e=>setSearch({...search,[kind]:e.target.value})}/>
   <div className="setup-row"><button type="button" disabled={!!status?.running||state?.busy||!getSetupVisibleIds(visibleProfiles,kind,search[kind]).length} title={kind==='primary'?'Выбрать видимые профили без avt в названии':'Выбрать видимые профили с avt в названии'} onClick={()=>selectVisible(kind)}>{kind==='primary'?'Выбрать главных':'Выбрать второстепенные'}</button></div>
   <div className="setup-list">{filtered.map(p=><label key={p.id}><input type="checkbox" checked={chosen.has(p.id)} onChange={()=>toggle(p.id)}/><span title={p.name}>{p.name}</span></label>)}</div>
   {!filtered.length&&<p className="hint">Ничего не найдено.</p>}
   <p className="hint">Показано: {filtered.length} из {profiles.length} · Выбрано: {chosen.size}</p>
  </div>;
 };
 return <><button type="button" className="profile-action" title="Открыть настройки сетапа" aria-expanded={open} aria-controls="profile-setup-panel" disabled={state?.busy} onClick={()=>setOpen(!open)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="8" y="2" width="8" height="6" rx="2"/><path d="M12 8v5M5 16v-3h14v3"/><rect x="2" y="16" width="6" height="6" rx="2"/><rect x="16" y="16" width="6" height="6" rx="2"/></svg><span>СЕТАП</span></button>{open&&<div className="setup-panel setup-friends-panel" id="profile-setup-panel">
  <div className="setup-row"><span>Главные: {primary.size}</span><button type="button" aria-expanded={pick==='primary'} aria-controls="setup-picker-primary" onClick={()=>setPick(pick==='primary'?null:'primary')}>{pick==='primary'?'Готово':'Выбрать'}</button></div>
  {picker('primary')}
  <div className="setup-row"><span>Второстепенные: {secondary.size}</span><button type="button" aria-expanded={pick==='secondary'} aria-controls="setup-picker-secondary" onClick={()=>setPick(pick==='secondary'?null:'secondary')}>{pick==='secondary'?'Готово':'Выбрать'}</button></div>
  {picker('secondary')}

  <div className="setup-row"><span>Начать с</span><select value={from} onChange={e=>setFrom(e.target.value as 'full'|'roles')}><option value="full">1. Друзья</option><option value="roles">4. Настройки РК</option></select></div>
  <div className="setup-actions">
   <button type="button" disabled={!!status?.running||!primary.size||!secondary.size} onClick={()=>void run('setup-start',JSON.stringify({primary:[...primary],secondary:[...secondary],from}))}>Старт</button>
   <button type="button" disabled={!status?.running||status?.paused||status?.pausing} onClick={()=>void run('setup-pause')}>{status?.pausing?'Ждём…':'Пауза'}</button>
   <button type="button" disabled={!status?.running} onClick={()=>void run('setup-stop')}>Стоп</button>
   <button type="button" disabled={!status?.paused} onClick={()=>void run('setup-continue')}>Дальше</button>
   {status?.running&&status?.canNextProfile&&<button type="button" style={{gridColumn:'1 / -1'}} title={'Завершить назначения на '+(status.roleProfileName||'текущем профиле')+' и перейти дальше'} onClick={()=>void run('setup-next-profile')}>Следующий профиль →</button>}
  </div>
  <div className="setup-secondary-actions">
   <button type="button" disabled={!!status?.running||(!primary.size&&!secondary.size)} onClick={()=>{setPrimary(new Set());setSecondary(new Set());}}>Сброс</button>
   <button type="button" onClick={()=>setOpen(false)}>Скрыть</button>
  </div>
  {status?.message&&<p className="hint">{status.message}</p>}
  {!!status?.log?.length&&<div className="setup-log" ref={logRef} role="log" aria-label="Журнал действий сетапа">{status.log.map((line,i)=><div key={i}>{line}</div>)}</div>}
 </div>}</>;
}
