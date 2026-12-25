import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseProxy,parseProxyLine,proxyOptions,proxyAuthMatches} from '../src/proxy.mjs';
test('proxy parsing, URL credentials, protocols, validation and no direct fallback',()=>{
 assert.equal(parseProxy({server:''}),undefined);
 assert.deepEqual(parseProxy({server:'host.example:8080'}),{server:'http://host.example:8080',username:'',password:''});
 assert.deepEqual(parseProxy({server:'https://u:p%40ss@host.example:443'}),{server:'https://host.example:443',username:'u',password:'p@ss'});
 assert.equal(parseProxy({server:'socks5://host.example:1080'}).server,'socks5://host.example:1080');
 for(const server of ['http://host;direct:8080','file:///tmp/x','http://x:99999','http://x/path','http://x/?q=a'])assert.throws(()=>parseProxy({server}));
 const proxy=parseProxy({server:'http://u:p@host.example:8080'});
 assert.ok(!proxyOptions(proxy).proxyRules.includes('DIRECT'));
 assert.ok(!proxyOptions(proxy).proxyRules.includes('u:p'));
 assert.equal(proxyOptions(undefined).mode,'direct');
 assert.equal(proxyAuthMatches(proxy,{isProxy:false,host:'host.example',port:8080}),false);
 assert.equal(proxyAuthMatches(proxy,{isProxy:true,host:'host.example',port:8080}),true);
});

test('vendor @ suffix is proxy name, never part of password',()=>{
 const expected={server:'http://203.0.113.7:6000',username:'test-user',password:'test-password',name:'proxy-us-13'};
 assert.deepEqual(parseProxyLine('203.0.113.7:6000:test-user:test-password@proxy-us-13'),expected);
 assert.deepEqual(parseProxyLine('http://203.0.113.7:6000:test-user:test-password@proxy-us-13'),expected);
 assert.equal(parseProxyLine('203.0.113.7:6000:test-user:test-password').password,'test-password');
 assert.equal(parseProxyLine('http://test-user:p%40ss@203.0.113.7:6000').password,'p@ss');
 assert.equal(parseProxyLine('test-user:pass@203.0.113.7:6000').password,'pass');
 assert.equal(parseProxyLine('203.0.113.7:6000').username,'');
 assert.equal(parseProxyLine('https://203.0.113.7:6000').server,'https://203.0.113.7:6000');
 assert.throws(()=>parseProxyLine('203.0.113.7:6000:user:pass@'));
 assert.throws(()=>parseProxyLine('one:80\ntwo:80'));
 assert.deepEqual(parseProxyLine('socks5://203.0.113.7:6000:user:pass@SOCKS'),{server:'socks5://203.0.113.7:6000',username:'user',password:'pass',name:'SOCKS'});
 assert.equal(parseProxyLine('socks5://u:p%40ss@host.test:1080').password,'p@ss');
 assert.throws(()=>parseProxyLine('socks5://host.test:1080:'+('u'.repeat(256))+':pass'));
});
