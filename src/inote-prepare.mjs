export async function prepareInote(wc,isCurrent,extract,{signal,timeout=45000,now=Date.now,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
 const check=()=>{signal?.throwIfAborted();if(wc.isDestroyed()||!isCurrent())throw Error('inote: профиль или вкладка переключены. Повтори запуск в нужном профиле.');};
 check();
 // Always navigate first, including when invoked from a Facebook Page or support.
 let abort;
 const cancelled=new Promise((_,reject)=>{abort=()=>reject(Error('inote: остановлено пользователем.'));signal?.addEventListener('abort',abort,{once:true});});
 const wait=promise=>Promise.race([promise,cancelled]);
 try{
 await wait(wc.loadURL('https://adsmanager.facebook.com'));
 check();const started=now();
 while(now()-started<timeout){
  check();
  const url=new URL(wc.getURL());
  if(/(^|\.)facebook\.com$/.test(url.hostname)&&/\/(login|checkpoint|challenge|recover|two_step_verification)(\/|\.|$)/.test(url.pathname))throw Error('inote: Ads Manager требует вход или проверку Facebook. Пройди её и нажми кнопку ещё раз.');
  if(url.hostname==='adsmanager.facebook.com'&&!wc.isLoading()){
   let token='';try{token=await wait(extract());}catch{}
   check();
   if(token)return token;
  }
  await wait(delay(500));
 }
 throw Error('inote: Ads Manager открыт, но токен не найден за 45 секунд. Проверь страницу и повтори запуск.');
 }finally{signal?.removeEventListener('abort',abort);}
}
