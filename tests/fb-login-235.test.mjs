import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {facebookLoginProbeScript,facebookLoginAppRowPointScript} from '../src/facebook-login-flow.mjs';

const main=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
test('mass FARM login does not reject empty webview URL while the next profile loads',()=>{
 assert.match(main,/let tabId=selectedTabs\.get\(profileId\)/);
 assert.match(main,/if\(!currentURL\|\|currentURL==='about:blank'\|\|wc\.isLoading\(\)\)/);
 assert.match(main,/await new Promise\(r=>setTimeout\(r,450\)\);continue/);
 assert.doesNotMatch(main,/const host=new URL\(view\.webContents\.getURL\(\)\)\.hostname/);
});
test('next profile with unrelated active tab receives its own Facebook tab without replacing the prior tab',()=>{
 assert.match(main,/if\(farmToken\)\{/);
 assert.match(main,/newTab\(profileId,HOME,true\)/);
 assert.match(main,/candidateHost!=='facebook.com'&&!?candidateHost\.endsWith\('\.facebook\.com'\)/);
});
test('login form is retried after readiness check, capped instead of permanently waiting after an early failed fill',()=>{
 assert.match(main,/loginAttempts>=3/);
 assert.match(main,/loginLastAttemptAt&&elapsed<10000/);
 assert.match(main,/if\(!wc\.isLoading\(\)\)ok=Boolean/);
 assert.match(main,/if\(kind!=='waiting'&&kind!=='choose-app'&&ok\)/);
});
test('probe waits for DOM construction instead of racing next profile login',()=>{
 const doc={readyState:'loading',body:null};
 const state=runInNewContext(facebookLoginProbeScript,{document:doc,location:{pathname:'/',hostname:'www.facebook.com'}});assert.equal(state.kind,'waiting');assert.equal(state.reason,'page-loading');
});
test('Authentication app row pointer is used when the visually styled radio is intercepted',()=>{
 const rect={left:420,right:980,top:680,bottom:742,width:560,height:62};
 const radio={checked:false,parentElement:null,disabled:false,getClientRects(){return [1]},getAttribute(){return null},getBoundingClientRect(){return {left:950,right:970,top:700,bottom:720,width:20,height:20}}};
 const row={innerText:'Authentication app Get a code from your authentication app.',textContent:'Authentication app Get a code from your authentication app.',parentElement:null,getClientRects(){return [1]},getBoundingClientRect(){return rect},contains(e){return e===radio||e===this}};
 radio.parentElement=row;
 const firstRow={innerText:'Notification on another device',textContent:'Notification on another device',getClientRects(){return [1]},getBoundingClientRect(){return {...rect,top:620,bottom:680}},contains(){return false}};
 const button={innerText:'Continue',getClientRects(){return [1]}};
 const modal={getClientRects(){return [1]},querySelectorAll(sel){
  if(sel==='input[type="radio"],[role="radio"]')return [radio];
  if(sel==='label,[role="option"],div')return [firstRow,row];
  if(sel==='button,[role="button"],input[type="submit"]')return [button];
  if(sel==='label'||sel==='label,span,div,[role="option"]')return [];
  return [];
 }};
 const doc={querySelectorAll(sel){return sel==='[role="dialog"],[aria-modal="true"]'?[modal]:[]},elementFromPoint(){return radio}};
 const point=runInNewContext(facebookLoginAppRowPointScript,{document:doc,innerWidth:1500,innerHeight:1100});
 assert.equal(point.y,711);
 assert.ok(point.x>700&&point.x<950);
});
