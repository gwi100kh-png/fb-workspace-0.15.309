import React,{useEffect,useState} from 'react';
type Step={kind:string;selector?:string;url?:string;at:number;element?:{tag?:string;role?:string;text?:string;ariaLabel?:string};fieldKind?:string};
type Draft={id:string;name:string;purpose:string;createdAt:string;steps:Step[]};
export function Studio(){
 const [name,setName]=useState(''),[purpose,setPurpose]=useState('');
 const [drafts,setDrafts]=useState<Draft[]>([]),[recording,setRecording]=useState<{name:string;count:number;tabCount:number}|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const refresh=async()=>{const data=await window.workspace.studio('list');setDrafts(data.drafts);setRecording(data.recording);};
 useEffect(()=>{void refresh().catch(e=>setError(String(e)));const timer=setInterval(()=>void refresh().catch(()=>{}),1500);return()=>clearInterval(timer);},[]);
 const act=async(action:string,payload?:unknown)=>{setBusy(true);setError('');setMessage('');try{const result=await window.workspace.studio(action,payload);await refresh();if(action==='copy')setMessage('Лог скопирован. Вставь его в ChatGPT вместе с описанием задачи.');if(action==='export'&&result?.ok)setMessage('Файл '+result.filename+' сохранён. Прикрепи его в ChatGPT.');if(action==='stop')setMessage('Запись сохранена. Теперь экспортируй JSON и отправь его в ChatGPT.');}catch(e){setError(String(e));}finally{setBusy(false);}};
 return <main className="studio-window"><div className="studio-heading"><span className="studio-kicker">FB WORKSPACE / CHATGPT RECORDER</span><h2>Запись для ChatGPT</h2><p>Покажи нужные действия, получи технический лог и отправь его в ChatGPT вместе с объяснением автоматизации.</p></div><div className="studio-panel">
 <div className="studio-notice">Запись следует за активной вкладкой при переключении и открытии новых вкладок. Значения полей, пароли и содержимое страниц не сохраняются. Ссылки сокращаются до домена. Перед отправкой проверь экспортированный файл.</div>
 <h3>Новая запись</h3>
 {recording?<><p className="studio-recording">● Идёт запись: <strong>{recording.name}</strong> · {recording.count} шагов · {recording.tabCount} вкладок</p><button disabled={busy} onClick={()=>void act('stop')}>■ Завершить и сохранить</button><button className="studio-secondary" disabled={busy} onClick={()=>void act('cancel')}>Отменить</button></>:<>
 <input aria-label="Название автоматизации" placeholder="Название, например Логин Hot" value={name} onChange={e=>setName(e.target.value)} maxLength={80}/>
 <textarea aria-label="Описание автоматизации" placeholder="Что должна делать автоматизация и какой результат ожидается?" value={purpose} onChange={e=>setPurpose(e.target.value)} maxLength={2000}/>
 <button disabled={busy||!name.trim()||!purpose.trim()} onClick={()=>void act('start',{name,purpose})}>● Начать запись</button></>}
 {error&&<p role="alert" className="studio-error">{error}</p>}{message&&<p role="status" className="studio-message">{message}</p>}
 <h4>Сохранённые записи ({drafts.length})</h4><div className="studio-drafts">{drafts.map(d=><details key={d.id}><summary>{d.name} · {d.steps.length} шагов</summary><p>{d.purpose}</p><div className="studio-actions"><button disabled={busy} onClick={()=>void act('export',{id:d.id})}>↓ Экспорт JSON</button><button className="studio-secondary" disabled={busy} onClick={()=>void act('copy',{id:d.id})}>Копировать лог</button></div><ol>{d.steps.map((step,i)=><li key={i}><strong>{step.kind}</strong> {step.element?.text&&`«${step.element.text}»`} {step.selector&&<code>{step.selector}</code>} {step.url&&<code>{step.url}</code>} {step.element?.ariaLabel&&<span> · {step.element.ariaLabel}</span>}</li>)}</ol></details>)}</div>
 <p className="studio-footnote">JSON — материал для разработки, не готовая автоматизация. Для создания кода ChatGPT также понадобится актуальный проект FB Workspace.</p>
 </div></main>;
}
