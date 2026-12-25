import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFacebookCookies,mergeCookiesInSession} from '../src/cookie-import.mjs';
function fixture(){
 const key=c=>(c.domain||new URL(c.url).hostname).replace(/^\./,'')+'|'+c.path+'|'+c.name;
 const initial=[{name:'xs',value:'old',domain:'.facebook.com',path:'/',secure:true,httpOnly:true,hostOnly:false,sameSite:'lax'}, {name:'keep',value:'untouched',domain:'.facebook.com',path:'/',secure:true}, {name:'xs',value:'other-path',domain:'.facebook.com',path:'/other',secure:true}, {name:'other',value:'other-site',domain:'.example.com',path:'/',secure:true}];
 const store=new Map(initial.map(c=>[key(c),c]));let failure='';let flushFailure=false;
 const ses={cookies:{get:async()=>[...store.values()],set:async c=>{if(c.name===failure){failure='';throw Error('SECRET');}if(store.get(key(c))?.httpOnly&&!c.httpOnly)throw Error('Failed to set cookie - overwriting HttpOnly cookie');if(c.expirationDate!==undefined&&c.expirationDate<Date.now()/1000)store.delete(key(c));else store.set(key(c),c);},remove:async(url,name)=>{store.delete(new URL(url).hostname+'|'+new URL(url).pathname+'|'+name);},flushStore:async()=>{if(flushFailure){flushFailure=false;throw Error('SECRET');}}}};
 return {ses,store,initial,fail:name=>failure=name,failFlush:()=>flushFailure=true};
}
test('merge replaces matching scope and preserves other names, paths and domains',async()=>{
 const f=fixture();await mergeCookiesInSession(f.ses,parseFacebookCookies('xs=new; fresh=added'));
 assert.equal(f.store.size,5);assert.equal(f.store.get('facebook.com|/|xs').value,'new');
 for(const c of f.initial.slice(1))assert.ok([...f.store.values()].includes(c));
 assert.equal(f.store.get('facebook.com|/|fresh').value,'added');
});
test('failed append restores overwritten cookies and removes only new cookies',async()=>{
 const f=fixture();f.fail('last');
 await assert.rejects(mergeCookiesInSession(f.ses,parseFacebookCookies('xs=new; fresh=added; last=value')),/Прежние cookies восстановлены/);
 assert.equal(f.store.size,4);assert.equal(f.store.get('facebook.com|/|xs').value,'old');
 assert.equal(f.store.get('facebook.com|/|xs').httpOnly,true);
 for(const c of f.initial.slice(1))assert.ok([...f.store.values()].includes(c));
});
test('flush failure also restores original cookies',async()=>{
 const f=fixture();f.failFlush();await assert.rejects(mergeCookiesInSession(f.ses,parseFacebookCookies('xs=new; fresh=added')),/восстановлены/);
 assert.equal(f.store.size,4);assert.equal(f.store.get('facebook.com|/|xs').value,'old');
});
test('invalid batch is rejected before any session writes',()=>{
 assert.throws(()=>parseFacebookCookies('[{"name":"ok","value":"v"},{"name":"bad name","value":"v"}]'));
});

test('header with c_user, xs, fr and datr updates existing HttpOnly cookies',async()=>{
 const f=fixture();
 for(const name of ['c_user','fr','datr'])f.store.set('facebook.com|/|'+name,{name,value:'old',domain:'.facebook.com',path:'/',secure:true,httpOnly:true,hostOnly:false,sameSite:'no_restriction'});
 const batch=parseFacebookCookies('c_user=123456789;xs=44:TEST:2:1774492435:-1:-1;fr=TEST.with.dots;datr=TEST_value;');
 assert.equal(batch[0].httpOnly,false,'raw header has no HttpOnly attribute');
 await mergeCookiesInSession(f.ses,batch);
 for(const c of batch){
  const saved=f.store.get('facebook.com|/|'+c.name);
  assert.equal(saved.value,c.value);assert.equal(saved.httpOnly,true);
 }
 assert.equal(f.store.get('facebook.com|/|keep').value,'untouched');
});
test('rollback restores non-HttpOnly flag after an import upgraded it',async()=>{
 const f=fixture();f.fail('last');
 const batch=parseFacebookCookies(JSON.stringify([{name:'keep',value:'new',domain:'.facebook.com',httpOnly:true},{name:'last',value:'test',domain:'.facebook.com'}]));
 await assert.rejects(mergeCookiesInSession(f.ses,batch),/Прежние cookies восстановлены/);
 assert.equal(f.store.get('facebook.com|/|keep').value,'untouched');
 assert.ok(!f.store.get('facebook.com|/|keep').httpOnly);
});
test('rollback of new cookie preserves another cookie with same name on parent scope',async()=>{
 const f=fixture();f.fail('last');
 const batch=parseFacebookCookies(JSON.stringify([{name:'keep',value:'child',domain:'.www.facebook.com',path:'/child'},{name:'last',value:'test'}]));
 await assert.rejects(mergeCookiesInSession(f.ses,batch),/Прежние cookies восстановлены/);
 assert.equal(f.store.get('facebook.com|/|keep').value,'untouched');assert.equal(f.store.size,4);
});
