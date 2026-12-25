import {net} from 'electron';
import type {Session,AuthInfo} from 'electron';
import {isIP} from 'node:net';
export function lookupExit(ses:Session,authenticate:(auth:AuthInfo)=>[string,string]|undefined){
 let abort=()=>{};
 const result=new Promise<{ip:string;country:string}>((resolve,reject)=>{
  const request=net.request({url:'https://ipwho.is/?fields=success,ip,country_code&_='+Date.now(),session:ses,method:'GET',redirect:'error',useSessionCookies:false});
  let done=false,authAttempted=false;
  const finish=(error?:Error,data?:{ip:string;country:string})=>{if(done)return;done=true;clearTimeout(timer);if(error){request.abort();reject(error);}else resolve(data!);};
  const timer=setTimeout(()=>finish(Error('Нет ответа за 15 секунд.')),15000);
  abort=()=>finish(Error('Проверка отменена.'));
  request.setHeader('Cache-Control','no-cache, no-store');request.setHeader('Pragma','no-cache');
  request.on('login',(auth,callback)=>{if(authAttempted){callback();return;}authAttempted=true;try{const credentials=authenticate(auth);if(credentials)callback(...credentials);else callback();}catch{callback();}});
  request.on('error',()=>finish(Error('Ошибка соединения или авторизации прокси.')));
  request.on('response',response=>{
   if(response.statusCode!==200){finish(Error(response.statusCode===429?'Сервис проверки ограничил запросы. Повтори позже.':'Сервис проверки недоступен.'));return;}
   let body='';response.on('data',chunk=>{body+=chunk.toString();if(body.length>65536)finish(Error('Некорректный ответ сервиса.'));});
   response.on('error',()=>finish(Error('Ответ сервиса прерван.')));
   response.on('end',()=>{try{const data=JSON.parse(body);if(data.success!==true||typeof data.ip!=='string'||!isIP(data.ip)||typeof data.country_code!=='string'||! /^[A-Z]{2}$/.test(data.country_code))throw Error();finish(undefined,{ip:data.ip,country:data.country_code});}catch{finish(Error('Сервис не смог определить IP и страну.'));}});
  });
  request.end();
 });
 return {result,cancel:()=>abort()};
}
