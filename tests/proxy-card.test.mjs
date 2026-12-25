import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {parseHTML} from 'linkedom';
const require=createRequire(import.meta.url);
const source=readFileSync(new URL('../src/ProxyLibrary.tsx',import.meta.url),'utf8');
const js=transformSync(source,{loader:'tsx',format:'cjs',jsx:'automatic'}).code;
const mod={exports:{}};new Function('module','exports','require',js)(mod,mod.exports,require);
test('proxy card shows full details, linked names and compact labelled trash action',()=>{
 const state={savedProxies:[{id:'p1',name:'Test proxy',server:'http://host:8080',details:'http://host:8080:user:secret@Test proxy'}],profiles:[{name:'FB1',proxy:{},proxyPresetId:'p1'},{name:'FB2',proxy:{},proxyPresetId:'p1'},{name:'Other',proxy:{},proxyPresetId:'p2'}]};
 const html=renderToStaticMarkup(React.createElement(mod.exports.ProxyLibrary,{state,run:async()=>true}));
 const {document}=parseHTML(html);const card=document.querySelector('article');
 const choices=document.querySelectorAll('.proxy-protocol input');assert.equal(choices.length,2);assert.equal(choices[0].value,'http');assert(choices[0].hasAttribute('checked'));assert.equal(choices[1].value,'socks5');assert(!choices[1].hasAttribute('checked'));assert.equal(choices[0].name,choices[1].name);
 assert.equal(card.querySelector('.proxy-full-details').textContent,state.savedProxies[0].details);
 assert.equal(card.querySelector('.proxy-account-count').textContent,'2');
 assert.equal(card.querySelector('.proxy-account-count').title,'FB1\nFB2');
 assert(card.querySelector('.proxy-remove-icon svg'));assert.equal(card.querySelector('.proxy-remove-icon').getAttribute('aria-label'),'Удалить прокси Test proxy');
});
test('stored proxy display decrypts password without changing stored credentials',()=>{
 const main=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
 const body=main.slice(main.indexOf('function proxyDisplayDetails'),main.indexOf('function state():State'));
 const display=new Function('safeStorage','Buffer',transformSync(body,{loader:'ts'}).code+';return proxyDisplayDetails;')({decryptString:()=> 'password'},Buffer);
 const item={name:'Test',proxy:{server:'socks5://host:1080',username:'user',passwordEncrypted:'cipher'}};
 assert.equal(display(item),'socks5://host:1080:user:password@Test');assert.equal(item.proxy.passwordEncrypted,'cipher');
});
test('refresh controls expose individual outcomes and disable duplicate checks',()=>{
 const state={savedProxies:[{id:'ok',name:'Good',server:'http://host:80',check:{status:'ok',ip:'203.0.113.7',country:'US',checkedAt:1234567890}},{id:'bad',name:'Bad',server:'http://host:81',check:{status:'error',message:'Нет соединения'}},{id:'busy',name:'Busy',server:'socks5://host:1080',check:{status:'checking',message:'В очереди на проверку'}}],profiles:[]};
 const {document}=parseHTML(renderToStaticMarkup(React.createElement(mod.exports.ProxyLibrary,{state,run:async()=>true})));
 assert.equal(document.querySelectorAll('.proxy-refresh').length,4);
 assert(document.querySelector('[aria-label="Проверить все прокси"]').hasAttribute('disabled'));
 assert.match(document.querySelector('.proxy-refresh-ok').title,/203.0.113.7 · US/);
 assert.match(document.querySelector('.proxy-refresh-error').title,/Нет соединения/);
 assert(document.querySelector('.proxy-refresh-checking').hasAttribute('disabled'));
 assert(!document.querySelector('.proxy-refresh-error').hasAttribute('disabled'));
});
