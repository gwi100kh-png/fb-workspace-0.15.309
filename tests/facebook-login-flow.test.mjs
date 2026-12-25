import test from 'node:test';
import assert from 'node:assert/strict';
import {facebookLoginProbeScript,facebookLoginClickScript,facebookLoginCodeScript,facebookLoginChooseAppScript,facebookLoginAppPointScript,facebookLoginContinuePointScript} from '../src/facebook-login-flow.mjs';
import {parseFacebookData} from '../src/facebook-data.mjs';
test('Account row extracts base32 key without displaying or changing login/password',()=>{
 const key='JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
 const row=`61574848828712|password-with-symbols|${key}|backup@example.com|email-password`;
 const result=parseFacebookData(row,{allowInvalidCookies:true});
 assert.equal(result.login,'61574848828712');
 assert.equal(result.password,'password-with-symbols');
 assert.equal(result.secret,key);
});
test('Generated DOM scripts are syntactically valid',()=>{
 for(const script of [facebookLoginProbeScript,facebookLoginClickScript('login'),facebookLoginClickScript('other'),facebookLoginClickScript('trust'),facebookLoginClickScript('continue'),facebookLoginChooseAppScript,facebookLoginCodeScript('123456')])assert.doesNotThrow(()=>new Function(`return ${script}`));
});
test('Only six-digit codes may be injected into the page',()=>{
 assert.throws(()=>facebookLoginCodeScript('12345'));
 assert.throws(()=>facebookLoginCodeScript('1234567'));
 assert.throws(()=>facebookLoginCodeScript('1\";alert(1)'));
});

// Regression: the Facebook authenticator screen in November 2026 shows a
// floating "Code" label, but the underlying input may have no useful attrs.
import {runInNewContext} from 'node:vm';
function fakeFacebookTwoFaPage({pathname='/two_step_verification/two_factor/',text='Go to your authentication app. Enter the 6-digit code for this account.',codeName='',withExtra=false}={}){
 class Input{
  constructor(name){this.tagName='INPUT';this._value='';this.name=name;this.disabled=false;this.readOnly=false;this.parentElement={innerText: '',textContent:''};this.labels=[];this.previousElementSibling=null;this.events=[];}
  get value(){return this._value;}
  set value(v){this._value=v;}
  getClientRects(){return [1];}
  getAttribute(n){return n==='name'?this.name||null:n==='type'?'text':null;}
  dispatchEvent(e){this.events.push(e.type);return true;}
 }
 const field=new Input(codeName);
 const extra=withExtra?new Input('somethingElse'):null;
 const btn={innerText:'Continue',disabled:false,getClientRects(){return [1];},getAttribute(){return null;},click(){this.clicked=(this.clicked||0)+1;}};
 const inputs=extra?[field,extra]:[field];
 const doc={
  body:{innerText:text},
  querySelector(s){return null;},
  querySelectorAll(s){
   if(s==='input,textarea')return inputs;
   if(s==='input[type="password"]')return [];
   if(s==='button,[role="button"],input[type="submit"]')return [btn];
   return [];
  }
 };
 const ctx={document:doc,location:{pathname,hostname:'www.facebook.com'},HTMLInputElement:Input,HTMLTextAreaElement:class{},Event:class{constructor(type){this.type=type;}}};
 return {field,btn,ctx};
}
test('Unlabelled Code input is detected and filled on Facebook authenticator screen',()=>{
 const {field,btn,ctx}=fakeFacebookTwoFaPage();
 assert.equal(runInNewContext(facebookLoginProbeScript,ctx).kind,'code');
 assert.equal(runInNewContext(facebookLoginCodeScript('483921'),ctx),true);
 assert.equal(field.value,'483921');
 assert.deepEqual(field.events,['input','change']);
 assert.equal(runInNewContext(facebookLoginClickScript('continue'),ctx),true);
 assert.equal(btn.clicked,1);
});
test('Code resolver avoids arbitrary checkpoint inputs and ambiguous fields',()=>{
 const unrelated=fakeFacebookTwoFaPage({pathname:'/checkpoint/',text:'Check your notifications'});
 assert.notEqual(runInNewContext(facebookLoginProbeScript,unrelated.ctx).kind,'code');
 assert.equal(runInNewContext(facebookLoginCodeScript('123456'),unrelated.ctx),false);
 const ambiguous=fakeFacebookTwoFaPage({withExtra:true});
 assert.notEqual(runInNewContext(facebookLoginProbeScript,ambiguous.ctx).kind,'code');
 assert.equal(runInNewContext(facebookLoginCodeScript('123456'),ambiguous.ctx),false);
});
test('Labeled input is chosen when multiple fields exist on authenticator screen',()=>{
 const obj=fakeFacebookTwoFaPage({codeName:'login_code',withExtra:true});
 assert.equal(runInNewContext(facebookLoginProbeScript,obj.ctx).kind,'code');
 assert.equal(runInNewContext(facebookLoginCodeScript('123456'),obj.ctx),true);
});
test('2FA screen does not fail immediately while Code field is still rendering',()=>{
 const obj=fakeFacebookTwoFaPage();
 const original=obj.ctx.document.querySelectorAll;
 obj.ctx.document.querySelectorAll=s=>s==='input,textarea'?[]:original(s);
 const state=runInNewContext(facebookLoginProbeScript,obj.ctx);
 assert.equal(state.kind,'waiting');
 assert.equal(state.reason,'2fa-input-loading');
});

// Regression 0.15.232: Facebook method picker renders radio inputs at the far
// right of option rows, outside their visible text label. A click on a span
// containing 'Authentication app' does not necessarily check the radio.
import {facebookLoginAppSelectedScript} from '../src/facebook-login-flow.mjs';
function fakeFacebookMethodPicker(){
 const option=(text)=>{
  const wrapper={innerText:'',textContent:'',parentElement:null};
  const row={innerText:text,textContent:text,parentElement:null};
  wrapper.parentElement=row;
  const radio={checked:false,disabled:false,parentElement:wrapper,clicked:0,
   getClientRects(){return [1];},
   getBoundingClientRect(){return {left:940,right:960,top:text.startsWith('Authentication')?705:645,bottom:text.startsWith('Authentication')?725:665,width:20,height:20};},
   contains(el){return el===this;},
   getAttribute(name){return name==='aria-disabled'?null:null;},
   click(){this.clicked++;this.checked=true;}
  };
  return {row,radio};
 };
 const notification=option('Notification on another device Approve the login from another device.');
 const authenticator=option('Authentication app Get a code from your authentication app.');
 const options=[notification.radio,authenticator.radio];
 const continueButton={innerText:'Continue',disabled:false,clicked:0,getClientRects(){return [1];},getBoundingClientRect(){return {left:450,right:980,top:930,bottom:975,width:530,height:45};},contains(el){return el===this;},getAttribute(){return null;},click(){this.clicked++;}};
 const modal={getClientRects(){return [1];},querySelectorAll(sel){
  if(sel==='input[type="radio"],[role="radio"]')return options;
  if(sel==='label'||sel==='label,span,div,[role="option"]')return [];
  if(sel==='button,[role="button"],input[type="submit"]')return [continueButton];
  return [];
 }};
 const doc={body:{innerText:"Choose a way to confirm that it’s you Authentication app Notification on another device Continue"},
  querySelector(){return null;},
  elementFromPoint(x,y){return y<690?notification.radio:y<760?authenticator.radio:continueButton;},
  querySelectorAll(sel){
   if(sel==='[role="dialog"],[aria-modal="true"]')return [modal];
   if(sel==='button,[role="button"],input[type="submit"]')return [continueButton];
   if(sel==='input,textarea'||sel==='input[type="password"]')return [];
   return [];
  }};
 const ctx={document:doc,location:{pathname:'/two_step_verification/two_factor/',hostname:'www.facebook.com'},innerWidth:1500,innerHeight:1050};
 return {notification,authenticator,continueButton,ctx};
}
test('Method picker uses the actual Authentication app radio, not its text or the notification radio',()=>{
 const obj=fakeFacebookMethodPicker();
 assert.equal(runInNewContext(facebookLoginProbeScript,obj.ctx).kind,'choose-app');
 assert.equal(runInNewContext(facebookLoginAppSelectedScript,obj.ctx),false);
 assert.equal(runInNewContext(facebookLoginChooseAppScript,obj.ctx),true);
 assert.equal(obj.notification.radio.clicked,0);
 assert.equal(obj.authenticator.radio.clicked,1);
 assert.equal(runInNewContext(facebookLoginAppSelectedScript,obj.ctx),true);
 assert.equal(runInNewContext(facebookLoginClickScript('continue'),obj.ctx),true);
 assert.equal(obj.continueButton.clicked,1);
});
test('Manual radio selection is detected without another click and can be followed by Continue',()=>{
 const obj=fakeFacebookMethodPicker();
 obj.authenticator.radio.checked=true;
 assert.equal(runInNewContext(facebookLoginAppSelectedScript,obj.ctx),true);
 assert.equal(runInNewContext(facebookLoginChooseAppScript,obj.ctx),true);
 assert.equal(obj.authenticator.radio.clicked,0);
 assert.equal(runInNewContext(facebookLoginClickScript('continue'),obj.ctx),true);
});
test('Unassociated options never click a random radio',()=>{
 const obj=fakeFacebookMethodPicker();
 obj.authenticator.row.innerText='Other authentication method';
 obj.authenticator.row.textContent='Other authentication method';
 assert.equal(runInNewContext(facebookLoginChooseAppScript,obj.ctx),false);
 assert.equal(obj.authenticator.radio.clicked,0);
 assert.equal(obj.notification.radio.clicked,0);
});
test('Assisted-login mode stays alive for manual method selection',async()=>{
 const {readFileSync}=await import('node:fs');
 const ts=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
 assert.match(ts,/if\(kind==='manual'\)\{fbLoginSet\(job,'assist'/);
 assert.match(ts,/kind!=='choose-app'/);
 assert.match(ts,/appContinueAttempts<3/);
 assert.match(ts,/fbLoginPointerClick\(wc,point\)/);
 assert.match(ts,/advanced=\['code','trust','done'\]/);
 assert.doesNotMatch(ts,/if\(kind!=='waiting'&&!ok\)break;/);
});

test('Real-pointer target for Authentication app is the second radio; Continue is in the same modal',()=>{
 const obj=fakeFacebookMethodPicker();
 const first=runInNewContext(facebookLoginAppPointScript,obj.ctx);
 assert.equal(first.x,950);
 assert.equal(first.y,715);
 assert.equal(runInNewContext(facebookLoginContinuePointScript,obj.ctx),null);
 obj.authenticator.radio.checked=true;
 assert.equal(runInNewContext(facebookLoginContinuePointScript,obj.ctx).y,952.5);
 obj.authenticator.radio.checked=true;
 assert.equal(runInNewContext(facebookLoginAppPointScript,obj.ctx).selected,true);
});
test('Open method modal outranks a Code input rendered behind it',()=>{
 const obj=fakeFacebookMethodPicker();
 const input={tagName:'INPUT',disabled:false,readOnly:false,getClientRects(){return [1];},getAttribute(n){return n==='type'?'text':null;},parentElement:{innerText:''},labels:[]};
 const original=obj.ctx.document.querySelectorAll;
 obj.ctx.document.querySelectorAll=sel=>sel==='input,textarea'?[input]:original(sel);
 assert.equal(runInNewContext(facebookLoginProbeScript,obj.ctx).kind,'choose-app');
});

test('When Facebook puts the radio outside the text subtree, same-row geometry identifies app choice',()=>{
 const obj=fakeFacebookMethodPicker();
 // No matching ancestor text: both radio elements are in a shared portal.
 for(const option of [obj.notification,obj.authenticator]){
  option.row.innerText='';option.row.textContent='';
 }
 const label={innerText:'Authentication app',textContent:'Authentication app',getBoundingClientRect(){return {top:700,bottom:730,height:30};}};
 const original=obj.ctx.document.querySelectorAll;
 obj.ctx.document.querySelectorAll=selector=>selector==='label,span,div,[role="option"]'?[label]:original(selector);
 // Our test dialog needs the same label query as the real root.
 const originalModal=obj.ctx.document.querySelectorAll('[role="dialog"],[aria-modal="true"]')[0].querySelectorAll;
 obj.ctx.document.querySelectorAll('[role="dialog"],[aria-modal="true"]')[0].querySelectorAll=function(selector){
  if(selector==='label,span,div,[role="option"]')return [label];
  return originalModal(selector);
 };
 assert.equal(runInNewContext(facebookLoginAppPointScript,obj.ctx).y,715);
});
