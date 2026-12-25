import React,{useState} from 'react';
import type {State} from './types';
export function GeoControl({state,run}:{state:State|null;run:(action:string,value?:string)=>Promise<boolean>}){
 const [drafts,setDrafts]=useState<Record<string,{cityGroups:number;countryGroups:number;country:string}>>({});

 const id=state?.active||'',profile=state?.profiles.find(p=>p.id===id),profileGeo=profile?.geo==='US'||profile?.geo==='AU'?profile.geo:'AU';
 const draft=drafts[id]||{cityGroups:3,countryGroups:2,country:profileGeo},status=state?.geoAutomation;
 const country=draft.country||profileGeo;
 const disabled=!!state?.farmQueue?.running||!id||state?.busy||status?.running||state?.nameChange?.running||state?.setup?.running||state?.fanPage?.running||state?.proMode?.running||state?.businessManager?.running;
 const start=(retry=false)=>void run('facebook-geo',JSON.stringify({profileId:id,country,...draft,retry}));
 return <section className="geo-control" aria-label="Автоматизация гео Facebook">
  <div className="geo-fields"><select aria-label="Страна автоматизации" disabled={disabled} value={country} onChange={e=>setDrafts({...drafts,[id]:{...draft,country:e.target.value}})}><option value="AU">AU · Австралия</option><option value="US">US · США</option></select><label>Город<input type="number" aria-label="Количество групп города" min={0} max={10} disabled={disabled} value={draft.cityGroups} onChange={e=>setDrafts({...drafts,[id]:{...draft,cityGroups:Number(e.target.value)}})}/></label><label>Страна<input type="number" aria-label="Количество групп страны" min={0} max={10} disabled={disabled} value={draft.countryGroups} onChange={e=>setDrafts({...drafts,[id]:{...draft,countryGroups:Number(e.target.value)}})}/></label></div>
  <div className="geo-actions"><button disabled={disabled} onClick={()=>start()}>Start</button></div>
 </section>;
}
