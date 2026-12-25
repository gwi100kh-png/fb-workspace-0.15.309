import {NameControl} from './NameControl';
import {GeoControl} from './GeoControl';
import {FarmInoteLinks} from './FarmInoteLinks';
import React,{useEffect,useRef,useState} from 'react';
import type {State} from './types';
export function FarmControl({state:s,run,accountData}:{state:State|null;run:(action:string,value?:string)=>Promise<boolean>;accountData?:string}){
 const [settings,setSettings]=useState<'name'|'geo'|null>(null);
 const [copiedEmail,setCopiedEmail]=useState(false);
 const [secret,setSecret]=useState('');
 const [copiedSecret,setCopiedSecret]=useState(false);
 const copyTimeout=useRef<ReturnType<typeof setTimeout>|null>(null);
 const copyRecovery=async()=>{const ok=await run('outlook-copy-recovery');if(!ok)return;setCopiedEmail(true);if(copyTimeout.current)clearTimeout(copyTimeout.current);copyTimeout.current=setTimeout(()=>{setCopiedEmail(false);copyTimeout.current=null;},1100);};
 useEffect(()=>()=>{if(copyTimeout.current)clearTimeout(copyTimeout.current);},[]);
 const geoOpen=settings==='geo',nameOpen=settings==='name';
 const log=useRef<HTMLDivElement>(null),farm=s?.farm,active=farm?.active;
 const busy=!!s?.facebookLogin?.running||!!s?.outlookAutomation?.running||!!s?.twoFactor?.running||!!s?.farmQueue?.running||!!s?.farmWorkers?.running||!s?.active||s.busy||s.fanPage?.running||s.proMode?.running||s.businessManager?.running||s.setup?.running||s.nameChange?.running||s.geoAutomation?.running;
 const login=s&&s.facebookLogin?.profileId===s.active?s.facebookLogin:undefined;
 const twofa=s&&s.twoFactor?.profileId===s.active?s.twoFactor:undefined;
 const outlook=s&&s.outlookAutomation?.profileId===s.active?s.outlookAutomation:undefined;
 useEffect(()=>{setCopiedEmail(false);if(copyTimeout.current){clearTimeout(copyTimeout.current);copyTimeout.current=null;}},[s?.active,outlook?.recoveryEmail,s?.farmSaved?.recoveryEmail]);
 useEffect(()=>{let live=true;setSecret('');setCopiedSecret(false);if(s?.active)window.workspace.command('2fa-secret-read').then(value=>{if(live&&typeof value==='string')setSecret(value);}).catch(()=>{});return()=>{live=false;};},[s?.active,s?.twoFactorSecretVersion]);
 const copySecret=async()=>{if(!await run('2fa-secret-copy'))return;setCopiedSecret(true);setTimeout(()=>setCopiedSecret(false),1100);};
 const queue=s?.farmQueue;
 const queueEntries=(queue?.running?queue.log.slice(-15).map(e=>({id:10000000+e.id,kind:'FARM',message:e.message})):[]);
 const saved=s?.farmSaved;
 const inoteLinks=s?.active?(saved?.inoteLinks||[]).map(item=>({...item,profileId:s.active!,name:s.profiles.find(p=>p.id===s.active)?.name||''})).reverse():[];
 const recoveryEmail=outlook?.recoveryEmail||saved?.recoveryEmail;
 const savedEntries=(saved?.entries||[]).map((e,i)=>({id:-(i+1),kind:e.kind,message:e.message}));
 const entries=[...savedEntries,...(farm?.entries||[]),...queueEntries];
 const outlookRunning=!!outlook?.running;
 const queueRunning=!!queue?.running;
 useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight;},[s?.active,entries.at(-1)?.id]);
 return <section className="farm-control" aria-label="Farm">
  <div className="farm-buttons">
   <button className="create-fp" title="Логин FB" aria-label="Логин FB" disabled={!!busy} onClick={()=>void run('facebook-login-start',accountData||s?.profiles.find(p=>p.id===s?.active)?.accountData||'')}>Лог FB</button>
   <button className="create-fp" title="Логин FB 📱" aria-label="Логин FB 📱" disabled={!!busy} onClick={()=>void run('facebook-login-mobile-start',accountData||s?.profiles.find(p=>p.id===s?.active)?.accountData||'')}>Лог FB 📱</button>
   <button className="create-fp" aria-expanded={nameOpen} onClick={()=>setSettings(nameOpen?null:'name')}>Имя</button>
   <button className="create-fp" title="Логин Outlook" aria-label="Логин Outlook" disabled={!!busy} onClick={()=>void run('outlook-start',s?.profiles.find(p=>p.id===s?.active)?.accountData||'')}><span className="farm-prefix">Логин </span>Outlook</button>
   <button className="create-fp" aria-expanded={geoOpen} onClick={()=>setSettings(geoOpen?null:'geo')}>Geo</button>
   {[['pro','Pro'],['fp','FP'],['bm','BM']].map(([id,label])=><button key={id} title={id==='pro'?label:'Create '+label} aria-label={id==='pro'?label:'Create '+label} className="create-fp" disabled={!!busy} onClick={()=>void run(id+'-start',s?.active||'')}>{id!=='pro'&&<span className="farm-prefix">Create </span>}{label}</button>)}
   <button className="create-fp" title="Включить 2FA" aria-label="Включить 2FA" disabled={!!busy} onClick={()=>void run('twofa-start')}><span className="farm-prefix">Включить </span>2FA</button>
  </div>
  <div className="farm-name-settings" hidden={!nameOpen}><NameControl state={s} run={run}/></div>
  <div className="farm-geo-settings" hidden={!geoOpen}><GeoControl state={s} run={run}/></div>
  <div className="farm-process">
   <div className="farm-process-main">
    <FarmInoteLinks items={inoteLinks} run={run} scope="profile"/>
    <div ref={log} className="farm-log" role="log" aria-label="Ход выполнения Farm" aria-live="polite">{entries.length?entries.map(e=><div key={e.id}><b>{e.kind}</b> · {e.message}</div>):null}{login&&<div className="farm-outlook-progress" role="status"><b>{login.mobile?'Логин FB 📱':'Логин FB'}</b> · {login.message}</div>}{twofa&&<div className="farm-outlook-progress" role="status"><b>2FA</b> · {twofa.message}</div>}{outlook&&<div className="farm-outlook-progress" role="status"><b>Outlook</b> · {outlook.message}</div>}{secret&&<div className="farm-outlook-address farm-twofa-secret"><strong>Секрет 2FA:</strong><code title="Сохранённый секрет 2FA текущего профиля">{secret}</code><button type="button" className={copiedSecret?'copy-confirmed':''} onClick={()=>void copySecret()} title={copiedSecret?'Скопировано':'Скопировать секрет 2FA'} aria-label="Скопировать секрет 2FA">{copiedSecret?'✓':'⧉'}</button></div>}{recoveryEmail&&<div className="farm-outlook-address"><strong>Доп. почта:</strong><code>{recoveryEmail}</code><button type="button" className={copiedEmail?'copy-confirmed':''} aria-live="polite" title="Скопировать резервную почту" onClick={()=>void copyRecovery()}>{copiedEmail?'✓ Скопировано':'Копировать'}</button></div>}{!entries.length&&!outlook&&!twofa&&!login&&!recoveryEmail&&!secret&&!inoteLinks.length&&<div className="farm-empty">Здесь появится ход выполнения</div>}</div>
   </div>
   <div className="farm-actions">{queueRunning&&queue?.kind==='loginfbmanualmobile'&&login?.running&&login.manualRequestId&&<><button disabled={queue.paused||s?.activeTab!==login.tabId} onClick={()=>void run('farm-manual-login-confirm',login.manualRequestId)}>✓ Вход завершён</button><button onClick={()=>void run('farm-queue-skip-profile')}>Пропустить профиль →</button></>}{queueRunning&&<><button onClick={()=>void run(queue?.paused?'farm-queue-resume':'farm-queue-pause')}>{queue?.paused?'▶ Продолжить':'Ⅱ Пауза'}</button><button className="farm-stop" onClick={()=>void run('farm-queue-stop')}>■ Стоп</button></>}{login?.running&&!queueRunning&&<button className="farm-stop" onClick={()=>void run('facebook-login-stop')}>■ Стоп FB</button>}{twofa?.running&&!queueRunning&&<button className="farm-stop" onClick={()=>void run('twofa-stop')}>■ Стоп 2FA</button>}{outlookRunning&&!queueRunning&&<button className="farm-stop" onClick={()=>void run('outlook-stop')}>■ Стоп Outlook</button>}{active&&!queueRunning&&<>{active.kind!=='Имя'&&<button disabled={active.pausing} onClick={()=>void run(s?.farmQueue?.running?(s.farmQueue.paused?'farm-queue-resume':'farm-queue-pause'):(active.kind==='GEO'?(active.paused?'facebook-geo-continue':'facebook-geo-pause'):(active.paused?'farm-resume':'farm-pause')),s?.active||'')}>{active.paused?(active.kind==='GEO'?'▶ Продолжить после помощи':'▶ Продолжить'):active.pausing?'Пауза…':'Ⅱ Пауза'}</button>}<button className="farm-stop" onClick={()=>void run(s?.farmQueue?.running?'farm-queue-stop':active.kind==='Имя'?'facebook-name-cancel':active.kind==='GEO'?'facebook-geo-cancel':'farm-stop',s?.active||'')}>■ Стоп</button>{active.kind==='GEO'&&s?.geoAutomation?.canSkip&&<button onClick={()=>void run('facebook-geo-skip',s?.active||'')}>Пропустить группу</button>}</>}</div>
  </div>
 </section>;
}
