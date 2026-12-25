// Only disposable browser caches. Never cookies, localStorage or IndexedDB.
export async function clearProfileResourceCache(ses){
 const failures=[];
 for(const method of ['clearCache','clearCodeCaches']){
  try{if(method==='clearCodeCaches')await ses[method]({});else await ses[method]();}
  catch{failures.push(method);}
 }
 return failures;
}

export async function clearAllProfileCaches(ids,sessionFor,progress){
 const failed=[];let completed=0;
 progress(0,ids.length);
 for(const id of ids){
  try{if((await clearProfileResourceCache(sessionFor(id))).length)failed.push(id);}
  catch{failed.push(id);}
  progress(++completed,ids.length);
 }
 return {completed,failed};
}
