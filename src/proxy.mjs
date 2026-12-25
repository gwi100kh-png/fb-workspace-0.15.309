export function parseProxy(input) {
 if (!input || input.server===undefined || input.server==='') return undefined;
 if (typeof input.server!=='string' || input.server.length>2048 || (input.username!==undefined && typeof input.username!=='string') || (input.password!==undefined && typeof input.password!=='string')) throw Error('Проверь данные прокси.');
 if(!input.server.trim())return undefined;
 try {
  const u=new URL(input.server.includes('://')?input.server.trim():'http://'+input.server.trim());
  if(!['http:','https:','socks5:'].includes(u.protocol)||!u.hostname||!['','/'].includes(u.pathname)||u.search||u.hash)throw Error();
  if(!/^[a-z0-9.-]+$/i.test(u.hostname)&&!/^\[[0-9a-f:.]+\]$/i.test(u.hostname))throw Error();
  const username=decodeURIComponent(u.username) || input.username || '';
  const password=decodeURIComponent(u.password) || input.password || '';
  if(username.length>512||password.length>2048)throw Error();
  const port=Number(u.port||(u.protocol==='https:'?443:u.protocol==='socks5:'?1080:80));
  if(!Number.isInteger(port)||port<1||port>65535)throw Error();
  if(u.protocol==='socks5:'&&(new TextEncoder().encode(username).length>255||new TextEncoder().encode(password).length>255))throw Error();
  return {server:u.protocol+'//'+u.hostname+':'+port,username,password};
 }catch(e){throw Error('Формат прокси: http://host:port или socks5://user:password@host:port.');}
}
export function proxyOptions(proxy) {
 return proxy ? {mode:'fixed_servers',proxyRules:proxy.server,proxyBypassRules:'<-loopback>'} : {mode:'direct'};
}
export function proxyAuthMatches(proxy, auth) {
 if(!proxy||!auth.isProxy)return false;
 const u=new URL(proxy.server);
 return u.hostname.toLowerCase()===auth.host.toLowerCase() && Number(u.port||(u.protocol==='https:'?443:u.protocol==='socks5:'?1080:80))===auth.port;
}

// In host:port:login:password@name, @ separates the saved proxy name.
/** @returns {{server:string,username:string,password:string,name?:string}|undefined} */
export function parseProxyLine(line) {
 if(typeof line!=='string'||line.length>4096)throw Error('Вставь одну строку прокси.');
 const text=line.trim();if(!text)return undefined;
 if(/[\r\n]/.test(text))throw Error('Вставь только один прокси.');
 const match=text.match(/^(?:(https?|socks5):\/\/)?(\[[0-9a-f:.]+\]|[a-z0-9.-]+):(\d+):([^:]+):(.*)$/i);
 if(match){
  const [,scheme,host,port,username,tail]=match;
  const separator=tail.indexOf('@');
  const password=separator<0?tail:tail.slice(0,separator);
  const name=separator<0?undefined:tail.slice(separator+1).trim();
  if(name!==undefined&&(!name||name.length>60))throw Error('После @ укажи имя прокси: от 1 до 60 символов.');
  const parsed=parseProxy({server:(scheme||'http')+'://'+host+':'+port,username,password});
  return name===undefined?parsed:{...parsed,name};
 }
 return parseProxy({server:text});
}
