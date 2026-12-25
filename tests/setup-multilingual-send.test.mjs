import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {setupScript} from '../src/setup-dom.mjs';
function run(action, label){
 const el={innerText:label, getAttribute:k=>k==='aria-label'?label:null,
  getBoundingClientRect:()=>({x:5,y:20,width:80,height:30}),
  closest:s=>s==='[role="navigation"]'||s.includes('[hidden]')?null:el,
  matches:s=>s.includes('button'),scrollIntoView:()=>{},setAttribute:()=>{}};
 const document={querySelectorAll:()=>[el]};
 return vm.runInNewContext(setupScript(action),{document});
}
for(const label of ['Add friend','Добавить в друзья','Agregar a amigos','Añadir amigo','Ajouter','Freund hinzufügen','Aggiungi agli amici','Dodaj do znajomych','Arkadaş ekle','Adicionar amigo','添加好友','친구 추가','友達を追加']){
 // French Facebook uses "Ajouter" standalone in some layouts; without context it should be safely rejected.
 test('secondary send: '+label,()=>{const r=run('send',label);assert.equal(!!r.pointer,label!=='Ajouter')});
}
test('Uncorroborated sent text is not enough to declare success',()=>assert.equal(run('send','Solicitud enviada').wait,true));
test('primary accept branch not modified for Spanish',()=>assert.equal(run('accept-or-reverse','Agregar a amigos').wait,true));

test('Uncorroborated Portuguese Cancelar pedido is reported as unknown',()=>assert.equal(run('send','Cancelar pedido').wait,true));
test('Uncorroborated Spanish Cancelar solicitud is reported as unknown',()=>assert.equal(run('send','Cancelar solicitud').wait,true));
