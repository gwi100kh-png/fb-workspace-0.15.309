export function createWorkLimiter(limit=3){
 let active=0;const queue=[];
 const drain=()=>{while(active<limit&&queue.length){const {work,resolve,reject}=queue.shift();active++;Promise.resolve().then(work).then(resolve,reject).finally(()=>{active--;drain();});}};
 return work=>new Promise((resolve,reject)=>{queue.push({work,resolve,reject});drain();});
}
// Wait for every touched session, even if another one fails. Never open unused profiles.
export async function flushTouchedSessions(keeper,pending,limit=3){
 await Promise.allSettled([...pending]);
 const run=createWorkLimiter(limit);
 const results=await Promise.allSettled([...keeper.entries].map(([id,entry])=>run(async()=>{
  await keeper.start(id,entry.ses);await keeper.flush(id);
 })));
 if(results.some(r=>r.status==='rejected'))throw Error('Не все сессии сохранены.');
}
