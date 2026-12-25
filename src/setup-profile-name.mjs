export function profileNameDOM(){
 const normalize=s=>String(s||'').replace(/\s+/g,' ').trim();
 const valid=t=>t.length>1&&t.length<80&&!/^(chats?|messenger|messages?|чаты?|чат[иі]|сообщения|повідомлення|facebook|home|главная|friends|друзья|notifications?|уведомления|сповіщення|menu|меню|profile|профиль|профіль|search|поиск|пошук|posts|photos|reels|about|intro|войти|log in)$/i.test(t)&&!/^\(?\d+\)?$/.test(t);
 const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&!e.closest('[hidden],[aria-hidden="true"],[role="navigation"],[role="complementary"],[role="dialog"],[role="banner"]');};
 const headings=[...document.querySelectorAll('h1,[role="heading"][aria-level="1"]')].filter(visible).map(e=>normalize((e.innerText||e.textContent||'').split('\n')[0])).filter(valid);
 // Observed profile-name markup supplied by the user. No generated CSS
 // classes, font-size threshold or nearby avatar/friend-count requirement.
 if(!headings.length){
  const names=[...document.querySelectorAll('span[dir="auto"] > div[role="button"][tabindex="0"]')].filter(visible).filter(e=>!e.closest('[role="feed"],[role="article"],[role="menu"],[role="listbox"]')).flatMap(button=>{
   const children=[...button.children];
   const label=children.find(e=>e.tagName==='SPAN');
   const overlay=children.find(e=>e.getAttribute('role')==='none'&&e.getAttribute('data-visualcompletion')==='ignore');
   if(!label||!overlay||normalize(overlay.textContent))return [];
   const name=normalize(label.innerText||label.textContent);
   if(!valid(name)||normalize(button.innerText||button.textContent)!==name)return [];
   return [name];
  });
  if(names.length)headings.push(...names);
 }
 // Some profile layouts use h2 or a styled span. Require nearby profile
 // evidence (avatar and friend count), never arbitrary large sidebar text.
 if(!headings.length){
  const candidates=[...document.querySelectorAll('h2,[role="heading"],span')].filter(visible).filter(e=>{
   const t=normalize(e.innerText||e.textContent);
   if(!valid(t)||/\d/.test(t)||parseFloat(getComputedStyle(e).fontSize)<24)return false;
   for(let node=e.parentElement,depth=0;node&&node!==document.body&&depth<4;node=node.parentElement,depth++){
    const txt=normalize(node.innerText||node.textContent);
    if(txt.length>1500)break;
    if(node.querySelector('img,svg image')&&/\d+\s+(friends?|друзей|друга|друзья|друзів)/i.test(txt))return true;
   }
   return false;
  }).map(e=>normalize(e.innerText||e.textContent));
  headings.push(...candidates);
 }
 const unique=[...new Set(headings)];
 const title=normalize(document.title).replace(/^\(\d+\+?\)\s*/, '');
 const match=title.match(/^(.+?)\s*[|–—-]\s*Facebook$/i);
 const titleName=match?normalize(match[1]):'';
 if(unique.length===1&&(!valid(titleName)||unique[0]===titleName))return unique[0];
 if(unique.length>1&&valid(titleName)&&unique.includes(titleName))return titleName;
 // Do not mistake any arbitrary large text (e.g. the Chats panel) for a name.
 if(!unique.length&&valid(titleName))return titleName;
 return '';
}
export const profileNameScript=()=>`(${profileNameDOM.toString()})()`;
export const isInterfaceName=name=>/^(chats?|messenger|messages?|чаты?|чат[иі]|сообщения|повідомлення|facebook|home|главная|notifications?|уведомления)$/i.test(String(name||'').trim());
