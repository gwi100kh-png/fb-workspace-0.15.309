import React,{useState,useLayoutEffect,useRef,useEffect} from 'react';
import type {State,Profile} from './types';
import {FarmReportTable} from './FarmReportTable';
import {farmWorkerCounters} from './farm-worker-counters.mjs';
const choices=[['loginfb','Лог FB'],['loginfbmanualmobile','Лог FB 📱'],['fblink','FB link'],['outlook','HOT'],['photo','Photo'],['geo','GEO'],['pro','Pro'],['fp','FP'],['bm','BM'],['twofa','2FA'],['bmcheck','Чек БМ'],['inote','Inote'],['rentry','Rentry']] as const;
export function FarmQueueControl({state,run,orderedProfiles,visibleProfiles}:{state:State|null;run:(a:string,v?:string)=>Promise<boolean>;orderedProfiles:Profile[];visibleProfiles:Profile[]}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState('');
 const [picked,setPicked]=useState<Set<string>>(new Set()),[actions,setActions]=useState<Set<string>>(new Set());
 const [concurrency,setConcurrency]=useState(1);
 const [country,setCountry]=useState('US'),[cityGroups,setCityGroups]=useState(3),[countryGroups,setCountryGroups]=useState(2);
 const status=state?.farmQueue,workers=state?.farmWorkers,active=!!status?.running||!!workers?.running,log=useRef<HTMLDivElement>(null);
 const manualLogin=state?.facebookLogin;
 const manualPending=!!status?.running&&status.kind==='loginfbmanualmobile'&&!!manualLogin?.running&&!!manualLogin.manualRequestId;
 const counters=farmWorkerCounters(workers?.workers??[]);
 const workerPct=(n:number)=>counters.total?`${(n/counters.total)*100}%`:'0%';
 useEffect(()=>{setPicked(prev=>new Set([...prev].filter(id=>orderedProfiles.some(p=>p.id===id))));},[orderedProfiles.map(p=>p.id).join('|')]);
 useEffect(()=>{if(state?.farmWorkerMode&&state.farmAssistance?.needed)setOpen(true);},[state?.farmWorkerMode,state?.farmAssistance?.needed]);
 useLayoutEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight;},[open,status?.log.at(-1)?.id]);
 const visible=orderedProfiles.filter(p=>p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 const toggle=(set:Set<string>,id:string)=>{const next=new Set(set);next.has(id)?next.delete(id):next.add(id);return next;};
 const confirmRestart=(kind?:string,wasPaused=false,wasBlocked=false)=>{
  const risky=['photo','fp','bm','twofa','inote','rentry'].includes(kind||'');
  if(risky)return window.confirm('Повторить '+String(kind||'').toUpperCase()+'?\n\nПредыдущее действие могло уже выполниться на сайте. Сначала проверь результат: повтор может создать дубликат или изменить сохранённые данные.');
  if(!wasPaused&&!wasBlocked)return window.confirm('Прервать текущую попытку и запустить это действие сначала? Уже отправленное на сайт действие может завершиться.');
  return true;
 };
 const retryCurrent=()=>{if(confirmRestart(status?.kind,status?.paused,status?.blocked))void run('farm-queue-retry',['photo','fp','bm','twofa','inote','rentry'].includes(status?.kind||'')?'confirmed':'');};
 const retryWorker=(w:{id:number;kind:string|null;paused:boolean;blocked:boolean})=>{if(confirmRestart(w.kind||undefined,w.paused,w.blocked))void run('farm-workers-control',JSON.stringify({id:w.id,action:['photo','fp','bm','twofa','inote','rentry'].includes(w.kind||'')?'retry-confirmed':'retry'}));};
 return <><button type="button" className="profile-action" title="Очередь Логин FB, HOT, Photo, GEO, Pro, FP, BM и 2FA" aria-expanded={open} aria-controls="farm-queue-panel" disabled={!state||state.busy} onClick={()=>setOpen(!open)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="m10 7 7 5-7 5Z"/></svg><span>FARM</span></button>{open&&<section id="farm-queue-panel" className="setup-panel farm-queue-panel" aria-label="Очередь FARM">
 <b>FARM · по очереди</b>
 <fieldset disabled={active||state?.busy}><legend>Профили · {picked.size}</legend>
 <input type="search" aria-label="Поиск профилей FARM" placeholder="Поиск по названию…" value={query} onChange={e=>setQuery(e.target.value)}/>
 <div className="setup-row"><button type="button" disabled={!visibleProfiles.length} title="Отметить профили из верхнего списка с учётом его поиска, GEO и группы" onClick={()=>setPicked(previous=>new Set([...previous,...visibleProfiles.map(p=>p.id)]))}>Выбрать видимые</button><button type="button" onClick={()=>setPicked(new Set())}>Сброс</button></div>
 <div className="setup-list">{visible.map(p=><label key={p.id}><input type="checkbox" checked={picked.has(p.id)} onChange={()=>setPicked(toggle(picked,p.id))}/><span title={p.name}>{p.name}</span></label>)}</div>
 {!visible.length&&<p className="hint">Профили не найдены.</p>}
 <div className="farm-task-choices">{choices.map(([key,label])=><label key={key} title={key==='loginfbmanualmobile'?'Мобильный вход: открыть телефонную версию, заполнить логин и пароль и нажать Log in':key==='loginfb'?'Логин Facebook':label}><input type="checkbox" aria-label={key==='loginfbmanualmobile'?'Лог FB 📱':label} checked={actions.has(key)} disabled={key!=='loginfbmanualmobile'&&actions.has('loginfbmanualmobile')} onChange={()=>setActions(key==='loginfbmanualmobile'?(actions.has(key)?new Set():new Set([key])):toggle(actions,key))}/><span>{label}</span></label>)}</div>
 {actions.has('loginfbmanualmobile')&&<p className="hint">Для каждого выбранного профиля открывается мобильная версия Facebook. Логин и пароль берутся из данных профиля, затем нажимается синяя кнопка Log in. Капчу, если появится, пройди вручную — сценарий продолжится сам и откроет следующий профиль.</p>}
 {actions.has('photo')&&<div className="farm-photo-folder"><button type="button" onClick={()=>void run('photo-folder-open')} title="JPG, PNG, WebP · до 20 МБ">Открыть папку Photo</button><p className="hint" title={state?.photoDirectory}>{state?.photoDirectory}</p></div>}
 {actions.has('geo')&&<div className="farm-queue-geo"><label>GEO<select value={country} onChange={e=>setCountry(e.target.value)}><option value="US">US · США</option><option value="AU">AU · Австралия</option><option value="profile">Из профиля (US/AU)</option></select></label><div><label>Группы города<input type="number" min={0} max={10} value={cityGroups} onChange={e=>setCityGroups(Number(e.target.value))}/></label><label>Группы страны<input type="number" min={0} max={10} value={countryGroups} onChange={e=>setCountryGroups(Number(e.target.value))}/></label></div></div>}
 </fieldset>
 
 <div className="farm-concurrency"><label htmlFor="farm-concurrency-count">Одновременно</label><select id="farm-concurrency-count" value={concurrency} disabled={active} onChange={e=>setConcurrency(Number(e.target.value))}><option value={1}>1 окно · обычно</option><option value={2}>2 окна</option><option value={3}>3 окна</option><option value={5}>5 окон</option><option value={10}>10 окон</option></select></div>
 {concurrency>1&&<p className="hint">Открываются отдельные экземпляры FB Workspace с независимыми сессиями. При ошибке нужное окно остаётся открытым. Не закрывай главное приложение до синхронизации результатов.</p>}

 <div className="farm-queue-actions"><button type="button" disabled={active||state?.busy||!picked.size||!actions.size} onClick={()=>void run(concurrency>1?'farm-workers-start':'farm-queue-start',JSON.stringify({ids:orderedProfiles.filter(p=>picked.has(p.id)).map(p=>p.id),actions:[...actions],country,cityGroups,countryGroups,concurrency}))}>Старт</button><button type="button" disabled={!status?.running||status?.blocked} onClick={()=>void run(status?.paused?'farm-queue-resume':'farm-queue-pause')}>{status?.paused?'Продолжить':'Пауза'}</button><button type="button" disabled={!status?.running&&!workers?.running} onClick={()=>void run(workers?.running?'automations-stop-all':'farm-queue-stop')}>{workers?.running?'Стоп все окна':'Стоп'}</button></div>
 {manualPending&&<button type="button" disabled={status?.paused||state?.active!==manualLogin?.profileId||state?.activeTab!==manualLogin?.tabId} onClick={()=>void run('farm-manual-login-confirm',manualLogin?.manualRequestId)}>✓ Вход завершён</button>}
 <div className="farm-step-actions"><button type="button" className="farm-skip-profile" disabled={!status?.running} onClick={retryCurrent} title="Остановить текущую попытку и снова запустить только это действие, сохранив профиль и очередь">↻ Повторить действие</button><button type="button" className="farm-skip-profile" disabled={!status?.running} onClick={()=>void run('farm-queue-skip-action')}>Пропустить действие →</button></div>
 <button type="button" className="farm-skip-profile" disabled={!status?.running} onClick={()=>void run('farm-queue-skip-profile')}>Пропустить профиль →</button>
 {!!workers?.workers?.length&&<div className="farm-worker-monitor" aria-label="Монитор независимых окон"><strong>Монитор окон</strong>
 <div className="farm-worker-overview" aria-label="Общая статистика потоков FARM">
  <div className="farm-worker-stats">
   <div className="farm-worker-stat"><b>{counters.total}</b><span>Потоков</span></div>
   <div className="farm-worker-stat"><b>{counters.working}</b><span>Работают</span></div>
   <div className="farm-worker-stat"><b>{counters.completed}</b><span>Готово</span></div>
   <div className="farm-worker-stat"><b>{counters.errors}</b><span>Ошибка</span></div>
  </div>
  <div className="farm-worker-progress" role="img" aria-label={`Завершено ${counters.completed} из ${counters.total}, работают ${counters.working}, ошибок ${counters.errors}`}>
   <span className="farm-worker-progress-done" style={{width:workerPct(counters.completed)}}/>
   <span className="farm-worker-progress-active" style={{width:workerPct(counters.working)}}/>
   <span className="farm-worker-progress-error" style={{width:workerPct(counters.errors)}}/>
  </div>
  {(counters.paused>0||counters.needsHelp>0||counters.stopped>0)&&<small className="farm-worker-stats-extra">{[counters.paused>0?`На паузе: ${counters.paused}`:'',counters.needsHelp>0?`Нужна помощь: ${counters.needsHelp}`:'',counters.stopped>0?`Остановлено: ${counters.stopped}`:''].filter(Boolean).join(' · ')}</small>}
 </div>
 <div className="farm-worker-items">{workers.workers.map(w=><div key={w.id} className={'farm-worker-item'+(w.status==='error'||(w.status==='waiting'&&(w.needsHelp||w.blocked||w.message.includes('Очередь завершена')))?' farm-worker-attention':'')}><div className="farm-worker-line"><b>Поток {w.id}</b><span>{w.status==='completed'?'Готово':w.status==='running'?'Работает':w.status==='saving'?'Сохраняем…':w.status==='booting'?'Открывается':w.status==='waiting'?(w.needsHelp||w.blocked||w.message.includes('Очередь завершена')?'Нужна помощь':'Пауза'):w.status==='stopped'?'Остановлен':'Ошибка'}</span></div><small>{w.profileName||w.profileId||'—'} · {w.kind==='loginfbmanualmobile'?'Логин FB 📱':w.kind?.toUpperCase()||'FARM'} · {w.index}/{w.total}</small><small title={w.error||w.message}>{w.error||w.message||'Ожидаем обновления…'}</small><div className="farm-worker-buttons"><button type="button" disabled={!w.alive} onClick={()=>void run('farm-workers-control',JSON.stringify({id:w.id,action:'open'}))}>Открыть</button><button type="button" disabled={!w.alive||w.blocked||['completed','saving','error','stopped'].includes(w.status)} onClick={()=>void run('farm-workers-control',JSON.stringify({id:w.id,action:w.paused?'resume':'pause'}))}>{w.paused?'Продолжить':'Пауза'}</button><button type="button" disabled={!w.alive||['completed','saving','error','stopped'].includes(w.status)} onClick={()=>retryWorker(w)} title="Повторить текущую задачу в этом потоке">↻ Повтор</button><button type="button" disabled={!w.alive||['completed','saving','error','stopped'].includes(w.status)} onClick={()=>void run('farm-workers-control',JSON.stringify({id:w.id,action:'skip-action'}))}>Проп. шаг</button><button type="button" disabled={!w.alive||['booting','completed','saving','error','stopped'].includes(w.status)} onClick={()=>void run('farm-workers-control',JSON.stringify({id:w.id,action:'skip-profile'}))}>Проп. профиль</button><button type="button" disabled={!w.alive||['completed','saving','error','stopped'].includes(w.status)} onClick={()=>void run('farm-workers-control',JSON.stringify({id:w.id,action:'stop'}))}>Стоп</button><button type="button" disabled={!w.alive} onClick={()=>void run('farm-workers-control',JSON.stringify({id:w.id,action:'close'}))}>Закрыть</button></div></div>)}</div></div>}
 {state?.farmRunReport&&<FarmReportTable report={state.farmRunReport} orderedProfiles={orderedProfiles} run={run}/>}
 {!!status?.total&&<p className="hint">Обработано действий: {status.index} / {status.total}</p>}
 {state?.farmWorkerMode&&state?.farmAssistance?.needed&&<p className="farm-queue-warning" role="alert">Нужна помощь: {state.farmAssistance.message} {status?.kind==='loginfbmanualmobile'?'Пройди капчу в этом окне. После неё вход продолжится сам.':'Вкладки HOT, навигация и заполнение доступны.'} Остальные окна продолжают работать.</p>}
 {status?.blocked&&<p className="farm-queue-warning">Действие не подтверждено. Проверь результат на сайте и нажми «Повторить действие» или пропусти шаг.</p>}
 {status?.message&&<p role="status" className="hint">{status.message}</p>}
 {!!status?.log.length&&<div ref={log} className="setup-log" role="log" aria-label="Журнал FARM">{status.log.map(item=><div key={item.id}>{item.message}</div>)}</div>}

 </section>}</>;
}


