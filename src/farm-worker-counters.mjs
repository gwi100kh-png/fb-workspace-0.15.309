// FARM worker status counters shared by the renderer and Node main process.
// Keep this module platform-neutral: no Node/Electron imports.
// Live-only worker counters for the compact monitor; never merge different runs.
// Waiting for help or paused is not a completed task or a technical error.
export function farmWorkerCounters(workers=[]){
 const list=Array.isArray(workers)?workers:[];
 const count=fn=>list.filter(fn).length;
 return {
  total:list.length,
  working:count(w=>['booting','running','saving'].includes(w.status)),
  completed:count(w=>w.status==='completed'),
  errors:count(w=>w.status==='error'),
  paused:count(w=>w.status==='waiting'&&!w.needsHelp&&!w.blocked&&!String(w.message||'').includes('Очередь завершена')),
  needsHelp:count(w=>w.status==='waiting'&&(w.needsHelp||w.blocked||String(w.message||'').includes('Очередь завершена'))),
  stopped:count(w=>w.status==='stopped')
 };
}
