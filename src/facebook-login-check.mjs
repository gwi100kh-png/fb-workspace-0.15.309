// Local diagnostics only. Cookies cannot prove the server still accepts a session.
export function facebookLoginCheck(cookies,url='',now=Date.now()){
 try{
  const u=new URL(url);
  if(/(^|\.)facebook\.com$/.test(u.hostname)){
   if(/^\/(checkpoint|challenge|two_step_verification)(\/|$)/i.test(u.pathname))return {error:'Facebook требует дополнительную проверку. Открой профиль и пройди её вручную.'};
   if(/^\/(login(?:\.php)?|recover)(\/|$)/i.test(u.pathname))return {error:'Открыта страница входа Facebook. Войди в этот профиль вручную.'};
  }
 }catch{}
 const valid=cookies.filter(c=>/(^|\.)facebook\.com$/.test(c.domain||'')&&c.value&&(c.expirationDate===undefined||c.expirationDate*1000>now));
 const uid=valid.find(c=>c.name==='c_user'&&/^\d+$/.test(c.value))?.value;
 if(!uid)return {error:'Не найдены действующие cookies c_user. Войди в Facebook в этом профиле.'};
 if(!valid.some(c=>c.name==='xs'))return {error:'Не найдены действующие cookies сессии xs. Войди в Facebook в этом профиле.'};
 return {uid};
}
