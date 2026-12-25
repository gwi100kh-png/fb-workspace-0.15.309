import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addressURL,webURL,validConfig,profileFields,filterProfiles,fitZoom} from '../src/policy.mjs';
test('blocks privileged protocols and credential URLs',()=>{for(const url of ['file:///etc/passwd','javascript:alert(1)','data:text/html,a','https://user:password@example.com','fb://profile',null])assert.equal(webURL(url),null);assert.equal(webURL('https://www.facebook.com/'),'https://www.facebook.com/');});
test('rejects duplicate profile identities and dangling active selection',()=>{const p={id:'12345678-1234-1234-1234-123456789abc',name:'Test'};assert.ok(validConfig({version:1,profiles:[p],active:p.id}));assert.ok(!validConfig({version:1,profiles:[p,p],active:p.id}));assert.ok(!validConfig({version:1,profiles:[p],active:'missing'}));assert.ok(!validConfig({version:1,profiles:[{...p,id:'../escape'}],active:null}));});

test('geo normalisation, optional fields and combined filters',()=>{
 assert.equal(profileFields({name:'Test',geo:' au ',gender:'female',note:''}).geo,'AU');
 assert.equal(profileFields({name:'Test',geo:'',gender:'',note:''}).geo,'');
 for(const geo of ['A','AUS','12','АУ'])assert.throws(()=>profileFields({name:'Test',geo,gender:'female',note:''}));
 const profiles=[{name:'Work 1',geo:'AU',gender:'female'},{name:'Work 2',geo:'AU',gender:'male'},{name:'Home',geo:'GB',gender:'female'},{name:'Legacy'}];
 assert.equal(filterProfiles(profiles,'','AU','all').length,2);
 assert.equal(filterProfiles(profiles,'work','AU','female').length,1);
 assert.equal(filterProfiles(profiles,'home','AU','female').length,0);
 assert.equal(filterProfiles(profiles,'','','').length,1);
 assert.equal(filterProfiles(profiles,'','all','all').length,4);
});

test('desktop layout fits narrow and short windows without enlargement',()=>{
 for(const [width,height] of [[390,374],[650,494],[1070,754],[1440,900],[1800,1200]]) {
  const zoom=fitZoom(width,height);
  assert.ok(zoom>=0.25 && zoom<=1);
  assert.ok(width/zoom>=1440-0.001);
  assert.ok(height/zoom>=900-0.001);
 }
 assert.equal(fitZoom(1440,900),1);
 assert.ok(fitZoom(390,374)<fitZoom(1070,754));
});


test('bulk links preserve order and duplicates, skip blanks, validate every line',async()=>{
 const {parseLinkList}=await import('../src/policy.mjs');
 assert.deepEqual(parseLinkList(' \nhttps://example.org/a\r\nhttps://example.org/a\nhttp://example.org/b'),['https://example.org/a','https://example.org/a','http://example.org/b']);
 for(const text of ['', '   ', 'https://example.org/\njavascript:alert(1)', 'https://u:p@example.org/', 'facebook.com'])assert.throws(()=>parseLinkList(text));
});

test('address bar handles other sites, bare domains and search without privileged protocols',()=>{
 assert.equal(addressURL(' google.com '),'https://google.com/');
 assert.equal(addressURL('fviainboxes.com'),'https://fviainboxes.com/');
 assert.equal(addressURL('https://outlook.live.com/mail/'),'https://outlook.live.com/mail/');
 assert.equal(addressURL('weather in Warsaw'),'https://www.google.com/search?q=weather%20in%20Warsaw');
 for(const input of ['javascript:alert(1)','file:///etc/passwd','data:text/html,test','https://user:pass@example.org','',null])assert.equal(addressURL(input),null);
});
test('saved pinned mail tabs validate alongside older tabs',()=>{
 const id='12345678-1234-1234-1234-123456789abc';
 const p={id,name:'Test',tabs:[{id,url:'https://outlook.live.com/mail/',title:'Mail',pinned:'outlook'}],selectedTab:id};
 assert.equal(validConfig({version:1,profiles:[p],active:id}),true);
 p.tabs[0].pinned='unknown';assert.equal(validConfig({version:1,profiles:[p],active:id}),false);
});
test('rejects shared tab ids, unknown pins and a null profile',()=>{
 const a='12345678-1234-1234-1234-123456789abc',b='12345678-1234-1234-1234-123456789abd';
 const tab={id:a,url:'https://www.facebook.com/',title:'FB'};
 const one={id:a,name:'A',tabs:[tab],selectedTab:a};
 const two={id:b,name:'B',tabs:[{...tab}],selectedTab:a};
 assert.equal(validConfig({version:1,profiles:[one],active:a}),true);
 assert.equal(validConfig({version:1,profiles:[one,two],active:a}),false);
 assert.equal(validConfig({version:1,profiles:[null],active:null}),false);
 assert.equal(validConfig({version:1,profiles:[{id:a,name:'A',tabs:[{...tab,pinned:'unknown-mail'}],selectedTab:a}],active:a}),false);
 assert.equal(validConfig({version:1,profiles:[{id:a,name:'A',tabs:[{...tab,pinned:'backup'}],selectedTab:a}],active:a}),true);
});
