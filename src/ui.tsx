import {CookieAppend} from './CookieAppend';
import {FarmQueueControl} from './FarmQueueControl';
import {FarmControl} from './FarmControl';
import {batchNames,remainingDraft,selectedRows} from './profile-guards.mjs';
import {sortProfilesByCreation} from './profile-order.mjs';
import {parseFacebookData} from './facebook-data.mjs';
import {SetupControl} from './SetupControl';
import React,{useEffect,useState,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import type {State,Profile} from './types';
import './ui.css';
import {ProfileSelection} from './ProfileSelection';
import {TotpBar} from './TotpBar';
import {webURL,parseLinkList,filterProfiles,missingProfileNames,MAX_PROFILES} from './policy.mjs';
import {ProxyLibrary} from './ProxyLibrary';
import {isFacebookPost} from './fast.mjs';
import {getPresets,buildFingerprint,getDefaultPreset,randomFingerprint,getTimezones,getGeoDefaults,getGeoCodes} from './fingerprint.mjs';
type Editor=Profile & {mobileOnCreate?:boolean;facebookDataText?:string;proxyChoice?:string;proxyIds?:string[];proxyText?:string;proxyName?:string;fingerprintPreset?:string;fingerprintTimezone?:string;useFingerprint?:boolean;group?:string;};
function App(){
 const [updatesOpen,setUpdatesOpen]=useState(false);
 const updatesArea=useRef<HTMLDivElement>(null),updatesTrigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!updatesOpen)return;
  updatesArea.current?.querySelector<HTMLButtonElement>('.update-close')?.focus();
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){setUpdatesOpen(false);updatesTrigger.current?.focus();}};
  const outside=(event:PointerEvent)=>{if(!updatesArea.current?.contains(event.target as Node))setUpdatesOpen(false);};
  document.addEventListener('keydown',key);document.addEventListener('pointerdown',outside);
  return ()=>{document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside);};
 },[updatesOpen]);
 const [stopButtonStatus,setStopButtonStatus]=useState('');
 useEffect(()=>{
  if(!stopButtonStatus||stopButtonStatus==='Останавливаю…')return;
  const timer=setTimeout(()=>setStopButtonStatus(''),2500);
  return ()=>clearTimeout(timer);
 },[stopButtonStatus]);
 async function stopAllAutomations(){
  setStopButtonStatus('Останавливаю…');
  try{
   const ok=await window.workspace.command('automations-stop-all');
   setStopButtonStatus(ok===false?'Проверь остановку':'Готово, всё остановлено');
  }catch{setStopButtonStatus('Не удалось — повтори');}
 }

 const [profileSecrets,setProfileSecrets]=useState<Record<string,string>>({});
 const [profileLogins,setProfileLogins]=useState<Record<string,string>>({});
 const [now,setNow]=useState(Date.now());
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),30000);return ()=>clearInterval(timer);},[]);
 const [toolsExpanded,setToolsExpanded]=useState(()=>{try{return localStorage.getItem('profile-tools-expanded')==='true';}catch{return false;}});
 useEffect(()=>{try{localStorage.setItem('profile-tools-expanded',String(toolsExpanded));}catch{}},[toolsExpanded]);
 const [newestFirst,setNewestFirst]=useState(()=>{try{return localStorage.getItem('profiles-newest-first')==='true';}catch{return false;}});
 useEffect(()=>{try{localStorage.setItem('profiles-newest-first',String(newestFirst));}catch{}},[newestFirst]);
 const [sidebar,setSidebar]=useState<'profiles'|'proxies'>('profiles');
 const tabStrip=useRef<HTMLDivElement>(null);

 const [s,setS]=useState<State|null>(null),[error,setError]=useState(''),[url,setURL]=useState('');
 const [dismissedNotice,setDismissedNotice]=useState('');
 const [cacheToast,setCacheToast]=useState('');
 useEffect(()=>window.workspace.onCacheProgress?.(setCacheToast),[]);
 useEffect(()=>{
  const message=s?.cacheCleanupMessage||'';
  if(!message)return;
  setCacheToast(message);
  // During a long cleanup, keep progress visible; final reports vanish after 10 seconds.
  if(message.startsWith('Очистка кэша:'))return;
  const timer=setTimeout(()=>setCacheToast(''),10000);
  return ()=>clearTimeout(timer);
 },[s?.cacheCleanupMessage]);
 useEffect(()=>{const id=s?.active;if(!id)return;let active=true;window.workspace.command('2fa-secret-read').then(secret=>{if(active&&typeof secret==='string')setProfileSecrets(prev=>({...prev,[id]:secret}));}).catch(()=>{});return()=>{active=false;};},[s?.active,s?.twoFactorSecretVersion]);

 const [linkDrafts,setLinkDrafts]=useState<Record<string,string>>({}),[opening,setOpening]=useState(false);
 const [filtersOpen,setFiltersOpen]=useState(false);
 const [geo,setGeo]=useState('all'),[group,setGroup]=useState('all');
 const [query,setQuery]=useState(''),[editor,setEditor]=useState<Editor|null>(null),[saving,setSaving]=useState(false),[drag,setDrag]=useState<string|null>(null),[drop,setDrop]=useState(''),[checked,setChecked]=useState<Set<string>>(new Set()),[bulkEditor,setBulkEditor]=useState<Partial<Editor>|null>(null),[bulkMode,setBulkMode]=useState(false),[bulkProxyIds,setBulkProxyIds]=useState<string[]>([]);
 const profileIndex=React.useMemo(()=>new Map(s?.profiles.map((p,i)=>[p.id,i])),[s?.profiles]);
 useEffect(()=>{
  if(!s)return;
  setChecked(prev=>{
   const next=new Set([...prev].filter(id=>profileIndex.has(id)));
   return next.size===prev.size?prev:next;
  });
 },[profileIndex]);
 useEffect(()=>{const off=window.workspace.subscribe(setS);window.workspace.state().then(setS).catch(e=>setError(String(e)));return off;},[]);
 useEffect(()=>{if(s)setURL(s.url);},[s?.url,s?.active]);
 useEffect(()=>{const last=s?.tabs.at(-1);const target=last?.id===s?.activeTab?'.tab-add':'.tab-active';tabStrip.current?.querySelector(target)?.scrollIntoView({block:'nearest',inline:'nearest'});},[s?.activeTab]);
 const [fillStatus,setFillStatus]=useState('');
 useEffect(()=>{setFillStatus('');},[s?.active,s?.activeTab]);
 const run=async(action:string,value?:string)=>{setError('');try{await window.workspace.command(action,value);return true;}catch(e){setError(String(e));return false;}};
 const selected=s?.profiles.find(p=>p.id===s.active);
 const links=s?.active?linkDrafts[s.active]||'':'';
 const linkLines=links.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 const linkCount=linkLines.filter(line=>!!webURL(line)).length;
 const invalidCount=linkLines.length-linkCount;
 const openLinks=async(all=false)=>{if(!s?.active||all&&!visible.length)return;try{parseLinkList(links);}catch(e){setError(String(e));return;}setOpening(true);try{const ids=all?visible.map(p=>p.id):[s.active];await run(all?'tabs-open-all':'tabs-open',JSON.stringify({profileId:s.active,links,ids}));}finally{setOpening(false);}};
 useEffect(()=>{const fit=()=>{const h=Math.ceil(document.querySelector('header')?.getBoundingClientRect().height||0);if(h&&document.documentElement.style.getPropertyValue('--chrome')!==h+'px'){document.documentElement.style.setProperty('--chrome',h+'px');void window.workspace.command('ui-layout').catch(()=>{});}};fit();const ro=new ResizeObserver(fit);const el=document.querySelector('header');if(el)ro.observe(el);window.addEventListener('resize',fit);return()=>{ro.disconnect();window.removeEventListener('resize',fit);};},[s?.mobile,s?.geoAutomation?.running,s?.tabs.length,s?.fanPage?.message,s?.proMode?.message,s?.businessManager?.message]);
const orderedProfiles:Profile[]=sortProfilesByCreation(s?.profiles||[],newestFirst);
const visible:Profile[]=filterProfiles(orderedProfiles,query,geo,'all').filter((p:Profile)=>group==='all'||(p.group||'')===group);
 const [hiddenScope,setHiddenScope]=useState('');
 const scopeKey=checked.size?JSON.stringify([sidebar,query,geo,group,newestFirst,[...checked],visible.filter(p=>checked.has(p.id)).map(p=>p.id)]):'';
 const includeHidden=!!scopeKey&&hiddenScope===scopeKey;
 const {rows:targets,visibleCount,hiddenCount}=selectedRows(visible,orderedProfiles,checked,includeHidden);
 const targetIds:string[]=targets.map((p:Profile)=>p.id);
 const scopeCount=targetIds.length;
 const selectionChanged=targetIds.join(',');
 const previousScope=useRef(selectionChanged);
 useEffect(()=>{
  if(previousScope.current!==selectionChanged)setBulkEditor(null);
  previousScope.current=selectionChanged;
  if(!includeHidden)setHiddenScope('');
 },[selectionChanged,includeHidden]);
 function resetSelection(){setChecked(new Set());setHiddenScope('');setBulkEditor(null);}
 let proposed:string[]=[],bulkWarning='';
 if(bulkEditor?.name?.trim())try{proposed=batchNames(bulkEditor.name,scopeCount);}catch(error){bulkWarning=(error as Error).message;}
 if(bulkEditor?.geo&&bulkEditor.geo.length!==2)bulkWarning='Гео — две латинские буквы или пустое поле.';
 const missingNames=missingProfileNames(s?.profiles||[],query);
 const filtered=!!query.trim()||geo!=='all'||group!=='all';
 const geos=[...new Set((s?.profiles||[]).map(p=>p.geo).filter((v):v is string=>!!v))].sort();
 const saveEdit=async()=>{
  if(!editor||saving)return;setSaving(true);setError('');
  try{
   if(editor.id){if(await run('edit',JSON.stringify(editor)))setEditor(null);void run('editor-open','off');}
   else{
    await window.workspace.command('creation-report-reset');
    const {facebookDataText:ignored,...draft}=editor;
    const fields={...draft,geo:draft.geo?.trim().toUpperCase()||'US',useFingerprint:true,fingerprint:undefined,fingerprintPreset:undefined,fingerprintTimezone:undefined};
    if(bulkMode){
      const lines=(editor.facebookDataText||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
      if(!lines.length)throw Error('Вставь хотя бы одну строку данных.');
      const base=editor.name.trim()||'FB';
      const names=batchNames(base,lines.length);
      const room=MAX_PROFILES-(s?.profiles.length??0);
      if(lines.length>room)throw Error('Свободных мест '+room+'. В списке '+lines.length+'. Ничего не добавлено.');
      for(const [i,line] of lines.entries()){
       try{parseFacebookData(line,{allowInvalidCookies:true});}
       catch{throw Error('Проверь строку '+(i+1)+'. Ничего не добавлено.');}
      }
      let completed=0;
      const proxyPool=[...bulkProxyIds];
      const presets=[...getPresets()];
      for(let i=presets.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[presets[i],presets[j]]=[presets[j],presets[i]];}
      try{for(let i=0;i<lines.length;i++){
       const line=lines[i];
       const p=parseFacebookData(line,{allowInvalidCookies:true});
       const name=names[i];
       const proxyChoice=proxyPool.length?proxyPool[i%proxyPool.length]:'';
       const preset=presets[i%presets.length];
       const id=await window.workspace.command('create',JSON.stringify({...fields,name,proxyChoice,fingerprintPreset:preset.id,useFingerprint:true,cookiesText:p.cookiesText,cookieWarning:p.cookieWarning,login:p.login,password:p.password,secret:p.secret,accountData:line}));
       if(typeof id!=='string')throw Error('Нет подтверждения сохранения.');
       completed++;
       if(p.secret)setProfileSecrets(prev=>({...prev,[id]:p.secret}));

      }}catch(error){
       if(!completed)throw error;
       setEditor(current=>current?{...current,...remainingDraft(lines,names,completed)}:current);
       const offset=completed%proxyPool.length;
       if(offset)setBulkProxyIds([...proxyPool.slice(offset),...proxyPool.slice(0,offset)]);
       throw Error('Сохранено '+completed+' из '+lines.length+'. В форме остались неподтверждённые строки. '+(error instanceof Error?error.message:''));
      }
     }else{
      const parsed=parseFacebookData(editor.facebookDataText||'',{allowInvalidCookies:true});
      const id=await window.workspace.command('create',JSON.stringify({...fields,fingerprintPreset:getPresets()[Math.floor(Math.random()*getPresets().length)].id,cookiesText:parsed.cookiesText,cookieWarning:parsed.cookieWarning,login:parsed.login,password:parsed.password,secret:parsed.secret,accountData:editor.facebookDataText||''}));
      if(typeof id==='string'){
       setProfileSecrets(previous=>({...previous,[id]:parsed.secret}));

      }
     }
    setEditor(null);void run('editor-open','off');setQuery('');setGeo('all');
   }
  }catch(e){setError(e instanceof Error?e.message:'Не удалось создать профиль.');}
  finally{setSaving(false);}
 };
 useEffect(()=>{
  if(!s)return;
  const present=new Set(s.profiles.map(p=>p.id));
  const retain=(previous:Record<string,string>)=>{
   const removed=Object.keys(previous).filter(id=>!present.has(id));
   if(!removed.length)return previous;
   const next={...previous};for(const id of removed)delete next[id];return next;
  };
  setProfileSecrets(retain);setProfileLogins(retain);
 },[s?.profiles]);
 const update=s?.desktopUpdate;
 const updateBusy=update?.status==='checking'||update?.status==='downloading';
 return <><aside><div className="sidebar-topline">
 <div className="global-controls"><button className={'fast-toggle '+(s?.fast?'fast-on':'')} aria-pressed={s?.fast||false} disabled={!s||s.busy} title="Без изображений и медиа. Применяется ко всем профилям с перезагрузкой." onClick={()=>run('fast',s?.fast?'off':'on')}>⚡ Fast {s?.fast?(isFacebookPost(s.url)?'· пост':'ON'):'OFF'}</button><div className="page-zoom" role="group" aria-label="Масштаб программы и всех профилей" title={s?.zoomBusy?'Масштаб можно менять после остановки автоматизации':'Увеличивает весь интерфейс и страницы всех профилей; сохраняется после перезапуска'}><button disabled={!s||s.busy||s.zoomBusy} aria-pressed={s?.pageZoomMode!=='large'} onClick={()=>run('page-zoom','normal')} title="Обычный масштаб" aria-label="Обычный масштаб">100%</button><button disabled={!s||s.busy||s.zoomBusy} aria-pressed={s?.pageZoomMode==='large'} onClick={()=>run('page-zoom','large')} title="Увеличить интерфейс и страницы на 30%" aria-label="Крупнее на 30 процентов">130%</button></div><span className="memory-count" title="Профилей в памяти" aria-label={"Профилей в памяти: "+(s?.awake.length||0)}>▣ {s?.awake.length||0}</span></div><button className="studio-launch" title="Запись действий для ChatGPT" onClick={()=>void window.workspace.studio("open")}>● Запись</button></div>
 <div className="sidebar-tabs"><button disabled={!!editor||!!bulkEditor||saving} aria-pressed={sidebar==='profiles'} onClick={()=>setSidebar('profiles')}>Аккаунты</button><button disabled={!!editor||!!bulkEditor||saving} aria-pressed={sidebar==='proxies'} onClick={()=>setSidebar('proxies')}>База прокси · {s?.savedProxies.length||0}</button></div>
 {sidebar==='proxies'?<ProxyLibrary state={s} run={run}/>:<>
 <div className="section">ПРОФИЛИ <span>{filtered?`${visible.length} / `:''}{s?.profiles.length||0}</span></div>
 {missingNames.length>0&&<div className="profile-search-missing" role="status" title={missingNames.join('\n')}>Не найдено ({missingNames.length}): {missingNames.join(', ')}</div>}
 <div className="profile-search-row"><textarea className="search" aria-label="Поиск профилей — одно название или список по строкам" placeholder="Название или список по строкам…" rows={/[\r\n]/.test(query)?2:1} spellCheck={false} value={query} onChange={e=>setQuery(e.target.value)}/><div className="profile-search-buttons"><button type="button" className={'profile-filter-toggle'+(geo!=='all'||group!=='all'?' has-filters':'')} aria-label="Фильтры профилей" title={filtersOpen?'Скрыть фильтры':'Показать фильтры'} aria-expanded={filtersOpen} aria-controls="profile-filter-panel" onClick={()=>setFiltersOpen(v=>!v)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 4h18l-7 8v7l-4 2V12z"/></svg></button><button className="profile-order-toggle" aria-pressed={newestFirst} aria-label={newestFirst?'Сначала новые. Переключить на старые':'Сначала старые. Переключить на новые'} title={newestFirst?'Сначала новые — нажми, чтобы показать старые':'Сначала старые — нажми, чтобы показать новые'} onClick={()=>setNewestFirst(v=>!v)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={newestFirst?'M12 4v16M5 13l7 7 7-7':'M12 20V4M5 11l7-7 7 7'}/></svg></button>{query.length>0&&<button type="button" className="profile-search-clear" onClick={()=>setQuery('')}>Очистить</button>}</div></div>
 <div id="profile-filter-panel" hidden={!filtersOpen}><div className="filters"><select aria-label="Фильтр гео" value={geo} onChange={e=>setGeo(e.target.value)}><option value="all">Все гео</option><option value="">Без гео</option>{[...new Set([...geos,...(geo&&geo!=='all'?[geo]:[])])].sort().map(code=><option key={code} value={code}>{code}</option>)}</select>
<select aria-label="Фильтр группы" value={group} onChange={e=>setGroup(e.target.value)}><option value="all">Все группы</option><option value="">Без группы</option><option value="farm">Фарм / Реклама</option><option value="comments">Комменты</option></select></div>
 
 {filtered&&<button className="reset" onClick={()=>{setQuery('');setGeo('all');setGroup('all');}}>Сбросить фильтры</button>}
 </div>
 <nav>{visible.map(p=>{const i=profileIndex.get(p.id)??-1;
 const proxyName=p.proxy?s?.savedProxies.find(item=>item.id===p.proxyPresetId)?.name:undefined;
 const check=p.proxyCheck;
 const stale=check?.checkedAt!==undefined&&now-check.checkedAt>300000;
 const status=!p.proxy?'off':stale?'unknown':check?.status||'unknown';
 const flag=check?.country&&status==='ok'?String.fromCodePoint(...[...check.country].map(c=>127397+c.charCodeAt(0))):'';
 const label=status==='off'?'Без прокси':status==='checking'?'Проверка…':status==='ok'?`Проверен ${flag} ${check?.country}`:status==='error'?'Не удалось проверить':'Прокси · не проверен';
 const detail=(check?.checkedAt?'Последняя проверка: '+new Date(check.checkedAt).toLocaleTimeString()+'. ':'')+(status==='ok'?'Выходной IP: '+check?.ip+'. Страна по данным IPWhois.':check?.message||'Проверить подключение и страну выходного IP.');
 return <div className="profile-row" key={p.id}><input type="checkbox" className="profile-check" aria-label={'Отметить '+p.name} checked={checked.has(p.id)} disabled={s!.busy||!!editor||saving} onChange={e=>{const next=new Set(checked);if(e.target.checked)next.add(p.id);else next.delete(p.id);setChecked(next);}}/><button disabled={s!.busy||!!editor} draggable={false} title={p.note||'Порядок по времени добавления'}
 onDragStart={e=>{setDrag(p.id);e.dataTransfer.setData('text/plain',p.id);e.dataTransfer.effectAllowed='move';}}
 onDragEnd={()=>{setDrag(null);setDrop('');}}
 onDragOver={e=>{if(!drag||filtered||drag===p.id)return;e.preventDefault();const r=e.currentTarget.getBoundingClientRect();setDrop(p.id+(e.clientY<r.top+r.height/2?':before':':after'));}}
 onDrop={e=>{e.preventDefault();if(drag&&drag!==p.id&&!filtered){const r=e.currentTarget.getBoundingClientRect();void run('move',JSON.stringify({id:drag,target:p.id,position:e.clientY<r.top+r.height/2?'before':'after'}));}setDrag(null);setDrop('');}}
 className={'profile '+(s!.active===p.id?'selected ':'')+(drop===p.id+':before'?'drop-before':drop===p.id+':after'?'drop-after':'')}
 onClick={()=>run('switch',p.id)}><span className="avatar">{p.geo||'—'}</span><span>{p.name}{p.note&&<span className="note-preview">{p.note}</span>}<small>{p.group==='farm'?'Фарм · ':p.group==='comments'?'Комм · ':''}{p.gender==='female'?'Ж · ':p.gender==='male'?'М · ':''}{s!.active===p.id?'Открыт':s!.awake.includes(p.id)?'В памяти':'Спит'}</small></span><kbd>{i<9?'⌘'+(i+1):''}</kbd></button>{s!.active===p.id&&<button className="profile-pencil" title="Редактировать профиль" aria-label={'Редактировать '+p.name} disabled={s!.busy||!!editor} onClick={()=>{setBulkMode(false);setEditor({...p,geo:p.geo||'',gender:p.gender||'',note:p.note||'',group:p.group||'',proxyChoice:p.proxyPresetId||(p.proxy?'current':''),proxyName:s?.savedProxies.find(item=>item.id===p.proxyPresetId)?.name||'',proxyText:'',fingerprintPreset:p.fingerprint?.preset||getDefaultPreset().id,fingerprintTimezone:p.fingerprint?.timezone||getDefaultPreset().timezone,useFingerprint:!!p.useFingerprint});void run('editor-open','on');}}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z"/></svg></button>}{s!.active===p.id&&<button className="profile-trash" title="Удалить профиль" aria-label={'Удалить '+p.name} disabled={s!.busy||!!editor} onClick={()=>run('delete',p.id)}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg></button>}<div className="proxy-indicator"><span className={'proxy-dot proxy-'+status} aria-hidden="true"/><span className="proxy-status" title={detail}>{label}</span>{proxyName&&<span className="profile-proxy-name" title={proxyName}>· {proxyName}</span>}{p.proxy&&<button disabled={s!.busy||status==='checking'} title={detail} aria-label={'Проверить прокси '+p.name} onClick={()=>run('proxy-check',p.id)}>↻</button>}</div></div>;})}
 {!visible.length&&<p className="hint">{filtered?'Ничего не найдено.':'Пока нет профилей.'}</p>}</nav>
 {filtered&&<p className="hint">Для перетаскивания сбрось фильтры. ⌘1–9 следуют общему порядку.</p>}
 {!!s?.creationWarnings?.length&&<div className="creation-report" role="status"><b>Замечания при создании: {s.creationWarnings.length}</b><div>{s.creationWarnings.map((row,i)=><div key={i}>{row.name} · {row.reason}</div>)}</div><button type="button" disabled={saving} onClick={()=>void run('creation-report-reset')}>Скрыть</button></div>}
 {editor?<form className="editor" onMouseDown={e=>{if(!(e.target as HTMLElement).closest('button'))void run('ui-focus');}} onSubmit={e=>{e.preventDefault();void saveEdit();}}>{!editor.id?(<div className="create-profile-row">
<div><label htmlFor="editName">Название</label><input id="editName" value={editor.name} maxLength={60} onChange={e=>setEditor({...editor,name:e.target.value})}/></div>
<div><label htmlFor="geo">Geo</label><input id="geo" value={editor.geo||''} maxLength={2} placeholder="US" autoComplete="off" onMouseDown={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()} onFocus={()=>void run('ui-focus')} onChange={e=>setEditor({...editor,geo:e.target.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,2)})}/></div>
<div><label htmlFor="group">Группа</label><select id="group" title={editor.group==='farm'?'Фарм / Реклама':editor.group==='comments'?'Комменты':'Без группы'} value={editor.group||''} onChange={e=>setEditor({...editor,group:e.target.value})}><option value="">Без группы</option><option value="farm">Фарм / Реклама</option><option value="comments">Комменты</option></select></div>
</div>):<><label htmlFor="editName">Название</label><input id="editName" value={editor.name} maxLength={60} onChange={e=>setEditor({...editor,name:e.target.value})}/><label htmlFor="geo">Гео · две буквы</label><input id="geo" value={editor.geo||''} maxLength={2} placeholder="AU" autoComplete="off" onMouseDown={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()} onFocus={()=>void run('ui-focus')} onChange={e=>{const g=e.target.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,2);const def=getGeoDefaults(g);const preset=editor.fingerprintPreset||editor.fingerprint?.preset||getDefaultPreset().id;const fp=buildFingerprint(preset,{timezone:def?.tz,languages:def?.langs,acceptLanguage:def?.accept});setEditor({...editor,geo:g,fingerprint:fp,fingerprintPreset:preset,fingerprintTimezone:fp.timezone});}}/><label htmlFor="gender">Пол</label><select id="gender" value={editor.gender||''} onChange={e=>setEditor({...editor,gender:e.target.value})}><option value="">Не указан</option><option value="female">Женский</option><option value="male">Мужской</option></select><label htmlFor="note">Заметка</label><textarea id="note" rows={1} maxLength={1000} value={editor.note||''} placeholder="Короткая заметка" onChange={e=>setEditor({...editor,note:e.target.value})}/>
<label htmlFor="group">Группа</label><select id="group" value={editor.group||''} onChange={e=>setEditor({...editor,group:e.target.value})}><option value="">Без группы</option><option value="farm">Фарм / Реклама</option><option value="comments">Комменты</option></select><label className="editor-check"><input type="checkbox" checked={!!editor.useFingerprint} onChange={e=>setEditor({...editor,useFingerprint:e.target.checked})}/><span>Маска браузера</span></label>
{editor.useFingerprint&&<><label htmlFor="fpPreset">Маска браузера</label><select id="fpPreset" value={editor.fingerprintPreset||editor.fingerprint?.preset||getDefaultPreset().id} onChange={e=>{const preset=e.target.value;const fp=buildFingerprint(preset,{timezone:editor.fingerprintTimezone||editor.fingerprint?.timezone});setEditor({...editor,fingerprintPreset:preset,fingerprint:fp,fingerprintTimezone:fp.timezone});}}>{getPresets().map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select><label htmlFor="fpTimezone">Часовой пояс</label><input id="fpTimezone" list="timezones" value={editor.fingerprintTimezone||''} placeholder="America/New_York" maxLength={64} onChange={e=>{const tz=e.target.value;const preset=editor.fingerprintPreset||editor.fingerprint?.preset||getDefaultPreset().id;const fp=buildFingerprint(preset,{timezone:tz||undefined});setEditor({...editor,fingerprintTimezone:tz,fingerprint:fp});}}/><datalist id="timezones"><option value="America/New_York"/><option value="America/Chicago"/><option value="America/Denver"/><option value="America/Los_Angeles"/><option value="Europe/London"/><option value="Europe/Berlin"/><option value="Europe/Moscow"/><option value="Europe/Paris"/><option value="Asia/Tokyo"/><option value="Asia/Shanghai"/><option value="Australia/Sydney"/><option value="UTC"/></datalist></>}</>}{!bulkMode&&<><label htmlFor="proxyChoice">Прокси</label><select id="proxyChoice" value={editor.proxyChoice||''} onChange={e=>setEditor({...editor,proxyChoice:e.target.value})}><option value="">Без прокси</option>{editor.proxyChoice==='current'&&<option value="current">Текущий прокси</option>}{s?.savedProxies.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></>}
{bulkMode&&<section className="editor-proxies" aria-label="Прокси"><div className="editor-proxy-heading"><span>Прокси{bulkProxyIds.length>0?` · ${bulkProxyIds.length}`:''}</span><button className="proxy-none" type="button" aria-pressed={!bulkProxyIds.length} onClick={()=>setBulkProxyIds([])}>Без прокси</button></div><div className="bulk-proxies">{s?.savedProxies.map(p=><label key={p.id} className="proxy-check" title={p.name}><input type="checkbox" checked={bulkProxyIds.includes(p.id)} onChange={e=>setBulkProxyIds(e.target.checked?[...bulkProxyIds,p.id]:bulkProxyIds.filter(id=>id!==p.id))}/><span>{p.name}</span></label>)}</div></section>}
{editor.id&&<CookieAppend key={editor.id} profileId={editor.id} disabled={saving||!!s?.busy} onBusy={setSaving}/>}
{!editor.id&&<><label className="editor-check"><input type="checkbox" disabled={saving} checked={!!editor.mobileOnCreate} onChange={e=>setEditor({...editor,mobileOnCreate:e.target.checked})}/><span>Мобильный Facebook</span></label><label htmlFor="cookiesImport">{bulkMode?'Данные · 1 строка = 1 профиль':'Данные Facebook'}</label><textarea id="cookiesImport" rows={bulkMode?4:2} maxLength={bulkMode?5000000:65536} autoComplete="off" spellCheck={false} disabled={saving} value={editor.facebookDataText||''} placeholder="Логин | пароль | cookies…" onChange={e=>setEditor({...editor,facebookDataText:e.target.value})}/></>}<div className="actions"><button disabled={saving||s?.busy||!editor.name.trim()} type="submit">Сохранить</button><button disabled={saving} type="button" onClick={()=>{setEditor(null);setBulkMode(false);void run('editor-open','off');}}>Отмена</button></div></form>:<>
<div className="profile-action-grid" role="group" aria-label="Действия с профилями">
<ProfileSelection visible={visible} checked={checked} disabled={!s||s.busy||saving||!!bulkEditor} onSelect={setChecked}/>
<button className="profile-action" title="Создать один или несколько профилей" disabled={s?.busy} onClick={()=>{setBulkMode(true);setBulkProxyIds([]);setEditor({id:'',name:'FB1',geo:'US',gender:'',note:'',group:'',proxyChoice:'',proxyName:'',proxyText:'',useFingerprint:true,facebookDataText:''});void run('editor-open','on');}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="8" cy="7" r="3"/><path d="M2 20v-2a6 6 0 0 1 12 0v2m2-16a3 3 0 0 1 0 6m2 4a5 5 0 0 1 4 4v2"/></svg><span>Создать</span></button>
<button className="profile-action" title="Импорт профилей из файла" disabled={!s||s.busy} onClick={()=>run('profiles-import')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/></svg><span>Импорт</span></button>
<button className="profile-action" disabled={!s||s.busy||saving||(checked.size?!scopeCount:!s.active)} title="Экспорт отмеченных профилей; если ничего не отмечено — текущего" onClick={()=>run('profiles-export',JSON.stringify(checked.size?targetIds:[s?.active]))}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M4 16v5h16v-5"/></svg><span>Экспорт</span></button>
<SetupControl state={s} run={run} orderedProfiles={orderedProfiles} visibleProfiles={visible} />
<FarmQueueControl state={s} run={run} orderedProfiles={orderedProfiles} visibleProfiles={visible} />
</div>
{checked.size>0&&<div className="bulk-bar">
 {hiddenCount>0&&<div className="scope-warning">
  <span>На экране {visibleCount} · Скрыто {hiddenCount}</span>
  <label><input type="checkbox" checked={includeHidden} disabled={saving||s?.busy} onChange={e=>setHiddenScope(e.target.checked?scopeKey:'')}/> Включить скрытые</label>
 </div>}
 <span>Выбрано: {scopeCount}</span>
 <button className="bulk-icon" title="Редактировать выбранные профили" aria-label="Редактировать выбранные профили" disabled={!scopeCount||s?.busy||saving} onClick={()=>setBulkEditor({group:'',geo:'',proxyChoice:'',proxyIds:[]})}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z"/></svg></button>
 <button className="bulk-icon bulk-delete" title="Удалить выбранные профили" aria-label="Удалить выбранные профили" disabled={!scopeCount||s?.busy||saving||!!bulkEditor} onClick={()=>run('bulk-delete',JSON.stringify(targetIds))}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg></button>
 <button disabled={s?.busy||saving} onClick={resetSelection}>Снять</button>
</div>}
{bulkEditor&&scopeCount>0&&<form className="bulk-form" onSubmit={async e=>{e.preventDefault();if(!scopeCount||bulkWarning||saving||s?.busy)return;setSaving(true);try{if(await run('bulk-edit',JSON.stringify({...bulkEditor,ids:targetIds}))){resetSelection();}}finally{setSaving(false);}}}><label>Название</label><input value={bulkEditor.name||''} placeholder="FB 1 FARM" maxLength={60} onChange={e=>setBulkEditor({...bulkEditor,name:e.target.value})}/>{bulkWarning?<p className="bulk-warning" role="alert">{bulkWarning}</p>:proposed.length?<div className="bulk-preview">{targets.map((p:Profile,i:number)=>i<3||i===scopeCount-1?<div key={p.id}>{p.name} → {proposed[i]}</div>:i===3?<div key="more">…</div>:null)}</div>:<p className="hint">Пустое поле оставит имена без изменений.</p>}<label>Группа</label><select value={bulkEditor.group||''} onChange={e=>setBulkEditor({...bulkEditor,group:e.target.value})}><option value="">Не менять</option><option value="farm">Фарм / Реклама</option><option value="comments">Комменты</option><option value="clear">Очистить</option></select>
<label>Гео</label><input maxLength={2} value={bulkEditor.geo||''} placeholder="не менять" autoComplete="off" onFocus={()=>void run('ui-focus')} onChange={e=>setBulkEditor({...bulkEditor,geo:e.target.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,2)})}/>
<section className="editor-proxies" aria-label="Прокси для выбранных аккаунтов"><div className="editor-proxy-heading"><span>Прокси · {bulkEditor.proxyIds?.length||0}</span><button className="proxy-none" type="button" aria-pressed={!bulkEditor.proxyChoice} onClick={()=>setBulkEditor({...bulkEditor,proxyChoice:'',proxyIds:[]})}>Не менять</button><button className="proxy-none" type="button" aria-pressed={bulkEditor.proxyChoice==='none'} onClick={()=>setBulkEditor({...bulkEditor,proxyChoice:'none',proxyIds:[]})}>Без прокси</button></div><div className="bulk-proxies">{s?.savedProxies.map(p=><label key={p.id} className="proxy-check" title={p.name}><input type="checkbox" checked={bulkEditor.proxyIds?.includes(p.id)||false} onChange={e=>setBulkEditor({...bulkEditor,proxyChoice:'pool',proxyIds:e.target.checked?[...(bulkEditor.proxyIds||[]),p.id]:(bulkEditor.proxyIds||[]).filter(id=>id!==p.id)})}/><span>{p.name}</span></label>)}</div><p className="hint">{bulkEditor.proxyChoice==='pool'?'По порядку аккаунтов в списке, прокси — в порядке выбора, по кругу.':bulkEditor.proxyChoice==='none'?'У выбранных аккаунтов прокси будут убраны.':'Текущие прокси сохранятся.'}</p></section>
<div className="actions"><button type="submit" disabled={!!bulkWarning||saving||s?.busy||(bulkEditor.proxyChoice==='pool'&&!bulkEditor.proxyIds?.length)}>Применить к {scopeCount}</button><button type="button" onClick={()=>setBulkEditor(null)}>Отмена</button></div></form>}
</>}
 
 </>}
 {s?.automationStopMessage&&/^(Нет подтверждения|Остановка не подтверждена)/.test(s.automationStopMessage)&&<div className="scope-warning" role="alert">{s.automationStopMessage}</div>}
 <div className="sidebar-quick-actions"><button className="stop-all-automations" title="Остановить все автоматизации" aria-label="Остановить все автоматизации" disabled={!s||stopButtonStatus==='Останавливаю…'} aria-live="polite" onClick={()=>void stopAllAutomations()}>{stopButtonStatus||'■ Стоп все'}</button>
 <button className="clear-all-cache" disabled={!s||s.busy||s.zoomBusy||!s.profiles.length} title="Проверить и очистить временные кэш-файлы всех профилей. Для открытых профилей некоторые каталоги пропускаются. Cookies и данные сайтов сохраняются." onClick={()=>void run('cache-clear-all')}>Очистить кеш</button></div>
 <div className="sidebar-bottom-line" ref={updatesArea}>
 {updatesOpen&&<section className="update-popover" role="dialog" aria-labelledby="update-heading">
  <div className="update-heading"><strong id="update-heading">Обновления</strong><button type="button" className="update-close" aria-label="Закрыть обновления" onClick={()=>{setUpdatesOpen(false);updatesTrigger.current?.focus();}}>×</button></div>
  <p>Установлена версия {s?.version||'…'}{s?.buildDate&&<small>Дата сборки: {s.buildDate}</small>}</p>
  <p role="status">{update?(update.message||'Нажми «Проверить обновления».'):'Обновления доступны в основном установленном приложении.'}{update?.status==='downloading'?` ${update.progress}%`:''}</p>
  {update?.status==='downloading'&&<progress value={update.progress} max={100} aria-label="Скачивание обновления"/>}
  {update?.notes&&<div className="update-notes">
   <strong>Что нового{update.status==='available'?'':' в '+update.version}</strong>
   <p>{update.notes}</p>
  </div>}
  {!!update?.availableArchs.length&&<div className="update-platforms" role="group" aria-label="Скачать установщик DMG">
   {update.availableArchs.map(arch=><button type="button" className="update-action" key={arch} disabled={updateBusy} onClick={()=>run('update-download',arch)}>
    {arch==='x64'?'Скачать для Intel':'Скачать для M-чипа'}
   </button>)}
  </div>}
  {update?.availableArchs.map(arch=>update.downloads?.[arch]&&<button key={arch} type="button" className="update-action" disabled={updateBusy} onClick={()=>run('update-show',arch)}>Показать DMG в Finder · {arch==='x64'?'Intel':'M-чип'}</button>)}
  {update&&<button type="button" className="update-action update-refresh" disabled={updateBusy} onClick={()=>run('update-check')}>{update.status==='checking'?'Проверяем…':'Проверить обновления'}</button>}
 </section>}
 <span className="work-time-label" role="status" title="В CRM передаются интервалы работы, автоматизации и простоя. Тексты и пароли не записываются.">{s?.workTime||'Подключение…'}</span><button type="button" className="build-update-link" ref={updatesTrigger} aria-haspopup="dialog" aria-expanded={updatesOpen} title="Проверить обновления" onClick={()=>setUpdatesOpen(open=>!open)}>{s?.version||'…'}</button><button className="undo-bottom" title="Отменить изменение названия, заметки, группы или гео. Удалённый профиль и вход не восстанавливаются." disabled={s?.busy} onClick={()=>run('undo-profiles')}>Отменить</button></div>
 {((error||s?.error)&&dismissedNotice!==`${s?.active}|${s?.activeTab}|${error||s?.error}`)&&<div className="error" role="alert">{error||s?.error}<button onClick={()=>{setDismissedNotice(`${s?.active}|${s?.activeTab}|${error||s?.error}`);setError('');}} aria-label="Скрыть сообщение">×</button></div>}</aside>
 {cacheToast&&<div className="cache-cleanup-toast" role="status" aria-live="polite"><span>{cacheToast}</span><button type="button" onClick={()=>setCacheToast('')} aria-label="Закрыть отчёт">×</button></div>}
 <header><div className="top-row"><b className="active-profile-name" title={selected?.name}>{selected?.name||(s?'Нет профилей':'Загрузка…')}</b><TotpBar key={s?.active||'empty'} secret={s?.active?profileSecrets[s.active]||'':''} onSecretChange={value=>{if(s?.active){setProfileSecrets(previous=>({...previous,[s.active!]:value}));if(value.trim().replace(/[\s-]/g,'').length>=16)void window.workspace.command('2fa-secret-save',value).catch(()=>{});}}}/>
<div className="account-data">{(()=>{const data=profileLogins[s?.active||'']||s?.profiles.find(p=>p.id===s.active)?.accountData||''; return <><input className="account-input" value={data} placeholder="Данные аккаунта" title="Данные аккаунта" onChange={e=>{const id=s?.active,value=e.target.value;if(id)setProfileLogins(prev=>({...prev,[id]:value}));}}/><button className="fill-btn" disabled={!s?.active||s.busy||!data||(s.farmQueue?.running&&s.farmQueue.kind==='loginfbmanualmobile')} onClick={async()=>{setFillStatus('Заполняю…');const ok=await run('fill-login',data);setFillStatus(ok?'Заполнено ✓':'Не заполнено');}}>Заполнить</button><span role="status" style={{fontSize:11}}>{fillStatus}</span></>;})()}</div></div>
<section className="tools-panel"><button type="button" className="tools-disclosure" aria-expanded={toolsExpanded} aria-controls="profile-tools" title={toolsExpanded?'Свернуть инструменты':'Развернуть инструменты'} onClick={()=>setToolsExpanded(v=>!v)}><span>Ссылки</span><span>Farm</span><span className="disclosure-icon" aria-hidden="true">{toolsExpanded?'▴':'▾'}</span></button><div id="profile-tools" className="profile-tools" hidden={!toolsExpanded}><div className="bulk-links"><label htmlFor="bulk-links">Ссылки · каждая с новой строки</label><textarea id="bulk-links" wrap="off" spellCheck={false} value={links} disabled={!s?.active||opening} placeholder={'https://www.facebook.com/…\nhttps://www.facebook.com/…'} onChange={e=>{if(s?.active)setLinkDrafts({...linkDrafts,[s.active]:e.target.value});}}/><div className="link-count" aria-live="polite" title="Количество корректных http/https ссылок; содержимое публикаций не проверяется.">Найдено объявлений: {linkCount}{invalidCount>0&&<span> · Некорректных строк: {invalidCount}</span>}</div><div className="bulk-actions"><button className="bulk-open" disabled={!s?.active||s.busy||opening||!links.trim()} onClick={()=>void openLinks()}>{opening?'Открываем…':'Открыть'}</button><button disabled={!s?.active||s.busy||opening||!links.trim()||!visible.length} title="Открыть ссылки только в профилях, которые сейчас видны после фильтров" onClick={()=>void openLinks(true)}>В видимых</button></div></div><FarmControl state={s} run={run} accountData={profileLogins[s?.active||'']||s?.profiles.find(p=>p.id===s?.active)?.accountData||''}/></div></section><div className="toolbar"><button title="Назад" disabled={!s?.back} onClick={()=>run('back')}>←</button><button title="Вперёд" disabled={!s?.forward} onClick={()=>run('forward')}>→</button><button title="Обновить" onClick={()=>run('reload')}>↻</button><button onClick={()=>run('home')}>Facebook</button><button className="mobile-toggle" title={s?.mobile?'Выключить мобильный вид':'Включить мобильный вид'} aria-label="Мобильный вид" aria-pressed={!!s?.mobile} disabled={!s?.active||s.busy} onClick={()=>run('mobile-toggle')}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 5h4M11 19h2"/></svg></button><form onSubmit={e=>{e.preventDefault();void run('navigate',url);}}><input aria-label="Адрес страницы или поиск Google" placeholder="Адрес сайта или поиск Google" value={url} onChange={e=>setURL(e.target.value)}/></form>


<button disabled={!s?.active||s.busy||opening||(s?.tabs.filter(t=>!t.pinned).length||0)<2} title="Оставить первую обычную вкладку и закреплённую почту" onClick={()=>run('tabs-close-others',s?.active||'')} className="tab-cleanup" aria-label="Закрыть лишние вкладки текущего профиля"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 8h18M9 11l6 6m0-6-6 6"/></svg></button>
<button disabled={!s?.active||s.busy||opening||!visible.length} title="Закрыть лишние вкладки во всех видимых профилях" onClick={()=>run('tabs-close-others-visible',JSON.stringify(visible.map(p=>p.id)))} className="tab-cleanup" aria-label="Закрыть лишние вкладки в видимых профилях"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M6 3h13a2 2 0 0 1 2 2v12"/><rect x="2" y="7" width="16" height="14" rx="2"/><path d="M2 11h16m-11 3 6 5m0-5-6 5"/></svg></button><button className="extract" title="Скопировать строку токен|UA|cookies JSON| для fbtool" disabled={!s?.active||s.busy} onClick={()=>run('extract-fbtool')}>Для fbtool</button><button className="extract inote" title="Создать заметку inote: токен, UA и cookies с новой строки" disabled={!s?.active||s.busy} onClick={()=>run('extract-inote')}>inote</button><button className="extract rentry" title="Создать заметку rentry.co: токен, UA и cookies с новой строки" disabled={!s?.active||s.busy} onClick={()=>run('extract-rentry')}>rentry</button></div><div className="tab-bar"><div className="mail-tabs" role="tablist" aria-label="Быстрые вкладки">{([{id:'outlook',label:'HOT',hint:'Почта Outlook'},{id:'backup',label:'Fbox',hint:'Резервная почта · fviainboxes.com'},{id:'mail',label:'mail',hint:'Почта · mail.com'},{id:'gmx',label:'gmx',hint:'Почта · gmx.com'}] as const).map(mail=><button key={mail.id} role="tab" aria-selected={s?.tabs.some(t=>t.id===s.activeTab&&t.pinned===mail.id)||false} title={mail.hint} disabled={!s?.active||s.busy} onClick={()=>run('mail-open',mail.id)}>{mail.label}</button>)}<button title="Настройки рекламного кабинета" disabled={!s?.active||s.busy} onClick={()=>run('quick-open','account')}>RK</button><button title="Ads Manager" disabled={!s?.active||s.busy} onClick={()=>run('quick-open','ads')}>Ads</button><button title="Биллинг" disabled={!s?.active||s.busy} onClick={()=>run('quick-open','billing')}>Bil</button></div><div ref={tabStrip} className="tab-scroll" role="tablist" aria-label="Вкладки профиля">{s?.tabs.filter(tab=>tab.pinned!=='outlook'&&tab.pinned!=='backup'&&tab.pinned!=='mail'&&tab.pinned!=='gmx').map(tab=><div className={'tab '+(s.activeTab===tab.id?'tab-active':'')+(tab.pinned?' tab-pinned':'')} key={tab.id} draggable={!s.busy} onDragStart={e=>e.dataTransfer.setData('text/tab',tab.id)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const from=e.dataTransfer.getData('text/tab');if(from&&from!==tab.id)run('tab-reorder',JSON.stringify({from,to:tab.id}));}}><button className="tab-pin" title={tab.pinned?'Открепить вкладку':'Закрепить вкладку'} aria-label={(tab.pinned?'Открепить: ':'Закрепить: ')+(tab.title||'Вкладка')} aria-pressed={!!tab.pinned} disabled={s.busy} onClick={()=>run('tab-pin',tab.id)}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path className="pin-head" d="M9 3h6l-1 6 4 4v2H6v-2l4-4-1-6Z"/><path d="M12 15v6"/></svg></button><button role="tab" aria-selected={s.activeTab===tab.id} title={tab.title+' — '+tab.url} disabled={s.busy} onClick={()=>run('tab-select',tab.id)}>{tab.title||'Facebook'}</button><button className="tab-close" aria-label={'Закрыть '+tab.title} disabled={s.busy} onClick={()=>run('tab-close',tab.id)}>×</button></div>)}<button className="tab-add" title="Новая вкладка · ⌘T" aria-label="Новая вкладка" disabled={!s?.active||s.busy} onClick={()=>run('tab-new')}>＋</button><button className="tab-add" title="Вернуть закрытую вкладку · ⇧⌘T" disabled={!s?.active||s.busy||!s.closedTabs} onClick={()=>run('tab-restore')}>↩</button></div></div></header><main>{s&&!s.active?'Добавь профиль в панели слева.':'Открываем профиль…'}</main></>;
}
createRoot(document.getElementById('root')!).render(<App/>);



