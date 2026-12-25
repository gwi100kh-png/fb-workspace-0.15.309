import {validFacebookProfileLink} from './facebook-profile-link.mjs';
import {validInoteUrl} from './farm-profile-history.mjs';
// Single current FARM launch: previous launches remain in encrypted per-profile
// history, but must not appear in the current launch's aggregate results.
export function createFarmRun(runId,profileIds,actions,mode='workers',startedAt=Date.now()){
 if(typeof runId!=='string'||!/^[a-f0-9-]{36}$/.test(runId)||!Array.isArray(profileIds)||!profileIds.length||profileIds.some(id=>typeof id!=='string'||!id)||!Array.isArray(actions))throw Error('Некорректный запуск FARM.');
 return {version:1,runId,profileIds:[...new Set(profileIds)],actions:[...new Set(actions)].filter(x=>typeof x==='string'),mode:mode==='single'?'single':'workers',startedAt,bmResults:[],actionResults:[]};
}
export function mergeFarmBmResults(run,rows){
 if(!run||!run.actions.includes('bmcheck')||!Array.isArray(rows))return run;
 const permitted=new Set(run.profileIds),byId=new Map((run.bmResults||[]).map(x=>[x.profileId,x]));
 for(const row of rows){
  if(!row||!permitted.has(row.profileId)||row.result==='not_requested')continue;
  const result=String(row.result||'unknown');
  if(!['pending','clear_recent','restricted','skipped','unknown'].includes(result))continue;
  byId.set(row.profileId,{profileId:row.profileId,result,message:String(row.message||'').slice(0,350),checkedAt:String(row.checkedAt||'').slice(0,40)});
 }
 return {...run,bmResults:[...byId.values()]};
}
export function farmRunInoteLinks(histories,profiles,run){
 if(!run||!(run.actions.includes('inote')||run.actions.includes('rentry')))return [];
 const names=new Map(profiles.map(p=>[p.id,p.name])),selected=new Set(run.profileIds),last=new Map();
 for(const [profileId,history] of histories){
  if(!selected.has(profileId)||!names.has(profileId))continue;
  for(const item of history?.inoteLinks||[]){
   if(item?.runId!==run.runId||!validInoteUrl(item?.url))continue;
   const isRentry=/^https:\/\/rentry\.co\//.test(item.url);
   if(isRentry&&!run.actions.includes('rentry'))continue;
   if(!isRentry&&!run.actions.includes('inote'))continue;
   const key=profileId+'|'+(isRentry?'rentry':'inote');
   const old=last.get(key);
   if(!old||item.at>old.at)last.set(key,{...item,profileId,name:names.get(profileId),kind:isRentry?'rentry':'inote'});
  }
 }
 return [...last.values()].sort((a,b)=>b.at-a.at||a.profileId.localeCompare(b.profileId));
}
export function farmBmRows(run,profiles){
 if(!run||!run.actions.includes('bmcheck'))return [];
 const names=new Map(profiles.map(p=>[p.id,p.name])),known=new Map((run.bmResults||[]).map(x=>[x.profileId,x]));
 return run.profileIds.filter(id=>names.has(id)).map(id=>({profileId:id,name:names.get(id),result:known.get(id)?.result||'pending',message:known.get(id)?.message||''}));
}

// Completed per-action statuses are stored with the encrypted last-run record.
// A replay of an older worker must not override a newer result for a profile.
export function mergeFarmActionResults(run,rows){
 if(!run||!Array.isArray(rows))return run;
 const ids=new Set(run.profileIds),actions=new Set(run.actions);
 const byKey=new Map((run.actionResults||[]).map(x=>[x.profileId+'|'+x.kind,x]));
 for(const row of rows){
  if(!row||!ids.has(row.profileId)||!actions.has(row.kind)||!['pending','running','success','error','skipped'].includes(row.status))continue;
  const key=row.profileId+'|'+row.kind,old=byKey.get(key);
  const updatedAt=Number.isFinite(row.updatedAt)&&row.updatedAt>0?row.updatedAt:0;
  if(old&&old.updatedAt>updatedAt)continue;
  byKey.set(key,{profileId:row.profileId,kind:row.kind,status:row.status,message:String(row.message||'').slice(0,350),updatedAt,...(row.kind==='fp'?{created:row.created===true||old?.created===true}:{})});
 }
 return {...run,actionResults:[...byKey.values()]};
}
const REPORT_NAMES={fblink:'FB link',loginfb:'Логин FB',loginfbmanualmobile:'Логин FB 📱',outlook:'HOT',photo:'Photo',geo:'GEO',pro:'Pro',fp:'FP',bm:'BM',twofa:'2FA',bmcheck:'Чек БМ',inote:'inote',rentry:'rentry'};
const REPORT_STATUS={success:'Готово',error:'Ошибка',skipped:'Пропущено',running:'Выполняется',pending:'Ожидает'};
export function farmReportColumns(run){return (run?.actions||[]).map(kind=>({kind,label:REPORT_NAMES[kind]||kind}));}
export function farmReportRows(run,profiles,inoteLinks=[]){
 if(!run)return [];
 const ids=new Set(run.profileIds),status=new Map((run.actionResults||[]).map(r=>[r.profileId+'|'+r.kind,r]));
 const bm=new Map((run.bmResults||[]).map(r=>[r.profileId,r]));
 const notes=new Map(),rentries=new Map();
 for(const r of inoteLinks){
  if(/^https:\/\/rentry\.co\//.test(r.url))rentries.set(r.profileId,r.url);
  else notes.set(r.profileId,r.url);
 }
 return profiles.filter(p=>ids.has(p.id)).map(p=>{
  const cells={};for(const kind of run.actions){
   const entry=status.get(p.id+'|'+kind);
   let value=entry?REPORT_STATUS[entry.status]||'Нет данных':'Нет данных';
   let detail=entry?.message||'';
   let reportStatus=entry?.status||'unknown';
   if(kind==='fblink'&&entry?.status==='success'){value=validFacebookProfileLink(detail)?detail:'Ошибка';if(value==='Ошибка')reportStatus='error';}
   if(kind==='fp'){
    // FP succeeds only after Done was clicked and Facebook advanced/reloaded.
    // Showing a setup wizard after Create Page is not a successful result.
    if(entry?.created===true){value='Создано';reportStatus='success';}
    else if(entry?.status==='error'&&/^FP не создано(?:[:.]|$)/i.test(detail))value='Не создано';
   }
   if(kind==='bmcheck'){
    const check=bm.get(p.id);
    if(check){value=check.result==='clear_recent'?'Нет проблем (30 дн.)':check.result==='restricted'?'Ограничение / бан':check.result==='skipped'?'Пропущено':check.result==='pending'?'Ожидает':'Ошибка проверки';detail=check.message||detail;}
   }
   cells[kind]={status:reportStatus,value,detail};
  }
  return {profileId:p.id,name:p.name,cells,inoteUrl:run.actions.includes('inote')?notes.get(p.id)||'':'',rentryUrl:run.actions.includes('rentry')?rentries.get(p.id)||'':''};
 });
}
function safeTsv(value){const str=String(value??'').replace(/[\t\r\n]+/g,' ').trim();return /^[=+@\-]/.test(str)?"'"+str:str;}
// Separate link-only views. The legacy boolean true means both link columns.
// TSV sanitization and original profile order are kept for every selection.
export function farmReportTsv(run,rows,selection='table'){
 if(selection===true)selection='links';
 if(!['table','links','inote','rentry','fblink'].includes(selection))throw Error('Неизвестный формат отчёта FARM.');
 const columns=selection==='table'?farmReportColumns(run):selection==='fblink'?farmReportColumns(run).filter(c=>c.kind==='fblink'):[];
 const withInote=run.actions.includes('inote')&&['table','links','inote'].includes(selection);
 const withRentry=run.actions.includes('rentry')&&['table','links','rentry'].includes(selection);
 const head=['Профиль',...columns.map(c=>c.label),...(withInote?['Ссылка inote']:[]),...(withRentry?['Ссылка rentry']:[])];
 const lines=rows.map(row=>[row.name,...columns.map(c=>{
  const cell=row.cells[c.kind];return cell?.detail&&cell.status==='error'?cell.value+' ('+cell.detail+')':cell?.value||'Нет данных';
 }),...(withInote?[row.inoteUrl||'']:[]),...(withRentry?[row.rentryUrl||'']:[])].map(safeTsv).join('\t'));
 return [head.join('\t'),...lines].join('\n');
}
