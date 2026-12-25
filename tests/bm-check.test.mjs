import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {parseHTML} from 'linkedom';
import {bmCheckScript} from '../src/bm-check-dom.mjs';import {BMCheckRunner} from '../src/bm-check-runner.mjs';import {FarmQueue,farmPlan} from '../src/farm-queue.mjs';
function screen(html,path='/business-support-home/'){
 const {document}=parseHTML('<html><body>'+html+'</body></html>');
 for(const e of document.querySelectorAll('*')){e.getClientRects=()=>e.hasAttribute('hidden')?[]:[1];e.getBoundingClientRect=()=>({left:0,top:0,width:100,height:40});e.scrollIntoView=()=>{};}
 document.elementFromPoint=()=>document.querySelector('button');
 return {document,run:(phase='open')=>vm.runInNewContext(bmCheckScript(typeof phase==='object'?phase:{phase,tipClickedAt:Date.now()}),{document,location:new URL('https://web.facebook.com'+path),getComputedStyle:()=>({display:'block',visibility:'visible'})})};
}
test('forced switch clicks once',()=>{const s=screen('<button>Continue</button>','/forced_account_switch');assert.ok(s.run().pointer);assert.equal(s.run('switch-wait').pointer,undefined);});
test('AI tip closes only known window once',()=>{const s=screen('<div role="dialog">Ask Meta AI business assistant for help with your ads<button aria-label="Close"></button><button>Start chat</button></div>');assert.ok(s.run().pointer);assert.equal(s.run('tip-wait').pointer,undefined);assert.equal(screen('<div role="dialog"><button>Close</button></div>').run().done,undefined);});
test('restriction and recent status are scoped',()=>{assert.equal(screen('<section><span>Shared Journey</span><span>Business portfolio</span><span>Restricted</span></section>').run().result,'restricted');assert.equal(screen('<h2>No account or asset issues</h2>').run().result,'clear_recent');for(const html of ['<h2>No support cases</h2><p>Review my disabled asset</p>','<section><span>Ad account</span><span>Restricted</span></section>','<div hidden>No account or asset issues</div>','<h2>No account or asset issues</h2><div role="dialog">Loading</div>'])assert.equal(screen(html).run().done,undefined);assert.equal(screen('','/login/').run().result,'unknown');});
test('stable result required and restriction is completed check',async()=>{const r=new BMCheckRunner({open:()=> 't',emit(){},isCurrent:()=>true,contents:()=>({executeJavaScript:async()=>({done:true,result:'restricted',message:'Restricted'})})});r.start('p');const j=r.jobs.get('p');clearTimeout(j.timer);await r.tick(j);clearTimeout(j.timer);assert.ok(r.jobs.has('p'));await r.tick(j);assert.equal(r.status('p').result,'restricted');assert.equal(r.status('p').success,true);});
test('stop invalidates pending read',async()=>{let resolve,clicks=0;const r=new BMCheckRunner({open:()=> 't',emit(){},isCurrent:()=>true,contents:()=>({executeJavaScript:()=>new Promise(r=>resolve=r),sendInputEvent(){clicks++}})});r.start('p');const j=r.jobs.get('p');clearTimeout(j.timer);const pending=r.tick(j);r.stop('p','Stopped');resolve({pointer:{x:1,y:1}});await pending;assert.equal(clicks,0);assert.equal(r.status('p').message,'Stopped');});
test('plan and report skip/preparation failure',async()=>{const tasks=farmPlan({ids:['a','b'],actions:['bmcheck','bm']},[{id:'a',name:'A'},{id:'b',name:'B'}]);assert.deepEqual(tasks.map(t=>t.kind),['bm','bmcheck','bm','bmcheck']);const q=new FarmQueue({emit(){},start:async()=>{throw Error('Требуется вход');},stop(){}});q.schedule=()=>{};q.start(tasks.filter(t=>t.kind==='bmcheck'));await q.tick();assert.equal(q.state.results[0].result,'unknown');assert.equal(q.state.blocked,false);q.skipProfile();await q.tick();assert.equal(q.state.results[1].result,'skipped');assert.equal(q.running(),false);});
test('restriction recorded and queue finishes',async()=>{let job;const q=new FarmQueue({emit(){},start:async()=>{job={};},job:()=>job,status:()=>({success:true,result:'restricted',message:'Ban'}),stop(){}});q.schedule=()=>{};q.start([{profileId:'a',name:'A',kind:'bmcheck'}]);await q.tick();job=null;await q.tick();assert.equal(q.state.results[0].result,'restricted');assert.equal(q.running(),false);});

function iconTip(role=true){
 const s=screen('<section id="tip" '+(role?'role="dialog"':'')+'><button id="close"><svg></svg></button><h2>Ask Meta AI business assistant for help with your ads</h2><button id="chat">Start chat</button></section><h2>No account or asset issues</h2>');
 s.document.querySelector('#tip').getBoundingClientRect=()=>({left:100,top:100,width:600,height:700});
 s.document.querySelector('#close').getBoundingClientRect=()=>({left:650,top:120,width:30,height:30});
 s.document.querySelector('svg').getBoundingClientRect=()=>({left:655,top:125,width:20,height:20});
 return s;
}
test('unlabelled corner icon in known modal with/without dialog role',()=>{for(const role of [true,false]){const s=iconTip(role);const r=s.run();assert.ok(r.pointer);assert.equal(r.pointer.x,665);assert.equal(r.tipAttempts,1);assert.equal(s.run({phase:'tip-wait',tipAttempts:1,tipClickedAt:Date.now()}).pointer,undefined);assert.equal(s.run({phase:'tip-wait',tipAttempts:1,tipClickedAt:Date.now()-5000}).tipAttempts,2);assert.equal(s.run({phase:'tip-wait',tipAttempts:3,tipClickedAt:0}).result,'unknown');}});
test('covered, disabled or ambiguous icons do not click; visible tip blocks clean result',()=>{const s=iconTip();s.document.elementFromPoint=()=>s.document.querySelector('#chat');assert.equal(s.run().pointer,undefined);s.document.elementFromPoint=()=>s.document.querySelector('#close');s.document.querySelector('#close').disabled=true;assert.equal(s.run().pointer,undefined);const a=screen('<h2>Ask Meta AI business assistant for help with your ads</h2><h2>No account or asset issues</h2>');assert.equal(a.run().done,undefined);});

test('backdrop: one click, wait, second click only while modal remains, bounded failure',()=>{
 const s=iconTip();const doc=s.document;Object.defineProperty(doc.documentElement,'clientWidth',{value:1000});Object.defineProperty(doc.documentElement,'clientHeight',{value:900});
 const overlay=doc.createElement('div');overlay.getClientRects=()=>[1];overlay.id='overlay';doc.body.appendChild(overlay);overlay.getBoundingClientRect=()=>({left:0,top:0,width:1000,height:900});doc.elementFromPoint=()=>overlay;
 const run=j=>vm.runInNewContext(bmCheckScript(j),{document:doc,location:new URL('https://www.facebook.com/business-support-home/'),innerWidth:1000,innerHeight:900,getComputedStyle:()=>({display:'block',visibility:'visible',position:'fixed'})});
 const first=run({phase:'open'});assert.equal(first.backdropAttempts,1);assert.equal(first.pointer.x,68);
 assert.equal(run(first).pointer,undefined);
 const second=run({...first,backdropClickedAt:Date.now()-3000});assert.equal(second.backdropAttempts,2);
 assert.equal(run({...second,backdropClickedAt:Date.now()-3000}).result,'unknown');
 doc.querySelector('#tip').remove();assert.equal(run(second).result,'clear_recent');
});
test('never click an underlying page link or small card as backdrop',()=>{
 const s=iconTip();s.document.querySelector('#close').remove();
 const a=s.document.createElement('a');a.getClientRects=()=>[1];s.document.body.appendChild(a);a.getBoundingClientRect=()=>({left:0,top:0,width:1000,height:900});s.document.elementFromPoint=()=>a;
 const run=()=>vm.runInNewContext(bmCheckScript({phase:'open'}),{document:s.document,location:new URL('https://www.facebook.com/business-support-home/'),innerWidth:1000,innerHeight:900,getComputedStyle:()=>({display:'block',visibility:'visible',position:'fixed'})});
 assert.equal(run().pointer,undefined);const div=s.document.createElement('div');div.getClientRects=()=>[1];s.document.body.appendChild(div);div.getBoundingClientRect=()=>({left:0,top:0,width:200,height:100});s.document.elementFromPoint=()=>div;assert.equal(run().pointer,undefined);
});

const suppliedGlyph='M14.017 2.268a.759.759 0 0 0-1.074 0L8.15 7.06 3.358 2.268a.759.759 0 1 0-1.074 1.074l4.792 4.792-4.792 4.793a.759.759 0 0 0 .54 1.295.78.78 0 0 0 .542-.22l4.792-4.793L12.951 14a.748.748 0 0 0 .54.221.759.759 0 0 0 .541-1.295L9.24 8.134l4.793-4.792a.759.759 0 0 0 0-1.074h-.016z';
function exactTip(){
 const s=screen('<section id="modal"><div id="graphic"><div id="x"><svg><path d="'+suppliedGlyph+'"></path></svg></div></div><section><h2>Ask Meta AI business assistant for help with your ads</h2><button>Start chat</button></section></section><h2>No account or asset issues</h2>');
 for(const id of ['modal','graphic'])s.document.querySelector('#'+id).getBoundingClientRect=()=>({left:100,top:100,width:600,height:600});
 s.document.querySelector('#x').getBoundingClientRect=()=>({left:600,top:130,width:32,height:32});
 s.document.elementFromPoint=()=>s.document.querySelector('#x');return s;
}
test('supplied path finds unlabelled wrapper outside text panel without dialog role',()=>{const s=exactTip();const r=s.run();assert.equal(r.pointer.x,616);assert.match(r.message,/точному SVG/);assert.equal(s.run({...r}).pointer,undefined);s.document.querySelector('#modal').remove();assert.equal(s.run(r).result,'clear_recent');});
test('exact glyph covered by another element is not clicked',()=>{const s=exactTip();s.document.elementFromPoint=()=>s.document.querySelector('button');assert.equal(s.run().pointer,undefined);assert.equal(s.run().done,undefined);});
test('unrelated same glyph outside Meta AI scope is not clicked',()=>{const s=screen('<div><svg><path d="'+suppliedGlyph+'"></path></svg></div><section><h2>Ask Meta AI business assistant for help with your ads</h2><button>Start chat</button></section>');assert.equal(s.run().pointer,undefined);});
test('disabled exact close is not clicked',()=>{const s=exactTip();const x=s.document.querySelector('#x');x.setAttribute('role','button');x.setAttribute('aria-disabled','true');assert.equal(s.run().pointer,undefined);});
