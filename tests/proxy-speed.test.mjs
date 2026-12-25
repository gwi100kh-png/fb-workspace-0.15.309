import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {measureProxySpeed,SPEED_BYTES} from '../src/proxy-speed.mjs';
function harness(options={}){
 const request=new EventEmitter(),response=new EventEmitter();let aborted=0,time=0,received;
 const headers={};Object.assign(request,{abort(){aborted++;request.emit('error',Error('abort'));},setHeader(k,v){headers[k]=v;},end(){}});
 response.statusCode=200;
 const session={id:'isolated'};
 const check=measureProxySpeed(o=>{received=o;return request;},session,auth=>auth.isProxy?['user','secret']:undefined,{now:()=>time,...options});
 return {request,response,check,headers,session,get options(){return received;},get aborted(){return aborted;},time(v){time=v;}};
}
test('bounded download uses isolated session, no cookies/cache and aborts exactly once on completion',async()=>{
 const h=harness();assert.equal(h.options.session,h.session);assert.equal(h.options.useSessionCookies,false);assert.equal(h.options.redirect,'error');assert.match(h.headers['Cache-Control'],/no-store/);
 h.request.emit('response',h.response);h.time(2000);h.response.emit('data',Buffer.alloc(SPEED_BYTES));
 const r=await h.check.result;assert.equal(r.mbps,20);assert.equal(r.bytes,SPEED_BYTES);assert.equal(h.aborted,1);
 h.response.emit('end');h.check.cancel();assert.equal(h.aborted,1);
});
test('cancellation and service errors stop the request without reporting speed',async()=>{
 for(const kind of ['cancel','http','network','partial']){
  const h=harness();const rejected=assert.rejects(h.check.result);
  if(kind==='cancel')h.check.cancel();
  if(kind==='network')h.request.emit('error',Error('private upstream URL'));
  if(kind==='http'){h.response.statusCode=429;h.request.emit('response',h.response);}
  if(kind==='partial'){h.request.emit('response',h.response);h.response.emit('data',Buffer.alloc(20));h.response.emit('end');}
  await rejected;assert.equal(h.aborted,1);
 }
});
test('timeout stops a stalled connection and bounds a slow download',async()=>{
 const empty=harness({timeout:10});await assert.rejects(empty.check.result,/Нет данных/);assert.equal(empty.aborted,1);
 const slow=harness({timeout:10});slow.request.emit('response',slow.response);slow.response.emit('data',Buffer.alloc(1000));slow.time(10000);
 const r=await slow.check.result;assert.equal(r.limited,true);assert.equal(r.bytes,1000);assert.equal(slow.aborted,1);
});
test('proxy credentials are attempted only once',async()=>{
 const h=harness();let calls=[];
 h.request.emit('login',{isProxy:true},(...args)=>calls.push(args));
 h.request.emit('login',{isProxy:true},(...args)=>calls.push(args));
 assert.deepEqual(calls,[['user','secret'],[]]);
 const rejected=assert.rejects(h.check.result);h.check.cancel();await rejected;
});
