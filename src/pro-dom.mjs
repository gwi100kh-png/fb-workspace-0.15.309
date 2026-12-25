import {revealTarget} from './automation-viewport.mjs';
export function proStep(job,reveal){
 const norm=s=>String(s||'').replace(/\s+/g,' ').trim();
 if(location.protocol!=='https:'||!['www.facebook.com','web.facebook.com','facebook.com','m.facebook.com'].includes(location.hostname))return {stop:true,message:'Pro: открыта другая страница.'};
 if(/\/login|\/checkpoint|\/challenge/.test(location.pathname))return {stop:true,message:'Pro: требуется вход или проверка Facebook.'};
 const visible=e=>!!e&&e.getClientRects().length>0&&!e.closest('[hidden],[aria-hidden="true"]')&&getComputedStyle(e).visibility!=='hidden';
 const dialogs=[...document.querySelectorAll('[role="dialog"],[aria-modal="true"]')].filter(visible);
 let root=dialogs.at(-1)||document;
 const label=e=>norm(e.getAttribute('aria-label')||e.textContent);
 const controls=(r)=>[...r.querySelectorAll('button,[role="button"],[role="menuitem"]')].filter(visible);
 const exact=(r,names)=>controls(r).find(e=>names.some(n=>n.toLowerCase()===label(e).toLowerCase())&&!e.disabled&&e.getAttribute('aria-disabled')!=='true');
 // This confirmation can live in a portal next to another dialog, with
 // aria-hidden inherited during transitions. Use rendered geometry and hit testing.
 const drawn=e=>!!e&&e.getClientRects().length>0&&!e.closest('[hidden]')&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none';
 const doneText=e=>/^(Done|Готово)$/i.test(norm(e.textContent));
 let audienceDone=null;
 if(/^step/.test(job.phase)){
  const heading=[...document.querySelectorAll('h1,h2,h3,span,div')].find(e=>drawn(e)&&/^(Default audience updated|Аудитория по умолчанию обновлена)$/i.test(norm(e.textContent)));
  if(heading){
   let panel=heading.parentElement;
   for(let depth=0;panel&&panel!==document.body&&depth<12;depth++,panel=panel.parentElement){
    const texts=[...panel.querySelectorAll('button,[role="button"],a,span,div')].filter(e=>drawn(e)&&doneText(e));
    if(!texts.length)continue;
    const leaf=texts.find(e=>![...e.children].some(c=>drawn(c)&&doneText(c)))||texts[0];
    let button=leaf.closest('button,[role="button"],a,[tabindex="0"]');
    if(!button||!panel.contains(button))button=leaf;
    // role=none wrappers still receive native mouse input through their text.
    if(!button.closest('[disabled],[aria-disabled="true"]')){audienceDone=button;root=panel;}
    break;
   }
  }
 }
 const signature=()=>norm(root===document?document.querySelector('main,[role="main"]')?.textContent:root.textContent).slice(0,18000);
 const click=(el,phase,message)=>{
  const before=el.getBoundingClientRect();
  reveal(el);
  const after=el.getBoundingClientRect();
  if(Math.abs(before.top-after.top)>1||Math.abs(before.left-after.left)>1)return {message:'Pro: прокручиваем к нужной кнопке…'};
  const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  if(x<0||y<0||x>=globalThis.innerWidth||y>=globalThis.innerHeight)return {message:'Pro: прокручиваем к нужной кнопке…'};
  const hit=document.elementFromPoint(x,y);
  if(!hit||!(hit===el||el.contains(hit)))return {message:'Pro: ожидаем доступность кнопки…'};
  globalThis.__fwProTarget={el,x,y};
  return {pointer:{x,y},phase,signature:signature(),message};
 };
 const off=exact(document,['Turn off professional mode','Turn off pro mode','Выключить профессиональный режим']);
 if(job.phase==='menu'||job.phase==='option'){
  if(off)return {already:true,message:'Профессиональный режим уже включён.'};
  const option=exact(document,['Turn on pro mode','Turn on professional mode','Включить профессиональный режим']);
  if(option)return click(option,'confirm','Pro: открываем включение режима…');
  if(job.phase==='option')return {message:'Pro: ожидаем Turn on pro mode…'};
  // Facebook uses links, tabs or plain spans, and SVG or CSS-sprite icons.
  // Identify the navigation row by two visible text anchors, not aria labels.
  const textNodes=[...document.querySelectorAll('a,span,div,[role="tab"]')].filter(visible);
  const anchors=re=>textNodes.filter(e=>re.test(norm(e.textContent))).filter(e=>![...e.children].some(c=>visible(c)&&re.test(norm(c.textContent))));
  const abouts=anchors(/^(About|Информация)$/i),friends=anchors(/^(Friends|Друзья)$/i);
  const center=e=>{const r=e.getBoundingClientRect();return r.top+r.height/2;};
  const pair=abouts.map(a=>({a,f:friends.find(f=>f.getBoundingClientRect().left>a.getBoundingClientRect().left&&Math.abs(center(a)-center(f))<24)})).find(p=>p.f);
  if(pair){
   const anchorBefore=pair.a.getBoundingClientRect();
   reveal(pair.a);
   const anchorAfter=pair.a.getBoundingClientRect();
   if(Math.abs(anchorBefore.top-anchorAfter.top)>1||Math.abs(anchorBefore.left-anchorAfter.left)>1)return {message:'Pro: прокручиваем к вкладкам профиля…'};
   const a=pair.a.getBoundingClientRect(),f=pair.f.getBoundingClientRect();
   const rowY=center(pair.a);
   const more=anchors(/^(More|Ещё|Еще)$/i).filter(e=>Math.abs(center(e)-rowY)<24&&e.getBoundingClientRect().left>f.right);
   const after=Math.max(a.right,f.right,...more.map(e=>e.getBoundingClientRect().right));
   // Recognize the supplied horizontal three-circle SVG even when its
   // wrappers have role=none and the decorative SVG has aria-hidden=true.
   const dotWrappers=[];
   for(const svg of document.querySelectorAll('svg')){
    const circles=[...svg.querySelectorAll('circle')];
    if(circles.length!==3)continue;
    const points=circles.map(c=>({x:Number(c.getAttribute('cx')),y:Number(c.getAttribute('cy')),r:Number(c.getAttribute('r'))})).sort((a,b)=>a.x-b.x);
    if(!points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.r>0)||Math.abs(points[0].y-points[1].y)>0.5||Math.abs(points[1].y-points[2].y)>0.5||points[1].x-points[0].x<3||Math.abs((points[1].x-points[0].x)-(points[2].x-points[1].x))>0.5)continue;
    let wrapper=svg.parentElement;
    for(let depth=0;wrapper&&depth<6;depth++,wrapper=wrapper.parentElement){
     const r=wrapper.getBoundingClientRect();
     if(r.width>120||r.height>85)break;
     if(visible(wrapper)&&r.width>=24&&r.height>=20&&!norm(wrapper.textContent)){
      dotWrappers.push(wrapper);
      if(wrapper.matches('button,[role="button"],[tabindex="0"]'))break;
     }
    }
   }
   const floating=e=>{for(let p=e;p&&p!==document.body;p=p.parentElement){if(getComputedStyle(p).position==='fixed')return true;}return false;};
   let candidates=[...new Set([...document.querySelectorAll('button,[role="button"],[tabindex="0"]'),...dotWrappers])].filter(visible).filter(e=>{
    const r=e.getBoundingClientRect(),txt=norm(e.textContent);
    const iconOnly=!txt||/^[.·•⋯…\s]+$/.test(txt);
    const known=/^(More options|Options|Profile options|Profile settings|Actions for this profile|Действия|Дополнительно|[.·•⋯…]+)$/i.test(label(e));
    return !floating(e)&&!e.closest('[role="complementary"]')&&r.left>=after&&Math.abs(center(e)-rowY)<30&&r.width>=24&&r.width<=120&&r.height>=20&&r.height<=85&&!e.closest('[role="banner"],[role="dialog"],[role="article"]')&&!e.disabled&&!e.closest('[disabled],[aria-disabled="true"]')&&(iconOnly||known);
   });
   // Nested focusable wrappers describe one control, not two choices.
   candidates=candidates.filter(e=>!candidates.some(c=>c!==e&&c.contains(e)));
   if(candidates.length===1)return click(candidates[0],'option','Pro: открываем меню профиля…');
   reveal(pair.a);
  }else if(abouts[0])reveal(abouts[0]);

  return {message:'Pro: ожидаем кнопку ⋯ рядом с вкладками профиля…'};
 }
 if(job.phase==='confirm'){
  if(!dialogs.length)return {message:'Pro: ожидаем окно включения…'};
  const b=exact(root,['Turn on','Включить']);
  return b?click(b,'step0','Pro: включаем профессиональный режим…'):{message:'Pro: ожидаем Turn on…'};
 }
 const index=Number(job.phase.replace('step',''));
 if(!Number.isInteger(index)||index<0||index>7)return {stop:true,message:'Pro: неизвестный этап.'};
 if(job.signature&&signature()===job.signature)return {message:'Pro: ожидаем следующий экран…'};
 if(index===7)return {returnProfile:true,message:'Pro: возвращаемся на страницу профиля…'};
 if(!dialogs.length&&!audienceDone)return {message:'Pro: ожидаем окно настройки…'};
 const names=index===3||index===4?['Done','Готово']:['Next','Далее'];
 const b=(job.phase==='step4'?audienceDone:null)||exact(root,names)||controls(root).find(e=>names.some(n=>norm(e.textContent).toLowerCase()===n.toLowerCase())&&!e.disabled&&e.getAttribute('aria-disabled')!=='true');
 return b?click(b,'step'+(index+1),`Pro: ${names[0]} (${index+1}/7)…`):{message:`Pro: ожидаем ${names[0]} (${index+1}/7)…`};
}
export const proScript=job=>`(${proStep.toString()})(${JSON.stringify({phase:job.phase,signature:job.signature})},${revealTarget.toString()})`;

// Recheck after focus/layout changes, immediately before native input.
export const proTargetCheck=`(()=>{const t=globalThis.__fwProTarget;if(!t?.el?.isConnected)return false;const r=t.el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;if(x<0||y<0||x>=innerWidth||y>=innerHeight||Math.abs(x-t.x)>1||Math.abs(y-t.y)>1)return false;const h=document.elementFromPoint(x,y);return !!h&&(h===t.el||t.el.contains(h));})()`;
