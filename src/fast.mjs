export function blockFastRequest(enabled,details){
 if(!enabled||!['GET','HEAD'].includes(details.method||'GET'))return false;
 if(['image','media'].includes(details.resourceType))return true;
 if(details.resourceType==='mainFrame')return false;
 try{
  const u=new URL(details.url);
  if(['doubleclick.net','googlesyndication.com','googleadservices.com'].some(host=>u.hostname===host||u.hostname.endsWith('.'+host)))return true;
  return /\.(mp4|webm|m4s|m3u8|mp3|ogg|wav)(?:$)/i.test(u.pathname);
 }catch{return false;}
}

export function isFacebookPost(value){
 try{const u=new URL(value);if(!['facebook.com','www.facebook.com','m.facebook.com','web.facebook.com'].includes(u.hostname))return false;
 return /\/posts\/[^/]+/.test(u.pathname)||['/permalink.php','/story.php'].includes(u.pathname)&&!!u.searchParams.get('story_fbid');
 }catch{return false;}
}
export const FAST_CSS=`
:is(img,picture,video,audio):not([data-fw-post],[data-fw-post] *){visibility:hidden!important}
:is(video,audio):not([data-fw-post],[data-fw-post] *){display:none!important}
*:not([data-fw-post],[data-fw-post] *){background-image:none!important;animation:none!important;transition:none!important}
`;
// Runs in the page without Node or IPC; an observer follows Facebook's SPA dialogs.
export const FAST_MEDIA_SCRIPT=`(()=>{
 if(window.__fwFastInstalled)return;window.__fwFastInstalled=true;
 const postURL=${isFacebookPost.toString()};
 let root=null,scheduled=false;
 const retried=new WeakSet();
 const inside=e=>!!root&&(e===root||root.contains(e));
 document.addEventListener('play',e=>{if(e.target instanceof HTMLMediaElement&&!inside(e.target))e.target.pause();},true);
 function refresh(){
  scheduled=false;let next=null;
  if(postURL(location.href)){
   const dialogs=[...document.querySelectorAll('[role="dialog"]')].filter(e=>e.getBoundingClientRect().width>200&&e.getBoundingClientRect().height>180);
   dialogs.sort((a,b)=>{const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return y.width*y.height-x.width*x.height;});
   next=dialogs[0]||document.querySelector('[role="main"] [role="article"]')||document.querySelector('[role="main"]');
  }
  if(next!==root){if(root)root.removeAttribute('data-fw-post');root=next;if(root)root.setAttribute('data-fw-post','');}
  document.querySelectorAll('video,audio').forEach(e=>{if(!inside(e)){e.pause();e.autoplay=false;e.preload='none';}else if(e.error&&!retried.has(e)){retried.add(e);e.load();}});
  if(root)root.querySelectorAll('img').forEach(e=>{if(e.complete&&!e.naturalWidth&&!retried.has(e)){retried.add(e);const src=e.currentSrc||e.src;if(src)e.src=src;}});
 }
 function queue(){if(scheduled)return;scheduled=true;setTimeout(refresh,150);}
 new MutationObserver(queue).observe(document.documentElement,{childList:true,subtree:true});
 window.addEventListener('popstate',queue);window.addEventListener('hashchange',queue);
 window.__fwFastRefresh=refresh;refresh();
})();`;
