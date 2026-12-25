import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {nameScript} from '../src/name-change.mjs';

function screen(html,path='/profiles/'){
 const {document,window}=parseHTML('<html><body><main>'+html+'</main></body></html>');
 const clicks=[];
 for(const el of document.querySelectorAll('*')){
  el.getClientRects=()=>el.hasAttribute('hidden')?[]:[1];
  el.getBoundingClientRect=()=>({top:Number(el.getAttribute('data-top')||0),left:0});
  el.addEventListener('click',()=>{if(el.id)clicks.push(el.id);if(el.getAttribute('role')==='radio')el.setAttribute('aria-checked','true');});
 }
 const context={document,location:{protocol:'https:',hostname:'accountscenter.facebook.com',pathname:path},getComputedStyle:()=>({visibility:'visible'}),HTMLInputElement:window.HTMLInputElement,Event:window.Event};
 return {clicks,document,run:job=>vm.runInNewContext(nameScript(job),context)};
}
const row=(id,platform='Facebook',top=100)=>`<a id="${id}" data-top="${top}" href="/profiles/${top}/"><span>${id}</span><span><span>${platform}</span></span></a>`;
test('Profiles: chooses top Facebook personal profile, skips Pages and Instagram, clicks once while loading',()=>{
 const s=screen('<h2>Profiles</h2>'+row('instagram','Instagram',90)+row('first','Facebook',100)+row('second','Facebook',150)+'<h2>Pages you manage</h2>'+row('page','Facebook Page',200));
 const job={phase:'open'};Object.assign(job,s.run(job));assert.deepEqual(s.clicks,['first']);assert.equal(job.phase,'selecting');
 s.run(job);assert.deepEqual(s.clicks,['first']);
});
test('Pages are never chosen even when they have an exact Facebook sublabel or no personal profile exists',()=>{
 for(const heading of ['Pages you manage','Pages','Страницы']){
  const s=screen('<h2>Profiles</h2><button>Add accounts</button><h2>'+heading+'</h2>'+row('page','Facebook',200));
  s.run({phase:'open'});assert.deepEqual(s.clicks,[]);
 }
 const s=screen('<h2>Pages you manage</h2>'+row('page','Facebook',100));s.run({phase:'open'});assert.deepEqual(s.clicks,[]);
});
test('Russian Profiles and nested labels choose first personal profile',()=>{
 const s=screen('<h2><span>Профили</span></h2>'+row('first','Facebook',100)+row('second','Facebook',150)+'<h2>Страницы</h2>'+row('page','Facebook Page',200));
 s.run({phase:'open'});assert.deepEqual(s.clicks,['first']);
});
test('Preview: selects first-last by row text, then presses Done; never chooses reversed name',()=>{
 const s=screen(`<div role="dialog"><h2>Preview your new name</h2><div><span>Example Person</span><div id="correct" role="radio" aria-checked="false"></div></div><div><span>Person Example</span><div id="reversed" role="radio" aria-checked="true"></div></div><button id="done">Done</button></div>`,'/profiles/123/name/');
 const job={phase:'review',target:'123',full:'Example Person'};
 assert.equal(s.run(job).stop,undefined);assert.deepEqual(s.clicks,['correct']);
 assert.equal(s.run(job).stop,true);assert.deepEqual(s.clicks,['correct','done']);
});
test('Preview: labelled and already selected radio proceeds directly to Russian Done',()=>{
 const s=screen('<div role="dialog"><span id="fullname">Example Person</span><div role="radio" aria-labelledby="fullname" aria-checked="true"></div><button id="done">Готово</button></div>','/profiles/123/name/');
 assert.equal(s.run({phase:'review',target:'123',full:'Example Person'}).stop,true);assert.deepEqual(s.clicks,['done']);
});
test('Unexpected preview name does not press Done',()=>{
 const s=screen('<div role="dialog"><div role="radio" aria-label="Someone Else" aria-checked="true"></div><button id="done">Done</button></div>','/profiles/123/name/');
 assert.equal(s.run({phase:'review',target:'123',full:'Example Person'}).stop,true);assert.deepEqual(s.clicks,[]);
});
