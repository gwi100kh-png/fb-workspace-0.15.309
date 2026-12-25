import React,{useEffect,useMemo,useState} from 'react';
import {createPortal} from 'react-dom';
import type {State,Profile} from './types';

type Report=NonNullable<State['farmRunReport']>;
const style=(status:string,value='')=>value.startsWith('Создано')?(status==='error'?'farm-report-skip':'farm-report-ok'):status==='success'?'farm-report-ok':status==='error'?'farm-report-error':status==='skipped'?'farm-report-skip':'farm-report-pending';
export function FarmReportTable({report,orderedProfiles,run}:{report:Report;orderedProfiles:Profile[];run:(action:string,value?:string)=>Promise<boolean>}){
 const [expanded,setExpanded]=useState(false),[copied,setCopied]=useState('');
 // The main profile list can be switched between oldest-first and newest-first.
 // Report rows always follow its current order, never worker finish times.
 const rows=useMemo(()=>{
  const order=new Map(orderedProfiles.map((p,i)=>[p.id,i]));
  return [...report.rows].sort((a,b)=>(order.get(a.profileId)??Number.MAX_SAFE_INTEGER)-(order.get(b.profileId)??Number.MAX_SAFE_INTEGER));
 },[report.rows,orderedProfiles]);
 useEffect(()=>{setExpanded(false);setCopied('');},[report.runId]);
 useEffect(()=>{if(!expanded)return;const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')setExpanded(false);};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);},[expanded]);
 const copy=async(selection:'table'|'inote'|'rentry'|'fblink'='table',save=false)=>{
  const ok=await run(save?'farm-report-export':'farm-report-copy',JSON.stringify({runId:report.runId,ids:rows.map(r=>r.profileId),selection}));
  if(ok&&!save){setCopied(selection);setTimeout(()=>setCopied(current=>current===selection?'':current),1600);}
 };
 const actions=<div className="farm-report-controls">
  <button type="button" onClick={()=>void copy('table')}>{copied==='table'?'✓ Скопировано':'⧉ Копировать таблицу'}</button>
  {report.actions.some(a=>a.kind==='inote')&&<button type="button" onClick={()=>void copy('inote')}>{copied==='inote'?'✓ Скопировано':'⧉ Копировать inote'}</button>}
  {report.actions.some(a=>a.kind==='rentry')&&<button type="button" onClick={()=>void copy('rentry')}>{copied==='rentry'?'✓ Скопировано':'⧉ Копировать rentry'}</button>}
  {report.actions.some(a=>a.kind==='fblink')&&<button type="button" onClick={()=>void copy('fblink')}>{copied==='fblink'?'✓ Скопировано':'⧉ Копировать FB link'}</button>}
  <button type="button" onClick={()=>void copy('table',true)}>↓ Сохранить TSV</button>
  <button type="button" onClick={()=>setExpanded(!expanded)}>{expanded?'Свернуть':'Развернуть'}</button>
 </div>;
 const table=<div className="farm-report-scroller" role="region" aria-label="Сводная таблица FARM" tabIndex={0}>
  <table className="farm-report-table"><thead><tr><th scope="col">Профиль</th>{report.actions.map(a=><th scope="col" key={a.kind}>{a.label}</th>)}{report.actions.some(a=>a.kind==='inote')&&<th scope="col">Ссылка inote</th>}{report.actions.some(a=>a.kind==='rentry')&&<th scope="col">Ссылка rentry</th>}</tr></thead>
  <tbody>{rows.map(row=><tr key={row.profileId}><th scope="row" title={row.name}>{row.name}</th>{report.actions.map(a=>{const cell=row.cells[a.kind];return <td key={a.kind} className={style(cell?.status||'pending',cell?.value||'')+(a.kind==='fblink'?' farm-report-fblink':'')} title={cell?.detail||''}>{cell?.value||'Нет данных'}</td>;})}{report.actions.some(a=>a.kind==='inote')&&<td className="farm-report-note">{row.inoteUrl?<span title={row.inoteUrl}>{row.inoteUrl}</span>:'—'}</td>}{report.actions.some(a=>a.kind==='rentry')&&<td className="farm-report-note">{row.rentryUrl?<span title={row.rentryUrl}>{row.rentryUrl}</span>:'—'}</td>}</tr>)}</tbody></table>
 </div>;
 const body=<><div className="farm-report-heading"><strong>Отчёт FARM · последний запуск ({rows.length})</strong>{expanded&&<button type="button" onClick={()=>setExpanded(false)} aria-label="Закрыть таблицу">×</button>}</div>{actions}{table}</>;
 return <><section className="farm-report" aria-label="Сводный отчёт FARM">{!expanded&&body}{expanded&&<button type="button" onClick={()=>setExpanded(true)}>Отчёт открыт · Развернуть</button>}</section>{expanded&&createPortal(<div className="farm-report-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setExpanded(false);}}><section className="farm-report-modal" role="dialog" aria-modal="true" aria-label="Полная таблица отчёта FARM">{body}</section></div>,document.body)}</>;
}

