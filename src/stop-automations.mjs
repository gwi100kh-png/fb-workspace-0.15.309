// Stop the queue first so it cannot schedule another profile during cleanup.
// An error in one runner must not prevent stopping the others.
export function stopAutomations({queue,setup,runners,nameJobs,stopName,cancelInote}){
 const errors=[];
 const attempt=fn=>{try{fn();}catch{errors.push(true);}};
 attempt(()=>queue.stop());
 attempt(()=>setup.stop());
 for(const runner of runners)for(const id of [...runner.jobs.keys()])attempt(()=>runner.stop(id,'Остановлено общей кнопкой. Выполненные изменения сохраняются.'));
 for(const id of [...nameJobs.keys()])attempt(()=>stopName(id,'Смена имени остановлена общей кнопкой.'));
 attempt(cancelInote);
 return errors.length;
}

// A successful file write is not evidence that a worker stopped.
// Only accept a response to this stop or a later one, from the same run.
export async function confirmStops(workers,send,read,{attempts=25,wait=()=>new Promise(resolve=>setTimeout(resolve,200))}={}){
 const pending=[],failed=[];
 for(const worker of workers){
  if(worker.finished)continue;
  try{
   const sequence=send(worker);
   if(!Number.isSafeInteger(sequence)||sequence<1)throw Error('Missing stop receipt');
   pending.push({worker,sequence});
  }catch{failed.push(worker.id);}
 }
 for(let n=0;pending.length&&n<attempts;n++){
  for(let i=pending.length-1;i>=0;i--){
   const {worker,sequence}=pending[i];
   try{
    if(worker.finished||read(worker)?.stopConfirmed>=sequence)pending.splice(i,1);
   }catch{/* retry until timeout */}
  }
  if(pending.length&&n+1<attempts)await wait();
 }
 return [...failed,...pending.map(p=>p.worker.id)];
}
