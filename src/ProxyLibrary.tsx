import React,{useState,useEffect} from 'react';
import type {State} from './types';
export function ProxyLibrary({state,run}:{state:State|null;run:(action:string,value?:string)=>Promise<boolean>}){
 const [lines,setLines]=useState(''),[busy,setBusy]=useState(false),[query,setQuery]=useState('');
 const [notice,setNotice]=useState('');
 const [protocol,setProtocol]=useState<'http'|'socks5'>('http');
 const [selected,setSelected]=useState<Set<string>>(new Set());
 const proxies=state?.savedProxies||[];
 const visible=proxies.filter(p=>(p.name+' '+p.server).toLowerCase().includes(query.toLowerCase()));
 useEffect(()=>{setSelected(previous=>new Set([...previous].filter(id=>proxies.some(p=>p.id===id))));},[state?.savedProxies]);
 const speedBusy=proxies.some(p=>p.speed?.status==='checking');
 const checking=proxies.some(p=>p.check?.status==='checking');
 const count=lines.split(/\r?\n/).filter(line=>line.trim()).length;
 return <section className="proxy-library">
 <h3>База прокси</h3>
 <form onSubmit={async e=>{e.preventDefault();if(busy||count<1||count>10)return;setBusy(true);setNotice('');try{if(await run('save-proxies',JSON.stringify({lines,protocol}))){setLines('');setNotice(`Добавлено прокси: ${count}.`);}}finally{setBusy(false);}}}>
 <div className="proxy-protocol" role="radiogroup" aria-label="Тип прокси"><label><input type="radio" name="proxyProtocol" value="http" checked={protocol==='http'} disabled={busy} onChange={()=>setProtocol('http')}/><span>HTTP</span></label><label><input type="radio" name="proxyProtocol" value="socks5" checked={protocol==='socks5'} disabled={busy} onChange={()=>setProtocol('socks5')}/><span>SOCKS5</span></label></div>
 <label htmlFor="savedProxyLines">Прокси · по одному в строке</label><textarea id="savedProxyLines" rows={5} maxLength={41000} autoComplete="off" spellCheck={false} value={lines} placeholder={'host:port:login:password@имя\nhost:port:login:password@имя2'} disabled={busy} onChange={e=>setLines(e.target.value)}/>
 <p className="hint">Название берётся из имени после @. До 10 строк за раз. Выбранный тип применяется ко всем строкам; префикс протокола не нужен.</p>
 <p className={count>10?'proxy-limit':'hint'} role="status">Строк: {count} / 10{count>10?' — убери лишние строки':''}</p>
 <button type="submit" disabled={busy||!state||state.busy||!count||count>10}>＋ Добавить прокси{count>0?` (${count})`:''}</button>
 </form><p className="hint" role="status">{notice}</p>
 <input aria-label="Поиск прокси" placeholder="Поиск по имени или серверу…" value={query} onChange={e=>setQuery(e.target.value)}/>
 <p className="hint">Удаление убирает прокси из базы. Уже назначенные аккаунтам подключения сохраняются; сменить их можно в настройках аккаунта.</p>
 <div className="proxy-bulk-actions"><label><input type="checkbox" disabled={busy||state?.busy||!visible.length} checked={!!visible.length&&visible.every(p=>selected.has(p.id))} onChange={e=>{const next=new Set(selected);for(const p of visible){if(e.target.checked)next.add(p.id);else next.delete(p.id);}setSelected(next);}}/> Выбрать все</label><div className="proxy-bulk-buttons"><button type="button" className="proxy-refresh" disabled={busy||state?.busy||checking||!proxies.length} title="Проверить все прокси в базе" aria-label="Проверить все прокси" onClick={()=>void run('saved-proxies-check')}>↻</button><button className="proxy-remove" disabled={busy||state?.busy||!selected.size} title="Удалить выбранные прокси" onClick={async()=>{setBusy(true);try{await run('delete-proxies',JSON.stringify([...selected]));}finally{setBusy(false);}}}>Удалить ({selected.size})</button></div></div>
 <p className="hint">Скорость: разовый тест загрузки через прокси, до 5 МБ. Результат зависит от текущей нагрузки сети.</p>
 <div className="proxy-library-list">{visible.map(p=>{
 const check=p.check;
 const status=check?.status||'unknown';
 const checkTitle=(status==='ok'?`Работает · ${check?.ip} · ${check?.country}`:status==='error'?`Ошибка проверки: ${check?.message||'Нет соединения'}`:status==='checking'?check?.message||'Проверяем…':'Прокси ещё не проверен')+(check?.checkedAt?'\n'+new Date(check.checkedAt).toLocaleString():'');
 const profiles=state?.profiles.filter(a=>a.proxy&&a.proxyPresetId===p.id)||[];
 return <article key={p.id}><div className="proxy-library-heading"><input className="proxy-select" type="checkbox" aria-label={"Выбрать прокси "+p.name} disabled={busy||state?.busy} checked={selected.has(p.id)} onChange={e=>{const next=new Set(selected);if(e.target.checked)next.add(p.id);else next.delete(p.id);setSelected(next);}}/><b title={p.name}>{p.name}</b><button type="button" className={'proxy-refresh proxy-refresh-'+status} title={checkTitle} aria-label={'Проверить прокси '+p.name+': '+checkTitle} disabled={busy||state?.busy||status==='checking'} onClick={()=>void run('saved-proxy-check',p.id)}>↻</button><span className="proxy-account-count" tabIndex={0} title={profiles.length?profiles.map(a=>a.name).join("\n"):"Нет привязанных аккаунтов"} aria-label={"Привязано аккаунтов: "+profiles.length}>{profiles.length}</span><button className="proxy-remove proxy-remove-icon" aria-label={"Удалить прокси "+p.name} disabled={busy||state?.busy} title="Удалить из базы" onClick={async()=>{setBusy(true);setNotice('');try{if(await run('delete-proxy',p.id))setNotice(profiles.length?'Прокси удалён из базы. Текущие подключения аккаунтов сохранены.':'Прокси удалён.');}finally{setBusy(false);}}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg></button></div><small className="proxy-full-details">{p.details||p.server}</small><div className="proxy-speed-row"><button type="button" className="proxy-speed-button" disabled={busy||state?.busy||(speedBusy&&p.speed?.status!=='checking')} title="Разовый замер через эту прокси: до 5 МБ, до 10 секунд загрузки" onClick={()=>void run(p.speed?.status==='checking'?'proxy-speed-stop':'proxy-speed',p.id)}>{p.speed?.status==='checking'?'■ Стоп':'↓ Скорость'}</button><span role="status" title={p.speed?.checkedAt?new Date(p.speed.checkedAt).toLocaleString():undefined}>{p.speed?.status==='ok'?`≈ ${p.speed.mbps!.toFixed(2)} Мбит/с`:p.speed?.message||''}</span></div></article>;
 })}</div>{!proxies.length&&<p className="hint">База пока пуста. Добавь прокси выше.</p>}
 </section>;
}
