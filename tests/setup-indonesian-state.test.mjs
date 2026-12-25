import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {setupScript} from '../src/setup-dom.mjs';

function el(label,{tag='button',role=null,inTablist=false}={}) {
 const element={
  innerText:label,textContent:label,
  getAttribute:key=>key==='aria-label'?label:key==='role'?role:null,
  getBoundingClientRect:()=>({x:100,y:130,width:100,height:32}),
  matches:selector=>selector.split(',').some(s=>{
   s=s.trim();return s==='button'&&tag==='button'||s==='a'&&tag==='a'||s==='[role="button"]'&&role==='button'||s==='[role="tab"]'&&role==='tab';
  }),
  closest:selector=>{
   if (selector.includes('[hidden]')) return null;
   if (inTablist && (selector.includes('tablist')||selector.includes('navigation')||selector.includes('nav')))return element;
   return element.matches(selector)?element:null;
  },scrollIntoView(){},setAttribute(){}
 };return element;
}
function run(elements){return vm.runInNewContext(setupScript('send'),{document:{querySelectorAll:()=>elements}});}

test('Indonesian: Teman tab must not indicate already friends',()=>{
 const result=run([el('Teman',{tag:'a',role:'tab',inTablist:true})]);
 assert.equal(result.done,undefined);
 assert.equal(result.wait,true);
});
test('Indonesian: Tambahkan teman should override Friends navigation tab',()=>{
 const result=run([el('Teman',{tag:'a',role:'tab',inTablist:true}),el('Tambahkan teman')]);
 assert.ok(result.pointer);
 assert.equal(result.done,undefined);
});
test('English: Add friend overrides Friends navigation',()=>{
 const result=run([el('Friends',{tag:'a',role:'tab',inTablist:true}),el('Add friend')]);
 assert.ok(result.pointer);
});
test('Portuguese: Adicionar aos amigos overrides Amigos navigation',()=>{
 const result=run([el('Amigos',{tag:'a',role:'tab',inTablist:true}),el('Adicionar aos amigos')]);
 assert.ok(result.pointer);
});
test('Uncorroborated Friends button never counts as already friends',()=>{
 const result=run([el('Friends',{tag:'button'})]);
 assert.equal(result.wait,true);
});
test('Friendship action next to Message counts as already friends',()=>{
 const result=run([el('Message'),el('Friends')]);
 assert.equal(result.done,'already');
});
test('Portuguese Amigos navigation is not friendship; Adicionar aos amigos is actionable',()=>{
 const result=run([el('Mensagem'),el('Amigos',{tag:'a',role:'tab',inTablist:true}),el('Adicionar aos amigos')]);
 assert.ok(result.pointer);
});
test('Spanish Amigos navigation does not imply friendship',()=>{
 const result=run([el('Mensaje'),el('Amigos',{tag:'a',role:'tab',inTablist:true})]);
 assert.equal(result.wait,true);
});
test('Status Cancelar pedido near message is a sent request',()=>{
 const result=run([el('Mensagem'),el('Cancelar pedido')]);
 assert.equal(result.done,'sent');
});
test('Button Add friend takes priority over a spurious Friends button',()=>{
 const result=run([el('Message'),el('Friends'),el('Add friend')]);
 assert.ok(result.pointer);
});
