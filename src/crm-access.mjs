// Pure session gate: authorization state is never restored from an offline disk cache.
export class CrmAccess {
 constructor({request,clock=()=>performance.now(),onDenied=()=>{}}){this.request=request;this.clock=clock;this.onDenied=onDenied;this.token='';this.user=null;this.validUntil=0;this.denied=false;this.notified=false;}
 valid(){return !this.denied&&!!this.token&&!!this.user;}
 assert(){if(!this.valid())throw Error('Доступ к программе закрыт. Войди снова.');}
 accept(data){
  if(!data?.user?.id||!data.user.active||data.user.deleted||data.user.appAccess===false||!['admin','employee'].includes(data.user.role)||!Number.isFinite(data.validForSeconds)||data.validForSeconds<=0||data.validForSeconds>60)throw Error('Некорректный ответ CRM.');
  this.user=data.user;this.denied=false;this.notified=false;this.validUntil=Infinity;
 }
 async login(username,password,deviceName){const data=await this.request('/api/desktop/login',{username,password,deviceName});if(typeof data.token!=='string'||! /^(?:[A-Za-z0-9_-]{43}|[a-f0-9]{64})$/.test(data.token))throw Error('Некорректная сессия CRM.');this.token=data.token;this.accept(data);return this.user;}
 async resume(token){this.token=token;this.user=null;this.validUntil=0;await this.check();this.assert();return this.user;}
 inherit(token,user){this.token=token;this.accept({user,validForSeconds:45});}
 async check(){try{const data=await this.request('/api/desktop/session',undefined,this.token);this.accept(data);}catch(e){if(e.status===401||e.status===403){this.denied=true;this.validUntil=0;}throw e;}}
 async enforce(){if(!this.valid()&&!this.notified){this.notified=true;await this.onDenied();}}
}

// Most recent scheduled Warsaw 09:00 slot, independent of the computer timezone.
export function dailySlot(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Warsaw',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
 const date=new Date(Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day)));
 if(Number(parts.hour)<9)date.setUTCDate(date.getUTCDate()-1);
 return date.toISOString().slice(0,10);
}
