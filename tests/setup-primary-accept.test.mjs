import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {setupScript} from '../src/setup-dom.mjs';
import {SetupRunner} from '../src/setup-runner.mjs';

function fixture(){
 let step='pending';const clicks=[];
 const el=(text,x,y,{navigation=false,onClick}={})=>{
  const node={innerText:text,textContent:text,
   getAttribute:key=>key==='aria-label'?text:null,
   getBoundingClientRect:()=>({x,y,width:140,height:36}),
   matches:selector=>navigation?selector.includes('role="tab"'):selector.includes('button'),
   closest:selector=>{
    if(selector.includes('nav,')||selector.includes('tablist')||selector.includes('[role="menu"]')||selector.includes('aria-hidden')||selector.includes('[hidden]'))return navigation?node:null;
    return navigation?null:node;
   },
   scrollIntoView(){},click(){clicks.push(text);onClick?.();}
  };return node;
 };
 const message=el('Message',400,145);
 const navigation=el('Friends',140,515,{navigation:true});
 const respond=el('Respond',575,145,{onClick:()=>{step='menu';}});
 const confirm=el('Confirm',575,235,{onClick:()=>{step='accepted';}});
 const friends=el('Friends',575,145);
 const add=el('Add friend',575,145);
 const document={querySelectorAll:selector=>selector==='h1,[role="heading"]'?[]:
  step==='pending'?[message,navigation,respond]:
  step==='menu'?[message,navigation,respond,confirm]:
  step==='accepted'?[message,navigation,friends]:
  step==='no-request'?[message,navigation,add]:[navigation]};
 const run=action=>vm.runInNewContext(setupScript(action),{document});
 return {run,document,clicks,setStep:x=>step=x,get step(){return step;}};
}

test('navigation Friends cannot be mistaken for accepted, while Respond is actionable',()=>{
 const f=fixture();assert.equal(f.run('accept').kind,'respond');
 f.setStep('no-request');assert.equal(f.run('accept').done,'needs-send');
 f.setStep('empty');assert.equal(f.run('accept').wait,true);
});

test('primary confirms request in the specific webview and verifies Friends control',async()=>{
 const f=fixture();const scripts=[];
 const wc={executeJavaScript:async script=>{scripts.push(script);return vm.runInNewContext(script,{document:f.document});},
  sendInputEvent(){throw Error('background mouse event is not permitted');},
  debugger:{isAttached:()=>true,sendCommand:async()=>{throw Error('unexpected CDP click');}}};
 const r=new SetupRunner({contents:()=>wc,emit(){}});
 const result=await r.wait('tab','accept');
 assert.equal(result.code,'accepted');
 assert.deepEqual(f.clicks,['Respond','Confirm']);
 assert.equal(scripts.filter(s=>s.includes('accept-click-respond')).length,1);
 assert.equal(scripts.filter(s=>s.includes('accept-click-confirm')).length,1);
});

test('primary is foregrounded before processing requests; secondary sending is unchanged',async()=>{
 const focus=[];const opened=[];
 const r=new SetupRunner({open:(id)=>{opened.push(id);return 'tab-'+id;},contents:()=>({}),focus:(id,tab)=>focus.push([id,tab]),emit(){}});
 r.secondarySendIds=new Set(['secondary']);
 r.visit=async()=>({code:'accepted'});r.delay=async()=>{};
 const p={id:'primary',fbId:'p1',name:'SET 1'},s={id:'secondary',fbId:'s1',name:'avt 1'};
 const pairs=[{s,p,ok:false}];
 await r.run(p,[s],'accept-or-reverse',pairs,[]);
 assert.deepEqual(focus,[['primary','tab-primary']]);
 assert.equal(pairs[0].ok,true);
 await r.run(s,[p],'send',pairs);
 assert.equal(focus.length,1);
});

test('Confirm inside a Facebook menuitem remains actionable for the primary',()=>{
 const button=(text,x,y,{menu=false}={})=>{
  const e={innerText:text,textContent:text,getAttribute:k=>k==='aria-label'?text:null,
   getBoundingClientRect:()=>({x,y,width:150,height:35}),
   matches:selector=>selector.split(',').some(s=>s.trim()===(menu?'[role="menuitem"]':'button')),
   closest:selector=>{
    if(selector.includes('[role="menu"]')&&!selector.includes('navigation'))return menu?{role:'menu'}:null;
    if(selector.includes('navigation')||selector.includes('[hidden]'))return null;
    if(selector.includes(menu?'[role="menuitem"]':'button'))return e;
    return null;
   },scrollIntoView(){},click(){}};
  return e;
 };
 const document={querySelectorAll:selector=>selector==='h1,[role="heading"]'?[]:[button('Message',330,130),button('Confirm',540,210,{menu:true})]};
 assert.equal(vm.runInNewContext(setupScript('accept'),{document}).kind,'confirm');
});

test('plain Friends navigation with a Message button cannot report accepted',()=>{
 const f=fixture();f.setStep('empty');
 const result=f.run('accept');assert.equal(result.wait,true);assert.equal(result.done,undefined);
});
