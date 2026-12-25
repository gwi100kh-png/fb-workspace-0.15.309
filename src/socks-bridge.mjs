import {Server} from 'proxy-chain';
import {proxyOptions} from './proxy.mjs';

// Chromium needs a loopback bridge for authenticated SOCKS5.
export class SocksBridges {
 constructor(createServer=options=>new Server(options)){this.createServer=createServer;this.servers=new Map();}
 async close(id){
  const server=this.servers.get(id);
  if(server){await server.close(true);this.servers.delete(id);}
 }
 async options(id,proxy,password=''){
  await this.close(id);
  if(!proxy?.server.startsWith('socks5://')||!proxy.username)return proxyOptions(proxy);
  const upstream=new URL(proxy.server);
  upstream.protocol='socks5h:';
  upstream.username=proxy.username;upstream.password=password;
  const server=this.createServer({host:'127.0.0.1',port:0,verbose:false,
   prepareRequestFunction:()=>({upstreamProxyUrl:upstream.href})});
  try{await server.listen();}catch{
   await server.close(true).catch(()=>{});
   throw Error('Не удалось запустить подключение SOCKS5.');
  }
  this.servers.set(id,server);
  return proxyOptions({server:'http://127.0.0.1:'+server.port});
 }
 async closeAll(){await Promise.all([...this.servers.keys()].map(id=>this.close(id)));}
}
