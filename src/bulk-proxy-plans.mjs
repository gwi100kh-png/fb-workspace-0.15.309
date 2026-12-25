// Validate the entire pool before changing any profile.
export function bulkProxyPlans(data,saved,count){
 const mode=data.proxyChoice;
 if(!mode||mode==='current')return undefined;
 if(mode==='none')return Array.from({length:count},()=>({}));
 const ids=mode==='pool'?data.proxyIds:[mode];
 if(!Array.isArray(ids)||!ids.length||ids.some(id=>typeof id!=='string'))throw Error('Выбери хотя бы один прокси.');
 const pool=[...new Set(ids)].map(id=>{
  const preset=saved.find(p=>p.id===id);
  if(!preset)throw Error('Выбранный прокси больше не найден в базе. Выбери прокси заново.');
  return preset;
 });
 return Array.from({length:count},(_,i)=>({id:pool[i%pool.length].id,proxy:{...pool[i%pool.length].proxy}}));
}
