import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {fpScript} from '../src/fp-dom.mjs';
import {FP_NAMES} from '../src/fp-names.mjs';
import {FPRunner} from '../src/fp-runner.mjs';
function screen(html,path='/pages/creation/',host='www.facebook.com'){
 const {document,window}=parseHTML('<html><body>'+html+'</body></html>');const clicks=[];
 for(const e of document.querySelectorAll('*')){
  e.getClientRects=()=>e.hasAttribute('hidden')?[]:[1];e.getBoundingClientRect=()=>{const top=Number(e.getAttribute('data-top')||0);return {top,left:0,bottom:top+30,right:300,width:300,height:e.hasAttribute('hidden')?0:30};};e.focus=()=>{};e.scrollIntoView=()=>{};
  e.addEventListener('click',()=>{if(e.id)clicks.push(e.id);if(e.getAttribute('role')==='radio')e.setAttribute('aria-checked','true');});
 }
 document.elementFromPoint=(x,y)=>[...document.querySelectorAll('*')].reverse().find(e=>{const r=e.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;})||null;
 const context={document,location:{protocol:'https:',hostname:host,pathname:path},getComputedStyle:()=>({visibility:'visible',display:'block'}),HTMLInputElement:window.HTMLInputElement,HTMLTextAreaElement:window.HTMLTextAreaElement,Event:window.Event};
 return {clicks,document,run:job=>vm.runInNewContext(fpScript(job),context)};
}
const globalScreen=screen;
const form='<label>Page name (required)<input id="name"></label><label>Category (required)<input id="category" role="combobox"></label>';
const phases=['Finish setting up your Page','Customize your Page','Connect WhatsApp to your Page','Build your Page audience','Stay informed about your Page'];
const wizard=(n,disabled='')=>`<span>Step ${n} of 5</span><h1>${phases[n-1]}</h1><h2>Open Horizon</h2><button id="invite">Invite friends</button><button id="previous">Previous</button><button id="action" ${disabled}>${n===3?'Skip':n===5?'Done':'Next'}</button>`;
test('exactly 100 distinct supplied names',()=>{assert.equal(FP_NAMES.length,100);assert.equal(new Set(FP_NAMES).size,100);assert.equal(FP_NAMES[0],'Open Horizo');assert.equal(FP_NAMES[99],'Pleasant Compan');});
for(const hostname of ['www.facebook.com','web.facebook.com'])test(`whole screenshot sequence on ${hostname}`,()=>{
 const screen=(html,path)=>globalScreen(html,path,hostname);
 const job={phase:'open',name:'Open Horizon'};
 let s=screen('<button id="create">Create Page</button>','/pages/');Object.assign(job,s.run(job));assert.equal(job.phase,'choose');assert.deepEqual(s.clicks,['create']);
 s=screen('<div role="dialog"><label>Public Page<div id="public" role="radio" aria-checked="false"></div></label><label>Upgrade your existing profile<div role="radio"></div></label><button id="next">Next</button></div>');Object.assign(job,s.run(job));assert.equal(job.phase,'choice');Object.assign(job,s.run(job));assert.equal(job.phase,'intro');assert.deepEqual(s.clicks,['public','next']);
 s=screen('<div role="dialog"><button id="start">Get started</button></div>');Object.assign(job,s.run(job));assert.equal(job.phase,'form');
 s=screen(form);Object.assign(job,s.run(job));assert.equal(s.document.querySelector('#name').value,'Open Horizon');assert.equal(s.document.querySelector('#category').value,'blog');assert.equal(job.phase,'category');
 s=screen(form+'<div role="listbox"><div role="option" id="second" data-top="200">Personal blog</div><div role="option" id="first" data-top="100">Blogger</div></div>');s.document.querySelector('#name').value=job.name;Object.assign(job,s.run(job));assert.equal(job.pointer.y,115);assert.equal(job.category,'Blogger');assert.equal(job.phase,'category-check');
 s=screen(form+'<span>Blogger</span><button id="submit">Create Page</button>');s.document.querySelector('#name').value=job.name;Object.assign(job,s.run(job));assert.equal(job.phase,'ready');
 Object.assign(job,s.run(job));assert.equal(job.phase,'submit');assert.deepEqual(s.clicks,[]);Object.assign(job,s.run(job));assert.equal(job.phase,'creating');s.run(job);assert.deepEqual(s.clicks,['submit']);
 s=screen(wizard(1));Object.assign(job,s.run(job));assert.equal(job.phase,'transition-check');
 Object.assign(job,s.run(job));assert.equal(job.created,undefined);assert.equal(job.phase,'onboard1');assert.equal(job.done,undefined);
 assert.deepEqual(s.clicks,[]);
 for(let n=1;n<=5;n++){
  const step=screen(wizard(n));Object.assign(job,step.run(job));
  if(n===5){assert.equal(job.phase,'press-done');assert.deepEqual(step.clicks,[]);
   Object.assign(job,step.run(job));assert.equal(job.phase,'done-pending');}
  assert.deepEqual(step.clicks,['action']);
 }
 assert.equal(job.done,undefined);
 const updated=screen('<main><h1>Page setup complete</h1></main>','/profile.php');
 Object.assign(job,updated.run(job));assert.equal(job.phase,'done-confirm');
 Object.assign(job,updated.run(job));assert.equal(job.done,true);assert.equal(job.created,true);
});
test('disabled creation and disabled Next are not clicked',()=>{
 let s=screen(form+'<button disabled>Create Page</button>');s.document.querySelector('#name').value='Open Horizon';assert.equal(s.run({phase:'ready',name:'Open Horizon'}).phase,undefined);
 s=screen(wizard(1,'aria-disabled="true"'));assert.equal(s.run({phase:'creating',name:'Open Horizon'}).phase,'transition-check');
 const created=s.run({phase:'transition-check',name:'Open Horizon'});assert.equal(created.phase,'onboard1');
 assert.equal(s.run({phase:'onboard1',name:'Open Horizon',created:true}).done,undefined);assert.deepEqual(s.clicks,[]);
});
test('changing name, Facebook error, checkpoint, or foreign host stops',()=>{
 assert.equal(screen(form).run({phase:'submit',name:'Open Horizon'}).stop,true);
 assert.equal(screen('<div role="alert">Unable to create Page</div>').run({phase:'creating'}).stop,true);
 assert.equal(screen('','/checkpoint/').run({phase:'open'}).stop,true);
 assert.equal(screen('','/pages/','evil.test').run({phase:'open'}).stop,true);
});
test('never selects upgrade option if Public Page is missing',()=>{
 const s=screen('<div role="dialog"><label>Upgrade your existing profile<div role="radio" id="upgrade"></div></label><button id="next">Next</button></div>');s.run({phase:'choose'});assert.deepEqual(s.clicks,[]);
});
test('unrelated Next or Skip are never clicked to verify page creation',()=>{
 let s=screen('<button id="outside">Next</button><div role="dialog"><h1>Unknown dialog</h1></div>');s.run({phase:'intro'});assert.deepEqual(s.clicks,[]);
 s=screen('<span>Step 3 of 5</span><h1>Unknown form</h1><button id="skip">Skip</button>');
 const first=s.run({phase:'creating',name:'Open Horizon'});assert.equal(first.phase,'transition-check');
 const created=s.run({phase:first.phase,name:'Open Horizon'});assert.equal(created.phase,'onboard1');assert.equal(created.done,undefined);assert.deepEqual(s.clicks,[]);
});
test('a different screen cannot finish before it has been observed twice',()=>{
 assert.equal(screen('<h2>Welcome</h2><button>Done</button>','/profile.php').run({phase:'creating',name:'Open Horizon'}).done,undefined);
 assert.equal(screen('<h1>Open Horizon</h1>','/profile.php').run({phase:'creating',name:'Open Horizon'}).done,undefined);
 assert.equal(screen(wizard(5)).run({phase:'creating',name:'Open Horizon'}).done,undefined);
});
function runner(execute=async()=>({message:'waiting'})){
 let current=true;const calls=[];
 const r=new FPRunner({randomIndex:()=>99,emit:()=>{},open:()=>{calls.push('open');return 'tab';},contents:()=>({isLoading:()=>false,executeJavaScript:execute}),isCurrent:()=>current});
 r.start('profile');const j=r.jobs.get('profile');clearTimeout(j.timer);return {r,j,calls,setCurrent:v=>current=v};
}
test('duplicate starts are blocked, name stays fixed, stop clears job',()=>{
 const {r,j,calls}=runner();assert.equal(j.name,'Pleasant Compan');assert.throws(()=>r.start('profile'));assert.deepEqual(calls,['open']);r.stop('profile','Stopped');assert.equal(r.running(),false);assert.equal(r.status('profile').running,false);
});
test('lost response on navigation continues checking without a second Create Page',async()=>{
 const executed=[];const {r,j}=runner(async script=>{executed.push(script.match(/"phase":"(submit|creating)"/)?.[1]);throw Error('navigation');});
 j.phase='submit';await r.tick(j);clearTimeout(j.timer);assert.equal(r.running(),true);assert.equal(j.phase,'creating');
 await r.tick(j);clearTimeout(j.timer);assert.deepEqual(executed,['submit','creating']);assert.equal(r.running(),true);
 r.stop('profile','Stopped');
});
test('profile switch stops before DOM action',async()=>{
 let calls=0;const {r,j,setCurrent}=runner(async()=>{calls++;return {};});setCurrent(false);await r.tick(j);assert.equal(calls,0);assert.equal(r.running(),false);
});
test('timeout stops and reports uncertainty',async()=>{
 const {r,j}=runner();j.since=Date.now()-180001;await r.tick(j);assert.equal(r.running(),false);assert.match(r.status('profile').message,/могла уже/);
});
test('stop during pending operation prevents further ticks',async()=>{
 let resolve;const {r,j}=runner(()=>new Promise(r=>resolve=r));const pending=r.tick(j);r.stop('profile','Stopped');resolve({phase:'form'});await pending;assert.equal(r.status('profile').message,'Stopped');assert.equal(r.running(),false);
});
test('text-only dropdown: selects Blogger below category, not preview',()=>{
 const s=screen(form+'<div id="dropdown"><div id="row"><span id="blogger">Blogger</span></div><div id="personal">Personal blog</div></div><div id="preview">Blogger</div>');
 s.document.querySelector('#name').value='Open Horizon';
 const rect=(top,left=10)=>({top,bottom:top+30,left,right:left+300,width:300,height:30});
 s.document.querySelector('#category').getBoundingClientRect=()=>rect(400);
 s.document.querySelector('#blogger').getBoundingClientRect=()=>rect(450);
 s.document.querySelector('#personal').getBoundingClientRect=()=>rect(500);
 s.document.querySelector('#preview').getBoundingClientRect=()=>rect(450,800);
 const r=s.run({phase:'category',name:'Open Horizon'});assert.equal(r.phase,'category-check');assert.equal(r.pointer.y,465);assert.deepEqual(s.clicks,[]);
});
test('plain text elsewhere or hidden suggestion is not selected',()=>{
 const s=screen(form+'<div id="above">Blogger</div><div hidden>Blogger</div><div id="far">Personal blog</div>');
 s.document.querySelector('#name').value='Open Horizon';
 s.document.querySelector('#category').getBoundingClientRect=()=>({top:400,bottom:440,left:0,right:400});
 s.document.querySelector('#above').getBoundingClientRect=()=>({top:100,bottom:130,left:0,right:300});
 s.document.querySelector('#far').getBoundingClientRect=()=>({top:1400,bottom:1430,left:0,right:300});
 assert.equal(s.run({phase:'category',name:'Open Horizon'}).phase,undefined);assert.deepEqual(s.clicks,[]);
});
test('www to web redirect keeps phase and chosen name',()=>{
 const job={phase:'open',name:'Open Horizon'};
 Object.assign(job,screen('<button>Create Page</button>','/pages/','www.facebook.com').run(job));
 assert.equal(job.phase,'choose');
 const s=screen(form,'/pages/creation/','web.facebook.com');
 Object.assign(job,s.run(job));assert.equal(job.phase,'form');
 Object.assign(job,s.run(job));assert.equal(job.phase,'category');assert.equal(s.document.querySelector('#name').value,'Open Horizon');
});
test('web host still stops on checkpoint and lookalike domains',()=>{
 assert.equal(screen('','/checkpoint/','web.facebook.com').run({phase:'open'}).stop,true);
 assert.equal(screen('','/pages/','web.facebook.com.evil.test').run({phase:'open'}).stop,true);
});
test('dropdown inside aria-hidden portal remains visually selectable',()=>{
 const s=screen(form+'<div aria-hidden="true"><span data-top="60">Blogger</span><span data-top="100">Personal blog</span></div>');
 s.document.querySelector('#name').value='Open Horizon';
 const result=s.run({phase:'category',name:'Open Horizon'});assert.equal(result.category,'Blogger');assert.equal(result.pointer.y,75);
});
test('category click requires confirmation before Create Page',()=>{
 const s=screen(form+'<span>Blogger</span><button>Create Page</button>');s.document.querySelector('#name').value='Open Horizon';s.document.querySelector('#category').value='blog';
 assert.equal(s.run({phase:'category-check',name:'Open Horizon',category:'Blogger'}).phase,undefined);
 s.document.querySelector('#category').value='';assert.equal(s.run({phase:'category-check',name:'Open Horizon',category:'Blogger'}).phase,'ready');
});
test('native category click respects zoom and proceeds to confirmation',async()=>{
 const events=[];
 const r=new FPRunner({randomIndex:()=>0,emit:()=>{},open:()=> 'tab',isCurrent:()=>true,contents:()=>({isLoading:()=>false,executeJavaScript:async()=>({pointer:{x:100,y:200},category:'Blogger',phase:'category-check'}),focus:()=>{},getZoomFactor:()=>1.3,sendInputEvent:e=>events.push(e)})});
 r.start('p');const job=r.jobs.get('p');clearTimeout(job.timer);job.phase='category';await r.tick(job);
 assert.equal(events.length,3);assert.equal(events[1].x,130);assert.equal(events[1].y,260);assert.equal(job.phase,'category-check');assert.equal(job.category,'Blogger');r.stop('p','Stopped');
});

test('Customise your Page continues to Next without requiring the original heading',()=>{const s=screen(wizard(2).replace('Customize your Page','Customise your Page'));const r=s.run({phase:'creating',name:'Open Horizon'});assert.equal(r.phase,'transition-check');assert.equal(s.run({...r,phase:'transition-check',name:'Open Horizon'}).phase,'onboard1');assert.equal(s.run({phase:'onboard1',name:'Open Horizon',created:true}).phase,'onboard2');assert.deepEqual(s.clicks,['action']);});

const redesigned='<h1>Create a Page</h1><h2>Choose a Page name</h2><input id="new-name" placeholder="Page name"><h2>Choose a category</h2><input id="new-category" placeholder="Search category" data-top="60"><p>Popular categories</p><button id="personal" data-top="110">Personal blog</button><button id="digital" data-top="160">Digital creator</button><button id="create-new" data-top="600" disabled>Create a Page</button>';
for(const host of ['www.facebook.com','web.facebook.com'])test('new form: name, popular Personal blog, Create a Page, UI-independent transition on '+host,()=>{
 const s=screen(redesigned,'/pages/creation/',host),job={phase:'open',name:'Open Horizon'};
 Object.assign(job,s.run(job));assert.equal(job.phase,'form');Object.assign(job,s.run(job));assert.equal(job.categoryMode,'popular');assert.equal(s.document.querySelector('#new-name').value,job.name);assert.equal(s.document.querySelector('#new-category').value,'');
 Object.assign(job,s.run(job));assert.equal(job.phase,'category-check');assert.equal(job.category,'Personal blog');assert.equal(job.pointer.y,125);
 // An unaccepted category still leaves Create disabled.
 assert.equal(s.run(job).phase,undefined);
 const personal=s.document.querySelector('#personal');personal.outerHTML='<span>Personal blog</span>';
 const selected=s.document.querySelector('span');selected.getClientRects=()=>[1];selected.getBoundingClientRect=()=>({top:110,left:0,right:300,bottom:140,width:300,height:30});
 s.document.querySelector('#create-new').removeAttribute('disabled');
 Object.assign(job,s.run(job));assert.equal(job.phase,'ready');Object.assign(job,s.run(job));assert.equal(job.phase,'submit');Object.assign(job,s.run(job));assert.equal(job.phase,'creating');s.run(job);assert.deepEqual(s.clicks,['create-new']);
 const created=screen(wizard(1));Object.assign(job,created.run(job));assert.equal(job.phase,'transition-check');
 Object.assign(job,created.run(job));assert.equal(job.created,undefined);assert.equal(job.phase,'onboard1');assert.equal(job.done,undefined);assert.deepEqual(created.clicks,[]);
 for(let n=1;n<=5;n++){
  const step=screen(wizard(n));Object.assign(job,step.run(job));
  if(n===5){assert.equal(job.phase,'press-done');assert.deepEqual(step.clicks,[]);
   Object.assign(job,step.run(job));assert.equal(job.phase,'done-pending');}
  assert.deepEqual(step.clicks,['action']);
 }
 assert.equal(job.done,undefined);
 const updated=screen('<main><h1>Page setup complete</h1></main>','/profile.php');
 Object.assign(job,updated.run(job));assert.equal(job.phase,'done-confirm');
 Object.assign(job,updated.run(job));assert.equal(job.done,true);assert.equal(job.created,true);
});
test('new category search falls back to blog if popular choice is absent',()=>{
 const s=screen(redesigned.replace('<button id="personal" data-top="110">Personal blog</button>',''));const r=s.run({phase:'form',name:'Open Horizon'});assert.equal(r.phase,'category');assert.equal(s.document.querySelector('#new-category').value,'blog');
});
test('popular option must be visible, enabled and unobstructed',()=>{
 const s=screen(redesigned);s.document.querySelector('#new-name').value='Open Horizon';s.document.elementFromPoint=()=>s.document.body;
 const result=s.run({phase:'category',categoryMode:'popular',name:'Open Horizon'});assert.equal(result.pointer,undefined);assert.equal(result.phase,undefined);
 const d=screen(redesigned.replace('id="personal"','id="personal" disabled'));const r=d.run({phase:'form',name:'Open Horizon'});assert.equal(r.categoryMode,undefined);assert.equal(d.document.querySelector('#new-category').value,'blog');
});

const managedPage='<aside><h2>Manage Page</h2><span>Sunny Sid</span><a href="/dashboard">Creator Dashboard</a><a href="/settings">Settings</a></aside><main><div><span>Sunny Sid</span></div><button>Edit</button><button>Advertise</button></main>';
test('259: complete after transitioning directly to Manage Page (two stable checks)',()=>{
 const s=screen(managedPage,'/profile.php');const r=s.run({phase:'creating',name:'Sunny Sid'});
 assert.equal(r.phase,'transition-check');assert.equal(s.run({phase:r.phase,name:'Sunny Sid'}).done,undefined);
 assert.deepEqual(s.clicks,[]);
});
test('259: wizard without Step indicator and different locales continue to onboarding',()=>{
 for(const html of [wizard(1).replace('<span>Step 1 of 5</span>',''),wizard(2),
  '<div role="dialog"><h2>Параметры вашей страницы</h2><button id="next">Продолжить</button></div>',
  '<h2>A totally redesigned interface</h2><button id="continue">Continue</button>']){
  const s=screen(html);assert.equal(s.run({phase:'creating',name:'Open Horizon'}).phase,'transition-check');
  assert.equal(s.run({phase:'transition-check',name:'Open Horizon'}).created,undefined);
  assert.deepEqual(s.clicks,[]);
 }
});
test('259: disabled Next does not finish FARM FP',()=>{
 const s=screen(wizard(1,'disabled'));
 assert.equal(s.run({phase:'creating',name:'Open Horizon'}).phase,'transition-check');
 assert.equal(s.run({phase:'transition-check',name:'Open Horizon'}).phase,'onboard1');
 assert.equal(s.run({phase:'onboard1',name:'Open Horizon',created:true}).done,undefined);
 assert.deepEqual(s.clicks,[]);
});
test('259: no false success on still visible form or empty loading view',()=>{
 assert.equal(screen(managedPage+form,'/profile.php').run({phase:'creating',name:'Sunny Sid'}).done,undefined);
 assert.equal(screen(managedPage+form,'/profile.php').run({phase:'transition-check',name:'Sunny Sid'}).phase,'creating');
 assert.equal(screen('').run({phase:'creating',name:'Sunny Sid'}).phase,undefined);
 assert.equal(screen('<div role="dialog"><h2>Something went wrong</h2><button>OK</button></div>').run({phase:'creating',name:'Sunny Sid'}).stop,true);
});
test('259: post-create tutorial overlay is treated as subsequent screen',()=>{
 const s=screen('<div aria-hidden="true">'+managedPage+'</div><div role="dialog"><h2>Welcome to your Page</h2><button id="tip">Done</button></div>','/profile.php');
 assert.equal(s.run({phase:'creating',name:'Sunny Sid'}).phase,'transition-check');
 assert.equal(s.run({phase:'transition-check',name:'Sunny Sid'}).created,undefined);
 assert.deepEqual(s.clicks,[]);
});
test('259: runner persists creation but continues to onboarding',async()=>{
 let calls=0;const s=screen(wizard(1));
 const {r,j}=runner(async()=>{calls++;return s.run({phase:j.phase,name:'Open Horizon'});});
 j.phase='creating';await r.tick(j);assert.equal(j.phase,'transition-check');
 clearTimeout(j.timer);await r.tick(j);
 assert.equal(calls,2);assert.equal(j.phase,'onboard1');assert.equal(j.created,false);assert.equal(r.running(),true);
 assert.deepEqual(s.clicks,[]);r.stop('profile','Stopped');
});
test('runner stores created Page name before direct completion and stops FARM action',async()=>{
 const saved=[];let calls=0;
 const r=new FPRunner({randomIndex:()=>0,emit:()=>{},open:()=> 'tab',isCurrent:()=>true,
  contents:()=>({isLoading:()=>false,executeJavaScript:async()=>{calls++;return {done:true,created:true,message:'Готово: Open Horizon.'};}}),
  created:(id,name)=>saved.push({id,name})});
 r.start('p');const job=r.jobs.get('p');clearTimeout(job.timer);job.phase='done-pending';job.doneClicked=true;
 await r.tick(job);assert.equal(calls,1);assert.equal(r.running(),false);
 assert.deepEqual(saved,[{id:'p',name:'Open Horizon'}]);assert.equal(r.status('p').success,true);
 assert.equal(r.status('p').created,true);
});
