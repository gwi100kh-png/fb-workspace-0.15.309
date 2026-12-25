import React,{useEffect,useRef,useState} from 'react';
import {createTotpGenerator} from './totp.mjs';
function CopyIcon(){return <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>}
export function TotpBar({secret,onSecretChange}:{secret:string;onSecretChange:(value:string)=>void}){
 const setSecret=onSecretChange;
 const [result,setResult]=useState<{secret:string;code:string;validUntil:number}|null>(null);
 const [now,setNow]=useState(Date.now()),[error,setError]=useState(''),[copied,setCopied]=useState(false);
 const [secretCopied,setSecretCopied]=useState(false);
 const output=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  let cancelled=false,pending=false;let generator:Awaited<ReturnType<typeof createTotpGenerator>>|undefined;let bucket=-1;
  setResult(null);setError('');setCopied(false);
  if(!secret.trim())return;
  const tick=async()=>{
   const time=Date.now();setNow(time);
   if(cancelled||!generator||pending||Math.floor(time/30000)===bucket)return;
   pending=true;
   try{const next=await generator(time);if(!cancelled){bucket=Math.floor(time/30000);setResult({secret,...next});setCopied(false);}}
   catch{if(!cancelled)setError('Не удалось вычислить код.');}
   finally{pending=false;}
  };
  void createTotpGenerator(secret).then(value=>{if(!cancelled){generator=value;void tick();}}).catch(e=>{if(!cancelled)setError(e instanceof Error?e.message:'Некорректный секрет.');});
  const interval=setInterval(()=>void tick(),250);
  const refresh=()=>void tick();window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
  return ()=>{cancelled=true;clearInterval(interval);generator=undefined;window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
 },[secret]);
 const valid=result?.secret===secret&&result.validUntil>now;
 const code=valid?result.code:'';
 const copySecret=async()=>{
  if(!secret.trim())return;
  try{await navigator.clipboard.writeText(secret.replace(/[\s-]/g,'').toUpperCase());setSecretCopied(true);window.setTimeout(()=>setSecretCopied(false),1200);}
  catch{setError('Не удалось скопировать секрет 2FA.');}
 };
 const copy=async()=>{
  if(!code||!result||Date.now()>=result.validUntil)return;
  try{await navigator.clipboard.writeText(code);setCopied(true);}catch{output.current?.focus();output.current?.select();}
 };
 return <div className="totp-bar" aria-label="Генератор 2FA выбранного профиля">
  <input id="totp-secret" type="text" autoComplete="off" spellCheck={false} maxLength={1024} value={secret} placeholder="Секрет 2FA" aria-label="Секрет 2FA" onChange={e=>setSecret(e.target.value)}/>
  <button type="button" className={'totp-copy-icon'+(secretCopied?' is-copied':'')} onClick={()=>void copySecret()} disabled={!secret} title={secretCopied?'Секрет скопирован':'Скопировать постоянный секрет 2FA'} aria-label={secretCopied?'Секрет скопирован':'Копировать секрет 2FA'}>{secretCopied?<span aria-hidden="true">✓</span>:<CopyIcon/>}</button>
  <input ref={output} className="totp-code" aria-label="Шестизначный код 2FA" readOnly value={code} placeholder="······" onClick={e=>e.currentTarget.select()}/>

  <button type="button" className={'totp-copy-icon'+(copied?' is-copied':'')} onClick={()=>void copy()} disabled={!code} title={copied?'Код скопирован':'Копировать шестизначный код'} aria-label={copied?'Код скопирован':'Копировать шестизначный код'}>{copied?<span aria-hidden="true">✓</span>:<CopyIcon/>}</button>
  {error&&<span className="totp-error" role="alert" title={error}>{error}</span>}
 </div>;
}
