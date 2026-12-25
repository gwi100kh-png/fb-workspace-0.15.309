// Pause at step boundaries: an already dispatched operation is allowed to finish.
export function installFarmControls(Runner){
 const tick=Runner.prototype.tick;
 Runner.prototype.tick=async function(job){
  if(job.paused||job.inFlight||this.jobs.get(job.profileId)!==job)return;
  job.inFlight=true;
  try{return await tick.call(this,job);}finally{
   job.inFlight=false;
   if(job.pauseRequested&&this.jobs.get(job.profileId)===job){
    clearTimeout(job.timer);job.pauseRequested=false;job.paused=true;job.pausedAt=Date.now();this.deps.emit();
   }
  }
 };
 Runner.prototype.pause=function(id){
  const job=this.jobs.get(id);if(!job||job.paused||job.pauseRequested)return;
  clearTimeout(job.timer);
  if(job.inFlight)job.pauseRequested=true;
  else {job.paused=true;job.pausedAt=Date.now();}
  this.deps.emit();
 };
 Runner.prototype.resume=function(id){
  const job=this.jobs.get(id);if(!job?.paused)return;
  const elapsed=Date.now()-job.pausedAt;job.since+=elapsed;job.started+=elapsed;
  job.paused=false;job.pausedAt=0;this.deps.emit();
  job.timer=setTimeout(()=>void this.tick(job),300);
 };
}
export function createFarmSnapshot(){
 const histories=new Map();let sequence=0;
 return (id,runners)=>{
  if(!id)return undefined;
  let history=histories.get(id);if(!history){history={entries:[],seen:new Map()};histories.set(id,history);}
  let active;
  for(const [kind,runner] of runners){
   const status=runner.status(id),job=runner.jobs.get(id);if(!status)continue;
   const paused=!!job?.paused,pausing=!!job?.pauseRequested;
   const message=paused?'Пауза · '+status.message:pausing?'Завершаем текущий шаг перед паузой…':status.message;
   const key=[status.running,status.phase,message].join('|');
   if(history.seen.get(kind)!==key){history.seen.set(kind,key);history.entries.push({id:++sequence,kind,message,at:Date.now()});if(history.entries.length>100)history.entries.shift();}
   if(job)active={kind,paused,pausing};
  }
  return {entries:history.entries.slice(),active};
 };
}
