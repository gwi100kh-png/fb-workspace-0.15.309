import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {proScript,proTargetCheck} from '../src/pro-dom.mjs';
import {ProRunner} from '../src/pro-runner.mjs';
function screen(html,host='www.facebook.com',path='/profile.php'){
 const {document}=parseHTML('<html><body>'+html+'</body></html>');
 for(const e of document.querySelectorAll('*')){e.getClientRects=()=>[1];e.scrollIntoView=()=>{};e.getBoundingClientRect=()=>({left:+e.getAttribute('data-x')||0,top:+e.getAttribute('data-y')||100,width:50,height:40,right:(+e.getAttribute('data-x')||0)+50});}
 document.elementFromPoint=(x,y)=>[...document.querySelectorAll('button,[role="button"],[role="menuitem"],[tabindex="0"],[role="none"]')].reverse().find(e=>{const r=e.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.top+r.height;});
 const context={document,innerWidth:1200,innerHeight:800,window:{scrollTo(){}},location:{protocol:'https:',hostname:host,pathname:path},getComputedStyle:e=>({visibility:'visible',position:e.style?.position||'static'})};
 const run=j=>vm.runInNewContext(proScript(j),context);run.document=document;run.context=context;return run;
}
for(const host of ['www.facebook.com','web.facebook.com'])test('full Pro sequence '+host,()=>{
 const j={phase:'menu'};
 Object.assign(j,screen('<a data-x="100">About</a><a data-x="200">Friends</a><button data-x="500" aria-label="More options"><svg></svg></button>',host)(j));assert.equal(j.phase,'option');
 Object.assign(j,screen('<button>Turn on pro mode</button>',host)(j));assert.equal(j.phase,'confirm');
 Object.assign(j,screen('<div role="dialog"><h1>Pro mode</h1><button>Turn on</button></div>',host)(j));assert.equal(j.phase,'step0');
 const seq=['Next','Next','Next','Done','Done','Next','Next'];
 for(let i=0;i<seq.length;i++){
  const run=screen(`<div role="dialog"><h1>Screen ${i}</h1><button>${seq[i]}</button></div>`,host);
  Object.assign(j,run(j));assert.equal(j.phase,'step'+(i+1));assert.ok(j.pointer);
  const same=run(j);assert.equal(same.pointer,undefined);assert.equal(same.returnProfile,undefined);
 }
 assert.equal(screen('<div role="dialog">Finished</div>',host)(j).returnProfile,true);
});
test('does not click unrelated background Next',()=>assert.equal(screen('<button>Next</button>')({phase:'step0'}).pointer,undefined));
test('already enabled and checkpoint',()=>{assert.equal(screen('<button>Turn off pro mode</button>')({phase:'option'}).already,true);assert.equal(screen('',undefined,'/checkpoint/')({phase:'step0'}).stop,true);});
function runner(exec=async()=>({pointer:{x:10,y:20},phase:'step1',signature:'old',message:'next'})){
 const events=[];const wc={getURL:()=>'https://www.facebook.com/profile.php?id=123',isLoading:()=>false,executeJavaScript:script=>script===proTargetCheck?Promise.resolve(true):exec(script),getZoomFactor:()=>1.5,focus(){},sendInputEvent:e=>events.push(e),loadURL:async()=>{}};
 const r=new ProRunner({open:()=> 'tab',emit(){},isCurrent:()=>true,contents:()=>wc});r.start('p','https://www.facebook.com/profile.php?id=123');const j=r.jobs.get('p');clearTimeout(j.timer);return {r,j,events,wc};
}
test('native click zoom and single active job',async()=>{const {r,j,events}=runner();assert.throws(()=>r.start('p',j.url));await r.tick(j);assert.equal(events[1].x,15);assert.equal(events[1].y,30);assert.equal(j.phase,'step1');r.stopAll();});
test('stop while awaiting DOM prevents click',async()=>{let resolve;const {r,j,events}=runner(()=>new Promise(r=>resolve=r));const pending=r.tick(j);r.stopAll();resolve({pointer:{x:1,y:1},phase:'confirm'});await pending;assert.equal(events.length,0);});
test('timeout and tab switching stop safely',async()=>{const {r,j}=runner();j.since=0;await r.tick(j);assert.equal(r.running(),false);const b=runner();b.r.deps.isCurrent=()=>false;await b.r.tick(b.j);assert.equal(b.r.running(),false);});
test('returns only after requested sequence',async()=>{const {r,j,wc}=runner(async()=>({returnProfile:true}));let url;wc.loadURL=async u=>{url=u;};await r.tick(j);assert.equal(url,j.url);assert.equal(j.phase,'returning');r.stopAll();});

test('profile menu: plain spans, CSS sprite, More dropdown and unrelated post menu',()=>{
 const run=screen('<span data-x="100" aria-label="Profile information">About</span><span data-x="200">Friends</span><button data-x="300">More</button><div role="button" data-x="800" aria-label="See options"><i aria-hidden="true" style="background-image:url(sprite.png)"></i></div><button data-x="800" data-y="400">⋯</button>');
 const r=run({phase:'menu'});assert.equal(r.phase,'option');assert.equal(r.pointer.x,825);assert.equal(r.pointer.y,120);
});
test('profile menu: unicode dots and nested focusable wrappers resolve to one button',()=>{
 const run=screen('<span data-x="100">About</span><span data-x="200">Friends</span><button data-x="300">More</button><div role="button" data-x="800"><div tabindex="0" data-x="800">⋯</div></div>');
 assert.equal(run({phase:'menu'}).pointer.x,825);
});
test('missing profile menu never clicks More, post menu, or unrelated row',()=>{
 for(const html of ['<span data-x="100">About</span><span data-x="200">Friends</span><button data-x="300">More</button><button data-x="800" data-y="400">⋯</button>', '<span data-x="100">About</span><span data-x="200" data-y="300">Friends</span><button data-x="800">⋯</button>'])assert.equal(screen(html)({phase:'menu'}).pointer,undefined);
});
test('profile menu disabled or banner controls are excluded',()=>{
 const row='<span data-x="100">About</span><span data-x="200">Friends</span>';
 for(const extra of ['<button disabled data-x="800">⋯</button>','<div role="banner"><button data-x="800">⋯</button></div>'])assert.equal(screen(row+extra)({phase:'menu'}).pointer,undefined);
});

const dots='<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="2.5"></circle><circle cx="19.5" cy="12" r="2.5"></circle><circle cx="4.5" cy="12" r="2.5"></circle></svg>';
test('supplied three-circle SVG inside role=none wrappers is recognized',()=>{
 const run=screen('<span data-x="100">About</span><span data-x="200">Friends</span><button data-x="300">More</button><div role="none" data-x="800"><div data-x="800"><div role="none" data-x="800">'+dots+'</div></div><div role="none" data-x="800" data-visualcompletion="ignore"></div></div>');
 const r=run({phase:'menu'});assert.equal(r.phase,'option');assert.equal(r.pointer.x,825);
});
test('SVG fallback excludes vertical dots and circles in posts',()=>{
 const row='<span data-x="100">About</span><span data-x="200">Friends</span>';
 const vertical='<svg aria-hidden="true"><circle cx="12" cy="4" r="2"></circle><circle cx="12" cy="12" r="2"></circle><circle cx="12" cy="20" r="2"></circle></svg>';
 for(const html of ['<div role="none" data-x="800">'+vertical+'</div>','<div role="none" data-x="800" data-y="400">'+dots+'</div>','<button disabled data-x="800"><div role="none" data-x="800">'+dots+'</div></button>'])assert.equal(screen(row+html)({phase:'menu'}).pointer,undefined);
});

test('reported audience confirmation: portal, misleading aria label and later unrelated dialog',()=>{
 const run=screen('<div aria-hidden="true"><div role="none"><h2>Default audience updated</h2><button aria-label="Continue setup">Done</button></div></div><div role="dialog"><h2>Other dialog</h2><button data-x="400">Next</button></div>');
 const j={phase:'step4'};const r=run(j);assert.equal(r.phase,'step5');assert.equal(r.pointer.x,25);
 Object.assign(j,r);assert.equal(run(j).pointer,undefined);
});
test('audience confirmation Done with role=none wrapper and no dialog role',()=>{
 const r=screen('<div><h2>Default audience updated</h2><div role="none">Done</div></div>')({phase:'step4'});assert.equal(r.phase,'step5');assert.ok(r.pointer);
});
test('disabled Done and unrelated background Done are not clicked',()=>{
 assert.equal(screen('<div><h2>Default audience updated</h2><button disabled>Done</button></div>')({phase:'step4'}).pointer,undefined);
 assert.equal(screen('<button>Done</button><div role="dialog">Loading</div>')({phase:'step4'}).pointer,undefined);
});

test('offscreen navigation scrolls first, then finds the menu using new coordinates',()=>{
 const run=screen('<span data-x="100" data-y="1200">About</span><span data-x="200" data-y="1200">Friends</span><button data-x="800" data-y="1200">⋯</button><button style="position:fixed" data-x="1100" data-y="700">✎</button>');
 const row=[...run.document.querySelectorAll('span,button')].slice(0,3);let scrolls=0;
 row[0].scrollIntoView=()=>{scrolls++;row.forEach(e=>e.setAttribute('data-y','400'));};
 const first=run({phase:'menu'});assert.ok(!first.pointer);assert.equal(scrolls,1);
 const next=run({phase:'menu'});assert.equal(next.phase,'option');assert.equal(next.pointer.x,825);assert.equal(next.pointer.y,420);
});
test('floating composer on same row is not selected over profile menu',()=>{
 const run=screen('<span data-x="100">About</span><span data-x="200">Friends</span><button data-x="800">⋯</button><div style="position:fixed"><button data-x="1100" aria-label="New message"><svg></svg></button></div>');
 assert.equal(run({phase:'menu'}).pointer.x,825);
});
test('ambiguous menu controls and offscreen coordinates never yield a click',()=>{
 const row='<span data-x="100">About</span><span data-x="200">Friends</span>';
 assert.ok(!screen(row+'<button data-x="800">⋯</button><button data-x="1100">⋯</button>')({phase:'menu'}).pointer);
 assert.ok(!screen('<button data-y="1000">Turn on pro mode</button>')({phase:'option'}).pointer);
});
test('native click is cancelled if the target moved after DOM inspection',async()=>{
 const {r,j,wc,events}=runner();wc.executeJavaScript=async script=>script===proTargetCheck?false:{pointer:{x:10,y:20},phase:'option'};
 await r.tick(j);assert.equal(events.length,0);assert.equal(j.phase,'menu');r.stopAll();
});
test('preflight rejects a new element covering the selected button',()=>{
 const run=screen('<button>Turn on pro mode</button>');assert.ok(run({phase:'option'}).pointer);
 assert.equal(vm.runInNewContext(proTargetCheck,run.context),true);
 run.document.elementFromPoint=()=>run.document.body;
 assert.equal(vm.runInNewContext(proTargetCheck,run.context),false);
});
