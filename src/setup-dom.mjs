export function setupScript(action){
 return `(() => {
  const norm = s => (s||'').replace(/\\s+/g,' ').trim();
  const bits = e => [e.getAttribute('aria-label'), e.innerText, e.textContent].map(v => norm(v||'')).filter(v => v && v.length < 80);
  const point = el => { const r = el.getBoundingClientRect(); return {x: Math.round(r.x + r.width/2), y: Math.round(r.y + r.height/2)}; };
  const all = [...document.querySelectorAll('button,[role="button"],[aria-label],[tabindex],a,div,span')];
  const acceptMode = !['send','send-click'].includes(${JSON.stringify(action)});
  // The Respond -> Confirm control is often a [role="menuitem"] INSIDE a
  // [role="menu"]. Excluding menus was correct for sending, not accepting.
  const interactive = e => e.matches('button,[role="button"],[role="menuitem"],a,[tabindex]') && !e.matches('[role="tab"]') && !e.closest(acceptMode?'nav,[role="navigation"],[role="tablist"],[aria-hidden="true"],[hidden]':'nav,[role="navigation"],[role="tablist"],[role="menu"],[aria-hidden="true"],[hidden]');
  const target = el => el ? (el.closest('button,[role="button"],[role="menuitem"],a,[tabindex]') || el) : null;
  // Match the smallest actionable element, never a large wrapper that merely
  // contains the words "Friends" / "Amigos" in another part of the profile.
  const actions = [...new Set(all.map(target).filter(e => {
   if (!e || !interactive(e)) return false;
   const r=e.getBoundingClientRect();
   return r.width>=25 && r.height>=18 && r.height<=110 && r.width<=480 && bits(e).length;
  }))];
  const findAction = re => actions.find(e => bits(e).some(t => re.test(t)));
  const seen = [...new Set(actions.flatMap(bits))].slice(0,12);
  if (['send','send-click'].includes(${JSON.stringify(action)})) {
   // Secondary -> primary only. No change to primary-side accept logic.
   const friendAdd = /(?:add (?:a )?friend|добавить в друзья|додати в друзі|añadir (?:a )?(?:mis )?amigos?|agregar (?:a )?amigos?|adicionar amig[oa]|adicionar aos amigos|ajouter(?: en)? ami(?:e)?|freund(?:in)? hinzufügen|als freund hinzufügen|vriend toevoegen|aggiungi (?:agli )?amici|aggiungi amico|dodaj do znajomych|arkadaş ekle|vriendschapsverzoek versturen|tilføj ven|legg til venn|lägga till vän|lägg till vän|lisää kaveriksi|přidat (?:mezi )?přátele|pridať medzi priateľov|adaugă (?:la )?prieteni|ismerősnek jelöl|thêm bạn bè|tambah(?:kan)? teman|เพิ่มเพื่อน|加为好友|添加好友|加好友|친구 추가|友達になる|友達を追加|إضافة صديق|أضف صديق|הוסף חבר)/i;
   const requestSent = /(?:cancel request|request sent|friend request sent|запрос отправлен|отменить запрос|заявку отправлено|solicitud enviada|solicitud de amistad enviada|cancelar solicitud|cancelar petición|cancelar peticion|cancelar pedido|cancelar convite|pedido enviado|convite enviado|demande envoyée|annuler la demande|annuler l’invitation|annuler invitation|anfrage gesendet|anfrage zurückziehen|anfrage abbrechen|richiesta inviata|annulla richiesta|zaproszenie wysłane|anuluj zaproszenie|istek gönderildi|isteği iptal et|verzoek verzonden|annuleer verzoek|đã gửi lời mời|permintaan terkirim|已发送好友请求|요청을 보냈습니다|リクエスト送信済み)/i;
   const friendAlready = /^(?:friends?|друзья|друзі|amigos?|amis?|freunde|vrienden|amici|znajomi|arkadaşlar|prieteni|barátok|bạn bè|teman|เพื่อน|好友|朋友|친구|友達|أصدقاء|חברים)$/i;
   const message = /^(?:message|messages|сообщение|сообщения|mensaje|mensagem|messagem|messenger|nachricht|nachricht senden|envoyer un message|invia messaggio|wiadomość|kirim pesan|pesan|ส่งข้อความ|メッセージ|消息|메시지)$/i;
   // A genuine friendship-state control appears among the profile header
   // action buttons, normally next to Message. Navigation/tab labels never
   // count. Without this positional corroboration return unknown, not 'already'.
   const msgActions=actions.filter(e => bits(e).some(t=>message.test(t)));
   const nearMessage=e => {
    const r=e.getBoundingClientRect();
    return msgActions.some(m=>{
     const q=m.getBoundingClientRect();
     const cy=r.y+r.height/2, my=q.y+q.height/2;
     return Math.abs(cy-my)<=90 && Math.abs((r.x+r.width/2)-(q.x+q.width/2))<=550;
    });
   };
   const add=actions.find(e=>bits(e).some(t=>friendAdd.test(t)) && (nearMessage(e)||!msgActions.length));
   if(add) {
    const label=bits(add)[0]||'';
    add.scrollIntoView({block:'nearest'});
    if (${JSON.stringify(action)} === 'send-click') {
     // A webview's background WebContents can ignore coordinate-based mouse input.
     // Trigger the exact live DOM control within its own page rather than focus
     // another profile and dispatch a global pointer position.
     if (typeof add.click !== 'function') return {error:'Найденная кнопка не поддерживает click',label};
     add.click();
     return {clicked:true,label,message:'Нажатие Add friend отправлено через DOM'};
    }
    return {pointer:point(add),label,message:'Найдена кнопка добавления в друзья'};
   }
   const sent=actions.find(e=>bits(e).some(t=>requestSent.test(t)) && nearMessage(e));
   if(sent)return {done:'sent'};
   const already=actions.find(e=>bits(e).some(t=>friendAlready.test(t)) && nearMessage(e));
   if(already)return {done:'already'};
   return {wait:true,hint:seen.join(' | ')||'кнопок нет'};
  }
  // Primary -> secondary. Unlike the send branch, the legacy implementation
  // used broad text searches (including the profile's "Friends" NAVIGATION tab)
  // and sent mouse events to background WebContents. That could both silently
  // skip requests and report success without accepting anything.
  const currentAction=${JSON.stringify(action)};
  const msg=actions.filter(e=>bits(e).some(t=>/^(?:message|send message|сообщение|написать сообщение)$/i.test(t)));
  const title=[...document.querySelectorAll('h1,[role="heading"]')].find(e=>{
   const r=e.getBoundingClientRect();return r.width>20&&r.height>15;
  });
  const nearHeader=(e,vertical=180)=>{
   const r=e.getBoundingClientRect(), cx=r.x+r.width/2,cy=r.y+r.height/2;
   if(msg.length)return msg.some(m=>{
    const q=m.getBoundingClientRect();
    return Math.abs(cy-(q.y+q.height/2))<=vertical && Math.abs(cx-(q.x+q.width/2))<=650;
   });
   if(title){const q=title.getBoundingClientRect();return Math.abs(cy-(q.y+q.height/2))<=vertical && Math.abs(cx-(q.x+q.width/2))<=1000;}
   return false;
  };
  const exact=e=>bits(e).some(t=>/^(?:confirm|confirm request|confirm friend request|accept request|подтвердить|подтвердить запрос|принять заявку)$/i.test(t));
  const respondText=e=>bits(e).some(t=>/^(?:respond|respond to friend request|respond to request|ответить)$/i.test(t));
  const confirm=actions.find(e=>exact(e)&&nearHeader(e,330));
  const respond=actions.find(e=>respondText(e)&&nearHeader(e,140));
  // An explicit friendship control next to Message is required for success.
  // A "Friends" link below the cover image is NOT proof of friendship.
  const friends=actions.find(e=>bits(e).some(t=>/^(?:friends|друзья)$/i.test(t))&&nearHeader(e,100));
  const add=actions.find(e=>bits(e).some(t=>/^(?:add (?:a )?friend|добавить в друзья)$/i.test(t))&&nearHeader(e,100));
  // Pending actions take priority over friendship labels elsewhere on the page.
  const chosen=confirm||respond;
  if(chosen){
   const kind=confirm?'confirm':'respond';
   const label=bits(chosen)[0]||kind;
   chosen.scrollIntoView({block:'nearest'});
   if(currentAction==='accept-click-'+kind){
    if(typeof chosen.click!=='function')return {error:'У кнопки нет click',kind,label};
    chosen.click();
    return {clicked:true,kind,label,message:'Действие выполнено в webview, проверяем изменение экрана'};
   }
   return {pointer:point(chosen),kind,label,message:kind==='respond'?'Открываем Respond':'Подтверждаем заявку'};
  }
  if(friends)return {done:'accepted',hint:'Дружба подтверждена кнопкой профиля'};
  if(add)return {done:'needs-send',hint:'В шапке профиля доступна Add friend, входящей заявки нет'};
  return {wait:true,hint:seen.join(' | ')||'кнопок нет'};
 })()`;
}
