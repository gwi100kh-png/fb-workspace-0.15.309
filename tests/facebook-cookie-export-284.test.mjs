import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {facebookCookieExport} from '../src/facebook-cookie-export.mjs';
test('export selects exact Facebook domain and subdomains, retains HttpOnly/value metadata',()=>{
 const domains=['.facebook.com','facebook.com','www.facebook.com','.m.facebook.com','outlook.live.com','.adnxs.com','notfacebook.com','facebook.com.evil.test',''];
 const cookies=domains.map((domain,i)=>({name:'cookie'+i,value:'literal\\value\u0002',domain,path:'/',secure:true,httpOnly:true,expirationDate:2000000000,sameSite:'no_restriction'}));
 const before=JSON.stringify(cookies),out=facebookCookieExport(cookies);assert.deepEqual(out,cookies.slice(0,4));assert.equal(JSON.stringify(cookies),before);assert.deepEqual(JSON.parse(JSON.stringify(out)),out);
});
test('all three requested exports filter, direct full JSON export remains intact',()=>{
 const s=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
 for(const action of ['extract-fbtool','extract-inote','extract-rentry']){
  const start=s.indexOf(" if(action==='"+action+"'){");const body=s.slice(start,s.indexOf(" if(action===",start+1));assert.match(body,/const clean=facebookCookieExport\(cookies\)/);
 }
 const start=s.indexOf(" if(action==='extract-cookies-json'){");assert.match(s.slice(start,s.indexOf(" if(action===",start+1)),/const clean=cookies\.map/);
});
