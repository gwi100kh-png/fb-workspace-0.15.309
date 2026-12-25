// File-based FARM close handshake. The worker stays alive until the main
// coordinator confirms that the encrypted export was imported successfully.
// These control files contain no account data, cookies or secrets.
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';
const UUID=/^[a-f0-9-]{36}$/;
export const CLOSE_READY_FILE='export-ready.json';
export const CLOSE_ACK_FILE='export-ack.json';
function assertIds(runId,token){
 if(!UUID.test(runId)||!UUID.test(token))throw Error('Invalid FARM handoff identifier');
}
function write(file,payload){const next=file+'.new';writeFileSync(next,JSON.stringify(payload),{mode:0o600});renameSync(next,file);}
export function announceFarmExport(root,runId,token){
 assertIds(runId,token);write(join(root,CLOSE_READY_FILE),{runId,token,readyAt:Date.now()});
}
export function acknowledgeFarmExport(root,runId,token,ok,error=''){
 assertIds(runId,token);if(typeof ok!=='boolean')throw Error('Invalid FARM export result');
 write(join(root,CLOSE_ACK_FILE),{runId,token,ok,error:typeof error==='string'?error.slice(0,500):'',acknowledgedAt:Date.now()});
}
function read(root,name,runId){
 if(!UUID.test(runId))return null;
 try{const row=JSON.parse(readFileSync(join(root,name),'utf8'));
  if(!row||row.runId!==runId||!UUID.test(row.token))return null;
  if(name===CLOSE_ACK_FILE&&typeof row.ok!=='boolean')return null;
  return row;
 }catch{return null;}
}
export function pendingFarmExport(root,runId){return read(root,CLOSE_READY_FILE,runId);}
export function farmExportAcknowledgement(root,runId,token){
 if(!UUID.test(token))return null;
 const row=read(root,CLOSE_ACK_FILE,runId);return row?.token===token?row:null;
}
export async function awaitFarmExportAcknowledgement(root,runId,token,{timeoutMs=120000,pollMs=250}={}){
 assertIds(runId,token);
 if(!Number.isFinite(timeoutMs)||timeoutMs<=0||!Number.isFinite(pollMs)||pollMs<=0)throw Error('Invalid FARM handoff timeout');
 const started=Date.now();
 while(Date.now()-started<timeoutMs){
  const answer=farmExportAcknowledgement(root,runId,token);
  if(answer)return answer;
  await new Promise(resolve=>setTimeout(resolve,pollMs));
 }
 throw Error('Основная программа не подтвердила импорт сессий. Окно оставлено открытым; проверь главный FARM и повтори закрытие.');
}
