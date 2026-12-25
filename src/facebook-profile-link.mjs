import {facebookLoginCheck} from './facebook-login-check.mjs';
// c_user identifies the account owner; i_user/current URL may identify a Page.
export function facebookProfileLink(cookies,now=Date.now()){
 const valid=cookies.filter(c=>/(^|\.)facebook\.com$/.test(c.domain||'')&&(c.expirationDate===undefined||c.expirationDate*1000>now));
 const ids=new Set(valid.filter(c=>c.name==='c_user'&&/^\d+$/.test(c.value||'')).map(c=>c.value));
 if(ids.size>1)throw Error('В сессии несколько ID Facebook. Проверь вход в профиль.');
 const result=facebookLoginCheck(valid,'',now);
 if(result.error)throw Error(result.error);
 return 'https://www.facebook.com/profile.php?id='+result.uid;
}
export const validFacebookProfileLink=url=>typeof url==='string'&&/^https:\/\/www\.facebook\.com\/profile\.php\?id=\d+$/.test(url);
