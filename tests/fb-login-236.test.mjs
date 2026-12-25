import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {
 facebookLoginAppSelectedScript,facebookLoginAppRowPointScript,
 facebookLoginContinuePointScript,facebookLoginAppDiagnosticScript,facebookLoginModalContinueClickScript
} from '../src/facebook-login-flow.mjs';

function mockPicker({selected=false}={}) {
 const box=(left,top,right,bottom)=>({left,top,right,bottom,width:right-left,height:bottom-top});
 const el=(text,b)=>({innerText:text,textContent:text,disabled:false,parentElement:null,
  getClientRects(){return [1]},getBoundingClientRect(){return b},getAttribute(){return null},
  contains(c){return c===this || (this.children||[]).includes(c)}, querySelectorAll(){return []}});
 const heading=el('Choose a way to confirm that it’s you',box(220,230,920,295));
 const notification=el('Notification on another device Approve the login from another device.',box(220,354,1052,445));
 const appRow=el('Authentication app Get a code from your authentication app.',box(220,445,1052,535));
 const continueBtn=el('Continue',box(220,816,1052,880));
 const circle=el('',box(1000,472,1032,504));
 appRow.children=[circle];
 appRow.click=()=>{selected=true;};
 continueBtn.click=()=>{continueBtn.clicked=(continueBtn.clicked||0)+1;};
 const modal={...el('',box(190,130,1082,912)),children:[heading,notification,appRow,continueBtn],querySelectorAll(sel){
  if(sel==='input[type="radio"],[role="radio"]')return [];
  if(sel.includes('button'))return [continueBtn];
  if(sel.includes('label')||sel.includes('div')||sel.includes('[role="option"]'))return [notification,appRow];
  return [];
 }};
 const doc={body:{innerText:'Choose a way to confirm that it’s you Authentication app Continue'},
  querySelectorAll(sel){
   if(sel==='[role="dialog"],[aria-modal="true"]')return [modal];
   if(sel==='h1,h2,h3,[role="heading"],div,span')return [heading];
   return [];
  },
  elementFromPoint(x,y){return y>800?continueBtn:y>445&&y<535?appRow:notification;},
  elementsFromPoint(x,y){return x>980&&y>445&&y<535?[circle,appRow,modal]:[appRow,modal];}
 };
 const ctx={document:doc,innerWidth:1400,innerHeight:1040,
  getComputedStyle(e){return {backgroundColor:e===circle&&selected?'rgb(24, 119, 242)':'rgb(240, 242, 245)',borderColor:'rgb(120,120,120)',color:'rgb(0,0,0)',fill:'none'}}};
 return {ctx,appRow,continueBtn,select(){selected=true}};
}

test('Visually selected blue Authentication app is recognized even without an input[type=radio]',()=>{
 const p=mockPicker({selected:true});
 assert.equal(runInNewContext(facebookLoginAppSelectedScript,p.ctx),true);
 const diagnostic=runInNewContext(facebookLoginAppDiagnosticScript,p.ctx);
 assert.equal(diagnostic.nativeChecked,false);
 assert.equal(diagnostic.visualChecked,true);
 assert.equal(diagnostic.radioCandidates,0);
 assert.equal(diagnostic.optionFound,true);
 assert.equal(diagnostic.continueFound,true);
 const next=runInNewContext(facebookLoginContinuePointScript,p.ctx);
 assert.ok(next?.x>600&&next?.y>800);
 assert.equal(runInNewContext(facebookLoginModalContinueClickScript,p.ctx),true);
 assert.equal(p.continueBtn.clicked,1);
});

test('Do not press Continue while Notification method could still be selected',()=>{
 const p=mockPicker();
 assert.equal(runInNewContext(facebookLoginAppSelectedScript,p.ctx),false);
 assert.equal(runInNewContext(facebookLoginContinuePointScript,p.ctx),null);
 assert.equal(runInNewContext(facebookLoginModalContinueClickScript,p.ctx),false);
 assert.equal(p.continueBtn.clicked,undefined);
 const target=runInNewContext(facebookLoginAppRowPointScript,p.ctx);
 assert.ok(target&&target.y>445&&target.y<535);
 p.select();
 assert.equal(runInNewContext(facebookLoginAppSelectedScript,p.ctx),true);
 assert.ok(runInNewContext(facebookLoginContinuePointScript,p.ctx));
});
