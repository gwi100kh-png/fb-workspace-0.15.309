// Serialized into the page with each automation. No scrolling for visible targets.
export function revealTarget(element){
 if(!element)return;
 const r=element.getBoundingClientRect();
 let top=0,left=0,right=globalThis.innerWidth||Infinity,bottom=globalThis.innerHeight||Infinity;
 for(let p=element.parentElement;p&&p!==document.body;p=p.parentElement){
  const s=getComputedStyle(p),b=p.getBoundingClientRect();
  if(/auto|scroll|hidden|clip/.test(s.overflowY||s.overflow||'')){top=Math.max(top,b.top);bottom=Math.min(bottom,b.top+b.height);}
  if(/auto|scroll|hidden|clip/.test(s.overflowX||s.overflow||'')){left=Math.max(left,b.left);right=Math.min(right,b.left+b.width);}
 }
 if(r.top>=top&&r.left>=left&&r.top+r.height<=bottom&&r.left+r.width<=right)return;
 // Remember an unsuccessful reveal: polling must not pull the same viewport
 // repeatedly when Facebook keeps the control clipped or covered.
 const key='__fwRevealPositions';const cache=globalThis[key]||(globalThis[key]=new WeakMap());
 const geometry=[r.top,r.left,r.width,r.height,top,left,right,bottom].join(':');
 if(cache.get(element)===geometry)return;
 element.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'instant'});
 const after=element.getBoundingClientRect();
 cache.set(element,[after.top,after.left,after.width,after.height,top,left,right,bottom].join(':'));
}
