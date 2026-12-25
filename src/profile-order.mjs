export function initializeProfileOrder(profiles){
 let next=Math.max(0,...profiles.map(p=>Number.isFinite(p.creationOrder)?p.creationOrder:0));
 for(const p of profiles)if(!Number.isFinite(p.creationOrder))p.creationOrder=++next;
}
export function nextProfileOrder(profiles){return Math.max(0,...profiles.map(p=>p.creationOrder||0))+1;}
export function sortProfilesByCreation(profiles,newestFirst=false){
 return profiles.map((p,i)=>({p,order:p.creationOrder??i})).sort((a,b)=>(newestFirst?-1:1)*(a.order-b.order)).map(x=>x.p);
}
