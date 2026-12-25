import {test} from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import http from 'node:http';
import {once} from 'node:events';
import {SocksBridges} from '../src/socks-bridge.mjs';

async function fixture(t){
 const connections=new Set(),seen=[];
 const server=net.createServer(socket=>{
  connections.add(socket);socket.on('close',()=>connections.delete(socket));socket.on('error',()=>{});
  let data=Buffer.alloc(0),stage=0;
  socket.on('data',chunk=>{
   data=Buffer.concat([data,chunk]);
   for(;;){
    if(stage===0){if(data.length<2||data.length<2+data[1])return;assert.equal(data[0],5);data=data.subarray(2+data[1]);socket.write(Buffer.from([5,2]));stage=1;}
    else if(stage===1){
     if(data.length<2||data.length<3+data[1])return;
     const ulen=data[1],plen=data[2+ulen];if(data.length<3+ulen+plen)return;
     const username=data.subarray(2,2+ulen).toString(),password=data.subarray(3+ulen,3+ulen+plen).toString();
     data=data.subarray(3+ulen+plen);
     if(username!=='user'||password!=='p@ss'){socket.end(Buffer.from([1,1]));return;}
     socket.write(Buffer.from([1,0]));stage=2;
    }else if(stage===2){
     if(data.length<5)return;assert.equal(data[3],3,'target DNS must be resolved remotely');
     const len=data[4];if(data.length<7+len)return;
     seen.push({host:data.subarray(5,5+len).toString(),port:data.readUInt16BE(5+len)});
     data=data.subarray(7+len);socket.write(Buffer.from([5,0,0,1,127,0,0,1,0,80]));stage=3;
    }else{
     if(!data.length)return;
     if(data.toString().startsWith('ping'))socket.end('pong');
     else if(data.includes(Buffer.from('\r\n\r\n')))socket.end('HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nOK');
     return;
    }
   }
  });
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const bridge=new SocksBridges();
 t.after(async()=>{await bridge.closeAll();for(const s of connections)s.destroy();await new Promise(resolve=>server.close(resolve));});
 return {bridge,seen,proxy:{server:'socks5://127.0.0.1:'+server.address().port,username:'user'}};
}
function get(url){return new Promise((resolve,reject)=>{const u=new URL(url);const req=http.get({hostname:u.hostname,port:u.port,path:'http://remote.invalid/path'},res=>{let body='';res.on('data',x=>body+=x);res.on('end',()=>resolve({status:res.statusCode,body}));});req.on('error',reject);});}
test('authenticated SOCKS5 routes HTTP and CONNECT with remote DNS; closes on change',async t=>{
 const {bridge,proxy,seen}=await fixture(t);const options=await bridge.options('one',proxy,'p@ss');
 assert.equal(options.mode,'fixed_servers');assert(!options.proxyRules.includes('DIRECT'));
 assert.deepEqual(await get(options.proxyRules),{status:200,body:'OK'});
 const u=new URL(options.proxyRules);
 const result=await new Promise((resolve,reject)=>{
  const request=http.request({hostname:u.hostname,port:u.port,method:'CONNECT',path:'secure.invalid:443'});
  request.on('error',reject);request.on('connect',(res,socket)=>{assert.equal(res.statusCode,200);let text='';socket.on('data',x=>text+=x);socket.on('end',()=>resolve(text));socket.on('error',reject);socket.write('ping');});request.end();
 });
 assert.equal(result,'pong');assert.deepEqual(seen,[{host:'remote.invalid',port:80},{host:'secure.invalid',port:443}]);
 assert.deepEqual(await bridge.options('one',undefined),{mode:'direct'});assert.equal(bridge.servers.size,0);
 await assert.rejects(()=>get(options.proxyRules));
});
test('wrong SOCKS password fails without direct fallback',async t=>{
 const {bridge,proxy,seen}=await fixture(t);const opts=await bridge.options('one',proxy,'wrong');
 const result=await get(opts.proxyRules);assert(result.status>=400);assert.equal(seen.length,0);
});
test('HTTP and unauthenticated SOCKS keep native routing',async()=>{
 const bridge=new SocksBridges();
 for(const server of ['http://host:80','socks5://host:1080'])assert.equal((await bridge.options('one',{server})).proxyRules,server);
 assert.equal(bridge.servers.size,0);
});
