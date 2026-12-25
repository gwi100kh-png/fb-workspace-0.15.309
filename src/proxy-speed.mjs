// A bounded, single-request estimate. Bytes are counted, never retained.
export const SPEED_BYTES=5_000_000;
export const SPEED_TIMEOUT=10_000;
export function measureProxySpeed(requestFactory,session,authenticate,{now=()=>performance.now(),timeout=SPEED_TIMEOUT}={}){
 let cancel=()=>{};
 const result=new Promise((resolve,reject)=>{
  const started=now();let bytes=0,done=false,attempted=false;
  const request=requestFactory({url:`https://speed.cloudflare.com/__down?bytes=${SPEED_BYTES}&_=${Date.now()}`,session,method:'GET',redirect:'error',useSessionCookies:false});
  const finish=(error,limited=false)=>{
   if(done)return;done=true;clearTimeout(timer);
   const elapsedMs=Math.max(1,now()-started);
   try{request.abort();}catch{}
   if(error)reject(error);
   else resolve({mbps:bytes*8/elapsedMs/1000,bytes,elapsedMs,limited});
  };
  const timer=setTimeout(()=>bytes>0?finish(null,true):finish(Error('Нет данных за 10 секунд.')),timeout);
  cancel=()=>finish(Error('Тест остановлен.'));
  request.on('error',()=>finish(Error('Ошибка соединения или авторизации прокси.')));
  request.on('login',(auth,callback)=>{
   if(attempted){callback();return;}attempted=true;
   try{const credentials=authenticate(auth);if(credentials)callback(...credentials);else callback();}catch{callback();}
  });
  request.on('response',response=>{
   if(done)return;
   if(response.statusCode!==200){finish(Error(response.statusCode===429?'Сервис ограничил запросы. Повтори позже.':'Сервис замера недоступен.'));return;}
   response.on('data',chunk=>{if(done)return;bytes+=Math.min(chunk.length,SPEED_BYTES-bytes);if(bytes>=SPEED_BYTES)finish(null);});
   response.on('error',()=>finish(Error('Загрузка прервана. Повтори тест.')));
   response.on('aborted',()=>finish(Error('Загрузка прервана. Повтори тест.')));
   response.on('end',()=>{if(!done)finish(Error('Получен неполный ответ сервиса.'));});
  });
  try{
   request.setHeader('Cache-Control','no-cache, no-store');
   request.setHeader('Pragma','no-cache');
   request.setHeader('Accept-Encoding','identity');
   request.end();
  }catch{finish(Error('Не удалось начать тест.'));}
 });
 return {result,cancel:()=>cancel()};
}
