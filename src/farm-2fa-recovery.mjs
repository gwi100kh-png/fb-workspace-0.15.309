// Pure validation and cookie planning for isolated FARM workers.
// Never logs or returns plaintext 2FA secrets.
export function validateTwoFaCheckpoint(raw,runId,allowedIds){
 if(!raw||raw.version!==1||raw.runId!==runId||!Array.isArray(raw.secrets))throw Error('Invalid 2FA worker checkpoint.');
 const allowed=new Set(allowedIds),seen=new Set();
 return raw.secrets.map(entry=>{
  if(!entry||!allowed.has(entry.profileId)||seen.has(entry.profileId)||typeof entry.encrypted!=='string'||!/^([A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(entry.encrypted)||entry.encrypted.length>16384||entry.encrypted.length<8||(entry.updatedAt!==undefined&&(!Number.isFinite(entry.updatedAt)||entry.updatedAt<0)))throw Error('Invalid checkpoint secret record.');
  seen.add(entry.profileId);return {profileId:entry.profileId,encrypted:entry.encrypted,updatedAt:entry.updatedAt||0};
 });
}
const scope=c=>(c.domain||'').replace(/^\./,'').toLowerCase()+'\n'+c.path+'\n'+c.name;
function sameCookie(a,b){
 return a.value===b.value&&!!a.secure===!!b.secure&&!!a.httpOnly===!!b.httpOnly&&
  (a.sameSite||'unspecified')===(b.sameSite||'unspecified'); // Cookie value/flags match; do not rewrite HttpOnly just to renew expiry.
}
export function planCookieUpdates(existing,incoming,cookieDetails){
 const old=new Map(existing.map(c=>[scope(c),c]));
 const latest=new Map(incoming.map(c=>[scope(c),c]));
 const toSet=[];
 for(const [key,item] of latest){
  const details=cookieDetails(item);if(!details)continue;
  const previous=old.get(key);
  if(previous&&sameCookie(previous,item))continue; // Avoid HttpOnly rewrite.
  // Never downgrade an existing HttpOnly cookie even if worker metadata differs.
  if(previous?.httpOnly)details.httpOnly=true;
  toSet.push(details);
 }
 return {toSet,toRemove:existing.filter(c=>!latest.has(scope(c)))};
}
