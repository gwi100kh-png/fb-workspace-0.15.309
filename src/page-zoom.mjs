import {fitZoom} from './policy.mjs';
export function pageZoomFactor(width,height,mode='normal',mobile=false){
 // Height changes the visible area only; fitting height caused zoom jumps on panel toggles.
 const base=mobile?1:fitZoom(width,900);
 return base*(mode==='large'?1.3:1);
}

export function interfaceZoomFactor(mode='normal') { return mode==='large'?1.3:1; }
// DOM measurements use CSS pixels; native child-view bounds use DIP.
export function pageViewBounds(w,h,headerHeight,mode='normal') {
 const scale=interfaceZoomFactor(mode),x=Math.min(w,Math.ceil(250*scale)),y=Math.min(h,Math.ceil(headerHeight*scale));
 return {x,y,width:Math.max(0,w-x),height:Math.max(0,h-y)};
}
