import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {bmScript} from '../src/bm-dom.mjs';
import {BMRunner} from '../src/bm-runner.mjs';

// Deliberately dependency-free DOM harness: verifies gating even if the ad-account
// switcher is already clickable while the optional rules dialog is still delayed.
function screen({ready='complete',button='12345',dialog=null,interfaceReady=true}={}){
 const element=(text,opts={})=>({
  textContent:text,innerText:text,disabled:false,parentElement:null,
  getClientRects:()=>[1],getBoundingClientRect:()=>({left:10,top:10,width:100,height:30}),
  getAttribute:()=>null,closest:()=>null,contains:()=>false,matches:()=>true,
  querySelectorAll:()=>[],...opts,
 });
 const account=element(button);
 const policyButton=element(dialog?.button||'');
 const modal=dialog?element(dialog.title+' '+dialog.button,{
  querySelectorAll:()=>[policyButton],
 }):null;
 const document={readyState:ready,
  querySelectorAll:selector=>{
   if(selector==='[role="dialog"],[aria-modal="true"]')return modal?[modal]:[];
   if(selector==='button,[role="button"]')return interfaceReady?[account]:[];
   if(selector==='button,[role="button"],[role="combobox"]')return interfaceReady?[account]:[];
   if(selector==='h1,h2,[role="heading"]')return [];
   return [];
  },
  elementFromPoint:()=>modal?policyButton:account,
  body:{},
 };
 return job=>vm.runInNewContext(bmScript(job),{
  document,location:new URL('https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=12345'),URL,Date,
  getComputedStyle:()=>({display:'block',visibility:'visible'}),
 });
}

test('Ads Manager UI readiness and five-second wait block account selection',()=>{
 const loading=screen({ready:'loading'});
 assert.match(loading({phase:'ads-wait',adsReadyAt:Date.now()-4000}).message,/полной загрузки/);
 const ready=screen();
 assert.equal(ready({phase:'ads-wait',adsReadyAt:0}).adsReady,true);
 assert.equal(ready({phase:'ads-wait',adsReadyAt:Date.now()-2500}).pointer,undefined);
 assert.equal(ready({phase:'ads-wait',adsReadyAt:Date.now()-2500}).phase,undefined);
 assert.equal(ready({phase:'ads-wait',adsReadyAt:Date.now()-3500}).phase,undefined);
 assert.equal(ready({phase:'ads-wait',adsReadyAt:Date.now()-5500}).phase,'selector');
 assert.equal(screen({interfaceReady:false})({phase:'ads-wait',adsReadyAt:Date.now()-6000}).adsPending,true);
});

test('Only after the gate can BM click the ad-account selector',()=>{
 const ready=screen();
 assert.equal(ready({phase:'ads-wait',adsReadyAt:Date.now()-5500}).pointer,undefined);
 const result=ready({phase:'selector'});
 // The next polling tick starts the old BM routine; the switcher can be used.
 assert.equal(result.phase,'menu');
});

test('Policy appearing during the wait is handled before gate expiry',()=>{
 const dialog=screen({dialog:{title:'Please accept our non-discrimination policy',button:'I accept the terms'}});
 const first=dialog({phase:'ads-wait',adsReadyAt:0});
 assert.equal(first.phase,'policy-prepare-accept');
 const second=dialog({phase:first.phase,adsReadyAt:0});
 assert.equal(second.phase,'policy-accept');
 assert.ok(second.pointer);
 const confirm=screen({dialog:{title:'Thanks for accepting our non-discrimination policy',button:'Done'}});
 const prep=confirm({phase:'policy-accept'});
 assert.equal(prep.phase,'policy-prepare-done');
 const done=confirm({phase:prep.phase});
 assert.equal(done.phase,'policy-done');
 assert.ok(done.pointer);
 assert.equal(screen()({phase:'policy-done'}).phase,'ads-wait');
 // A policy accepted early must still finish the page-readiness wait.
 assert.equal(screen()({phase:'ads-wait',adsReadyAt:0}).adsReady,true);
});

test('Late policy always takes priority over opening a BM form',()=>{
 const ready=screen();
 assert.equal(ready({phase:'ads-wait',adsReadyAt:Date.now()-5100}).phase,'selector');
 const late=screen({dialog:{title:'Please accept our non-discrimination policy',button:'I accept'}});
 assert.equal(late({phase:'selector',adsReadyAt:Date.now()-5100}).phase,'policy-prepare-accept');
 assert.equal(late({phase:'menu',adsReadyAt:Date.now()-5100}).phase,'policy-prepare-accept');
});

test('BMRunner starts wait only after full load and visible UI, resets on reload or SPA disappearance',async()=>{
 let loading=true,scriptCount=0;
 const wc={isLoading:()=>loading,executeJavaScript:async()=>{scriptCount++;return {adsReady:true,message:'wait'};}};
 const runner=new BMRunner({open:()=> 'tab',emit(){},isCurrent:()=>true,contents:()=>wc});
 runner.start('p','https://facebook.com/profile.php?id=10','Business','test@example.com');
 const j=runner.jobs.get('p');clearTimeout(j.timer);j.phase='ads-wait';
 await runner.tick(j);clearTimeout(j.timer);
 assert.equal(scriptCount,0);assert.equal(j.adsReadyAt,0);
 loading=false;await runner.tick(j);clearTimeout(j.timer);
 assert.equal(scriptCount,1);assert.ok(j.adsReadyAt>0);
 loading=true;await runner.tick(j);clearTimeout(j.timer);
 assert.equal(j.adsReadyAt,0);
 loading=false;wc.executeJavaScript=async()=>({adsPending:true,message:'UI loading'});
 await runner.tick(j);clearTimeout(j.timer);
 assert.equal(j.adsReadyAt,0);
 wc.executeJavaScript=async()=>({adsReady:true,message:'UI ready'});
 await runner.tick(j);clearTimeout(j.timer);
 assert.ok(j.adsReadyAt>0);
 runner.stopAll();
});
