export function bmCheckDOM(job){
 const text=e=>(e?.innerText||e?.textContent||'').replace(/\s+/g,' ').trim();
 const visible=e=>!!e?.getClientRects().length&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden';
 const all=(s,root=document)=>[...root.querySelectorAll(s)].filter(visible);
 const wait=message=>({message:message||'Чек БМ: ожидаем сведения об ограничениях…'});
 const click=(e,phase)=>{
  if(!e||e.disabled||e.getAttribute('aria-disabled')==='true')return wait();
  e.scrollIntoView({block:'nearest',inline:'nearest'});
  const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);
  if(!hit||!(hit===e||e.contains(hit)))return wait('Чек БМ: кнопка перекрыта, ожидаем…');
  return {phase,pointer:{x,y},message:'Чек БМ: ожидаем переход…'};
 };
 if(!/(^|\.)facebook\.com$/.test(location.hostname))return wait();
 if(/\/(login|checkpoint|challenge|recover|two_step_verification)(\/|\.|$)/.test(location.pathname))return {done:true,result:'unknown',message:'Не удалось проверить: требуется вход или проверка Facebook.'};
 if(location.pathname.startsWith('/forced_account_switch')){
  if(job.phase==='switch-wait')return wait('Чек БМ: ожидаем переключение на основной профиль…');
  return click(all('button,[role="button"],input[type="submit"],a').find(e=>/^(Continue|Продолжить)$/i.test(text(e)||e.value||'')),'switch-wait');
 }
 if(!location.pathname.startsWith('/business-support-home'))return wait();
 const dialogs=all('[role="dialog"],[aria-modal="true"]');
 const heading=all('h1,h2,h3,h4,div,span').find(e=>/^Ask Meta AI business assistant for help with your ads$/i.test(text(e)));
 let tip=dialogs.find(e=>/Ask Meta AI business assistant for help with your ads/i.test(text(e)));
 // Resolve the content card even when role=dialog belongs to a full-screen wrapper.
 if(heading){
  let node=heading;
  for(let n=0;n<12&&node&&node!==document.body;n++,node=node.parentElement){
   if(text(node).length>2500)break;
   const box=node.getBoundingClientRect();
   if(box.width>=250&&box.height>=200&&all('button,[role="button"],a',node).some(e=>/^Start chat$/i.test(text(e)))){tip=node;break;}
  }
 }
 // The exact close glyph supplied from the live Meta AI dialog.
 const closeGlyph='M14.017 2.268a.759.759 0 0 0-1.074 0L8.15 7.06 3.358 2.268a.759.759 0 1 0-1.074 1.074l4.792 4.792-4.792 4.793a.759.759 0 0 0 .54 1.295.78.78 0 0 0 .542-.22l4.792-4.793L12.951 14a.748.748 0 0 0 .54.221.759.759 0 0 0 .541-1.295L9.24 8.134l4.793-4.792a.759.759 0 0 0 0-1.074h-.016z';
 const compact=value=>(value||'').replace(/\s+/g,'');
 let exactClose;
 if(heading){
  let scope=heading;
  for(let n=0;n<14&&scope&&scope!==document.body;n++,scope=scope.parentElement){
   if(text(scope).length>2500)break;
   const matches=all('path[d]',scope).filter(e=>compact(e.getAttribute('d'))===compact(closeGlyph));
   if(matches.length>1)break;
   if(matches.length===1){
    const svg=matches[0].closest('svg');if(!svg)break;
    const control=svg.closest('button,[role="button"],a,[tabindex]');
    exactClose=control&&scope.contains(control)?control:svg;
    // Some versions put the click handler on an unlabelled HTML wrapper.
    if(exactClose===svg){let parent=svg.parentElement;while(parent&&parent!==scope){const b=parent.getBoundingClientRect();if(b.width<8||b.width>80||b.height<8||b.height>80)break;exactClose=parent;parent=parent.parentElement;}}
    tip=scope;break;
   }
  }
 }
 if(exactClose){
  const attempts=job.tipAttempts||0;
  if(job.phase==='tip-wait'&&Date.now()-(job.tipClickedAt||0)<4000)return wait('Чек БМ: ожидаем исчезновение окна Meta AI…');
  if(attempts>=3)return {done:true,result:'unknown',message:'Крестик Meta AI найден, но окно не закрылось после 3 кликов.'};
  const result=click(exactClose,'tip-wait');
  if(result.pointer)Object.assign(result,{tipAttempts:attempts+1,tipClickedAt:Date.now(),message:'Чек БМ: нажимаем крестик Meta AI по точному SVG…'});
  return result;
 }
 if(tip){
  const backdropAttempts=job.backdropAttempts||0;
  if(job.phase==='backdrop-wait'&&Date.now()-(job.backdropClickedAt||0)<2500)return wait('Чек БМ: ожидаем закрытие окна после клика по фону…');
  if(backdropAttempts>=2)return {done:true,result:'unknown',message:'Окно Meta AI не закрылось после двух кликов по фону. Закрой его вручную и повтори чек.'};
  const box=tip.getBoundingClientRect(),width=typeof innerWidth==='number'?innerWidth:document.documentElement.clientWidth,height=typeof innerHeight==='number'?innerHeight:document.documentElement.clientHeight;
  const points=[{x:box.left-32,y:box.top+Math.min(100,box.height/2)},{x:box.left+box.width+32,y:box.top+Math.min(100,box.height/2)},{x:box.left+box.width/2,y:box.top-32}];
  for(const point of points){
   if(point.x<8||point.y<8||point.x>width-8||point.y>height-8)continue;
   const hit=document.elementFromPoint(point.x,point.y);
   if(!hit||hit===document.body||hit===document.documentElement||tip.contains(hit)||hit.closest('button,a,input,textarea,select,[role="button"],[role="link"]'))continue;
   // A backdrop must cover most of the viewport; underlying page cards are rejected.
   const r=hit.getBoundingClientRect(),style=getComputedStyle(hit);
   if(r.width<width*.8||r.height<height*.8||!['fixed','absolute'].includes(style.position))continue;
   return {phase:'backdrop-wait',pointer:point,backdropAttempts:backdropAttempts+1,backdropClickedAt:Date.now(),message:'Чек БМ: закрываем окно кликом по серому фону…'};
  }
  if(backdropAttempts)return wait('Чек БМ: ожидаем доступный серый фон…');
  const attempts=job.tipAttempts||0;
  if(job.phase==='tip-wait'&&Date.now()-(job.tipClickedAt||0)<4000)return wait('Чек БМ: ожидаем закрытие подсказки Meta AI…');
  if(attempts>=3)return {done:true,result:'unknown',message:'Не удалось закрыть окно Meta AI после 3 попыток. Закрой его вручную и повтори чек.'};
  const controls=all('button,[role="button"],a,[tabindex]',tip);
  let close=controls.find(e=>/^(Close(?: dialog)?|Dismiss|Закрыть|×)$/i.test(e.getAttribute('aria-label')||e.getAttribute('title')||text(e)));
  if(!close){
   // Only a compact icon in the upper-right corner of this identified modal.
   // No fixed screen coordinates and no page-wide search for an arbitrary X.
   const box=tip.getBoundingClientRect();
   const candidates=[...new Set(all('svg,i',tip).map(icon=>icon.closest('button,[role="button"],a,[tabindex]')||icon))].filter(e=>{
    if(!tip.contains(e)||text(e)||e.getAttribute('aria-label')||e.getAttribute('title'))return false;
    const r=e.getBoundingClientRect();
    return r.width>=8&&r.width<=64&&r.height>=8&&r.height<=64&&
     r.left>=box.left+box.width-90&&r.left+r.width<=box.left+box.width+2&&
     r.top>=box.top-2&&r.top+r.height<=box.top+90;
   });
   if(candidates.length===1)close=candidates[0];
  }
  if(!close)return wait('Чек БМ: ожидаем доступный крестик окна Meta AI…');
  const result=click(close,'tip-wait');
  if(result.pointer)Object.assign(result,{tipAttempts:attempts+1,tipClickedAt:Date.now()});
  return result;
 }
 if(heading)return wait('Чек БМ: окно Meta AI ещё открыто, ожидаем его элементы…');
 if(dialogs.length)return wait('Чек БМ: неизвестное окно мешает проверке.');
 // Match the restriction and asset type within a small card, never the whole page.
 const restricted=[];
 for(const label of all('span,div,p,strong').filter(e=>/^Business portfolio$/i.test(text(e)))){
  let card=label;
  for(let n=0;n<5&&card&&card!==document.body;n++,card=card.parentElement){
   const value=text(card);if(value.length>700)break;
   if(all('span,div,p,strong',card).some(e=>/^(Ad account|Facebook account|Page)$/i.test(text(e))))break;
   if(all('span,div,p,strong',card).some(e=>/^(Restricted|Disabled)$/i.test(text(e)))){
    restricted.push(value);break;
   }
  }
 }
 if(restricted.length)return {done:true,result:'restricted',message:'Бан / ограничение БМ: '+[...new Set(restricted)].join('; ')};
 if(all('h1,h2,h3,h4,div,span,p').some(e=>/^No account or asset issues$/i.test(text(e))))return {done:true,result:'clear_recent',message:'Нет проблем за последние 30 дней (полный статус всех БМ не подтверждён).'};
 // The assistant greeting and generic "Review my disabled asset" are not status evidence.
 const section=all('h1,h2,h3,h4,div,span').find(e=>/^Recent account issues$/i.test(text(e)));
 if(section&&job.phase!=='scanned'){section.scrollIntoView({block:'start'});return {phase:'scanned',message:'Чек БМ: читаем раздел проблем аккаунта…'};}
 return wait();
}
export const bmCheckScript=job=>'('+bmCheckDOM.toString()+')('+JSON.stringify({phase:job.phase,tipAttempts:job.tipAttempts,tipClickedAt:job.tipClickedAt,backdropAttempts:job.backdropAttempts,backdropClickedAt:job.backdropClickedAt})+')';
