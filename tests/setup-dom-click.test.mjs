import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {setupScript} from '../src/setup-dom.mjs';
for(const label of ['Add friend','Adicionar aos amigos','Tambahkan teman']){
 test(`DOM click once in target webview: ${label}`,()=>{
  let clicked=0;
  const element={innerText:label,textContent:label,
   getAttribute:key=>key==='aria-label'?label:null,
   getBoundingClientRect:()=>({x:100,y:150,width:160,height:38}),
   matches:sel=>sel.includes('button'),closest:sel=>sel.includes('navigation')||sel.includes('hidden')?null:element,
   scrollIntoView(){},click(){clicked++}};
  const document={querySelectorAll:()=>[element]};
  const r=vm.runInNewContext(setupScript('send-click'),{document});
  assert.equal(r.clicked,true);assert.equal(clicked,1);
 });
}
