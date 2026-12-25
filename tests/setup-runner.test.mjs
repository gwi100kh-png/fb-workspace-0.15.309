import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {SetupRunner} from '../src/setup-runner.mjs';
import {adsScript} from '../src/setup-ads.mjs';
function fixture(){
 const commands=[],frame={executeJavaScript:async()=>({done:false})};
 const wc={mainFrame:frame,focus(){},getZoomFactor:()=>1.5,insertText:async t=>commands.push(['text',t]),debugger:{isAttached:()=>true,sendCommand:async(m,p)=>commands.push([m,p])},sendInputEvent:e=>commands.push(['fallback',e])};
 frame.framesInSubtree=[frame];
 const runner=new SetupRunner({contents:()=>wc,emit(){}});runner.delay=async()=>{};
 return {runner,wc,frame,commands};
}
function screen(html){
 const {document}=parseHTML('<html><body>'+html+'</body></html>');let focused=null;const hits=new Map();
 Object.defineProperty(document,'activeElement',{get:()=>focused});let pos=0;
 for(const e of document.querySelectorAll('*')){
  const y=20+pos++*30;
  e.getBoundingClientRect=()=>({x:20,y,left:20,right:220,top:y,bottom:y+25,width:200,height:25});
  e.scrollIntoView=()=>{};e.focus=()=>{focused=e;};e.select=()=>{};
  hits.set(y+12.5,e);
 }
 document.elementFromPoint=(x,y)=>hits.get(y)||null;
 const context={document,innerWidth:2000,innerHeight:10000,getComputedStyle:()=>({display:'block',visibility:'visible'})};
 return {document,run:(step,name)=>vm.runInNewContext(adsScript(step,name),context)};
}
test('single CDP click uses CSS coordinates at non-default zoom',async()=>{
 const {runner,frame,commands}=fixture();frame.executeJavaScript=async()=>({pointer:{x:42,y:63}});
 assert.equal((await runner.ads('tab','add')).clicked,true);
 assert.deepEqual(commands.map(c=>c[1].type),['mouseMoved','mousePressed','mouseReleased']);assert.equal(commands[1][1].x,42);
});
test('partial CDP failure never sends a second fallback click',async()=>{
 const {runner,wc,commands}=fixture();wc.debugger.sendCommand=async(m,p)=>{commands.push(p.type);if(p.type==='mousePressed')throw Error('failed');};
 await assert.rejects(()=>runner.clickAt(wc,1,2));assert.deepEqual(commands,['mouseMoved','mousePressed','mouseReleased']);
});
test('attachment failure uses one Electron input sequence',async()=>{
 const {runner,wc,commands}=fixture();wc.debugger.isAttached=()=>false;wc.debugger.attach=()=>{throw Error('failed');};
 await runner.clickAt(wc,10,20);assert.equal(commands.length,3);assert.equal(commands[1][1].x,15);
});
test('typing is blocked without focus and checks the resulting value',async()=>{
 const {runner,commands}=fixture();assert.equal(await runner.typeText('tab','Anna'),false);assert.deepEqual(commands,[]);
 runner.ads=async()=>({done:true});runner.waitAds=async(t,s,ms,n)=>s==='typed'&&n==='Anna';
 assert.equal(await runner.typeText('tab','Anna'),true);assert.equal(commands.length,8);assert.equal(commands.filter(c=>c[1].type==='keyDown').map(c=>c[1].text).join(''),'Anna');assert.ok(commands.every(c=>c[0]==='Input.dispatchKeyEvent'));
});
test('coordinates alone do not constitute success; Confirm is not repeated',async()=>{
 const {runner}=fixture();let clicks=0;runner.ads=async(t,s)=>['dialog','confirmed'].includes(s)?{done:false}:(clicks++,{clicked:true,pointer:{x:1,y:2}});runner.waitAds=async()=>false;
 assert.equal(await runner.clickUntil('tab','add',2),false);assert.equal(clicks,2);clicks=0;
 assert.equal(await runner.clickUntil('tab','confirm',5,'Anna'),false);assert.equal(clicks,1);
});
test('nested points translate at each boundary and blocked frames refuse input',async()=>{
 const {runner,wc,frame}=fixture();const middle={parent:frame,executeJavaScript:async s=>s.includes('parent.length')?1:{x:30,y:40}};
 const child={parent:middle,executeJavaScript:async()=>0};frame.executeJavaScript=async()=>({x:130,y:240});
 assert.deepEqual(await runner.framePoint(wc,child,{x:10,y:20}),{x:130,y:240});
 frame.executeJavaScript=async()=>null;await assert.rejects(()=>runner.framePoint(wc,child,{x:10,y:20}));
});
test('descendant frames are deduplicated and dialog owner is pinned',async()=>{
 const {runner,frame}=fixture();let calls=0;const child={executeJavaScript:async()=>{calls++;return {done:true};}};frame.framesInSubtree=[frame,child];
 assert.equal(runner.frames({mainFrame:frame}).length,2);assert.equal(await runner.dialogOpen('tab'),true);assert.equal(runner.adsFrames.get('tab'),child);
 await runner.ads('tab','focused',undefined,false);assert.equal(calls,2);
});
test('stop releases a manual pause',async()=>{
 const {runner}=fixture();const paused=runner.ask('manual');runner.stop();assert.equal(await paused,false);assert.equal(runner.status.paused,false);
});
test('Add people ignores hidden duplicate and selects button parent',()=>{
 const s=screen('<div hidden><button><span>Add people</span></button></div><button id="real"><span>Add people</span></button>');
 const p=s.run('add').pointer;assert.ok(p);assert.equal(s.document.elementFromPoint(p.x,p.y).id,'real');
});
test('dialog detection does not mistake unrelated page text for a dialog',()=>{
 assert.equal(screen('<div>Enter a friend</div>').run('dialog').done,false);
 assert.equal(screen('<div role="dialog"><h2>Add people to this ad account</h2><input aria-label="Enter a friend"></div>').run('dialog').done,true);
});
test('aria-labelled input is focused and typed text is verified',()=>{
 const s=screen('<div role="dialog"><h2>Add people</h2><input id="friend" aria-label="Enter a friend"></div>');
 assert.equal(s.run('focused').done,false);assert.equal(s.run('field').done,true);assert.equal(s.document.activeElement.id,'friend');
 s.document.getElementById('friend').value='Anna';assert.equal(s.run('typed','Anna').done,true);assert.equal(s.run('typed','Bob').done,false);
});
test('disabled field and disabled Confirm are not actionable',()=>{
 const s=screen('<div role="dialog"><h2>Add people</h2><input placeholder="Enter a friend" disabled><button disabled>Confirm</button></div>');
 assert.equal(s.run('field').wait,true);assert.equal(s.run('confirm').wait,true);
});
test('role check waits for open option menu to close',()=>{
 const s=screen('<div role="dialog"><h2>Add people</h2><button>Ad account admin</button><div role="listbox"><div role="option">Ad account admin</div></div></div>');
 assert.equal(s.run('role-ready').done,false);s.document.querySelector('[role="listbox"]').remove();assert.equal(s.run('role-ready').done,true);
});
test('assignment is verified outside the closed dialog',()=>{
 const s=screen('<h2>Ad account roles</h2><div>Anna Smith</div><div role="dialog"><h2>Add people</h2></div>');
 assert.equal(s.run('assigned','Anna Smith').done,false);s.document.querySelector('[role="dialog"]').remove();assert.equal(s.run('assigned','Anna Smith').done,'already');
});
test('legacy anchor role menu selects Admin instead of background labels',()=>{
 const s=screen('<div>Ad account admin</div><div role="dialog"><h2>Add people</h2><input placeholder="Enter a friend"><a id="trigger">Ad account advertiser</a></div><ul><li><a id="admin">Ad account admin</a></li><li><a>Ad account advertiser</a></li><li><a>Ad account analyst</a></li></ul>');
 const p=s.run('role').pointer;assert.ok(p);assert.equal(s.document.elementFromPoint(p.x,p.y).id,'admin');
 s.document.querySelector('ul').remove();s.document.getElementById('trigger').textContent='Ad account admin';assert.equal(s.run('role-ready').done,true);
});
test('field-click targets the input after typing without changing the value',()=>{
 const s=screen('<div role="dialog"><h2>Add people</h2><input id="friend" placeholder="Enter a friend" value="Anna"></div>');
 const p=s.run('field-click').pointer;assert.ok(p);assert.equal(s.document.elementFromPoint(p.x,p.y).id,'friend');assert.equal(s.document.getElementById('friend').value,'Anna');
});
test('success dialog is closed before verifying the roles list',()=>{
 const s=screen('<h2>Ad account roles</h2><div>Anna Smith</div><div role="dialog"><h2>Person added</h2><p>Anna Smith has been added as an ad account admin.</p><a id="close">Close</a></div>');
 assert.equal(s.run('confirmed','Anna Smith').done,true);assert.equal(s.run('closed').done,false);assert.equal(s.run('assigned','Anna Smith').done,false);
 const p=s.run('close').pointer;assert.equal(s.document.elementFromPoint(p.x,p.y).id,'close');
 s.document.querySelector('[role="dialog"]').remove();assert.equal(s.run('closed').done,true);assert.equal(s.run('assigned','Anna Smith').done,'already');
});
test('an error dialog is not treated as success or auto-dismissed',()=>{
 const s=screen('<div role="dialog"><h2>Error</h2><p>Person could not be added.</p><button>Close</button></div>');
 assert.equal(s.run('confirmed','Anna').done,false);assert.equal(s.run('close').done,false);
});
test('legacy Person Added without ARIA cannot be mistaken for a closed window',()=>{
 const s=screen('<h2>Ad account roles</h2><div>Anna Smith</div><section id="popup"><div><h3>Person Added</h3></div><div>Anna Smith has been added to your ad account.</div><footer><a id="close" href="#"><span>Close</span></a></footer></section>');
 assert.equal(s.run('confirmed','Anna Smith').done,true);assert.equal(s.run('closed').done,false);assert.equal(s.run('assigned','Anna Smith').done,false);
 const p=s.run('close').pointer;assert.equal(s.document.elementFromPoint(p.x,p.y).id,'close');
 s.document.getElementById('popup').remove();assert.equal(s.run('closed').done,true);assert.equal(s.run('assigned','Anna Smith').done,'already');
});
test('Person Added with missing Close target stays pending',()=>{
 const s=screen('<section><h3>Person Added</h3><p>Anna Smith has been added to your ad account.</p></section>');
 assert.equal(s.run('closed').done,false);assert.equal(s.run('close').done,false);
});
test('suggestions are scoped below the input, not background names',()=>{
 const s=screen('<div>Anna Smith</div><div role="dialog"><h2>Add people</h2><input placeholder="Enter a friend" value="Anna"><a>Ad account admin</a></div>');
 assert.equal(s.run('suggestions','Anna').done,false);
 const row=s.document.createElement('div');row.textContent='Anna Smith';row.getBoundingClientRect=()=>({left:20,right:220,top:240,bottom:270,width:200,height:30});
 s.document.querySelector('input').getBoundingClientRect=()=>({left:20,right:220,top:200,bottom:230,width:200,height:30});
 s.document.body.append(row);assert.equal(s.run('suggestions','Anna').done,true);
});
test('an already-open suggestion list is not clicked away',async()=>{
 const {runner}=fixture();const steps=[];runner.ads=async(t,step)=>{steps.push(step);return {done:step==='suggestions'};};
 assert.equal(await runner.activateSuggestions('tab','Anna'),true);assert.deepEqual(steps,['suggestions']);
});
test('suggestion activation retries after a missing click and verifies list appearance',async()=>{
 const {runner}=fixture();let clicks=0,blurs=0;
 runner.ads=async(t,step)=>{if(step==='field-click'){clicks++;return {clicked:true};}if(step==='field-blur')blurs++;return {done:false};};
 runner.waitAds=async(t,step)=>step==='field-clicked'?clicks>1:step==='suggestions'&&clicks>1;
 assert.equal(await runner.activateSuggestions('tab','Anna'),true);assert.equal(clicks,2);assert.equal(blurs,1);
});
test('unconfirmed physical click cannot pass suggestion activation',async()=>{
 const {runner}=fixture();let clicks=0;runner.ads=async(t,step)=>step==='field-click'?(clicks++,{clicked:true}):{done:false};runner.waitAds=async()=>false;
 assert.equal(await runner.activateSuggestions('tab','Anna'),false);assert.equal(clicks,3);
});
test('role menu overlapping the trigger still selects Admin',()=>{
 const s=screen('<div role="dialog"><h2>Add people</h2><input placeholder="Enter a friend"><a id="trigger">Ad account advertiser</a></div><a id="admin">Ad account admin</a>');
 const trigger=s.document.getElementById('trigger'),admin=s.document.getElementById('admin');
 trigger.getBoundingClientRect=()=>({left:427,right:615,top:183,bottom:212,width:188,height:29});
 admin.getBoundingClientRect=()=>({left:354,right:546,top:201,bottom:229,width:192,height:28});
 s.document.elementFromPoint=()=>admin;
 const result=s.run('role');assert.ok(result.pointer);assert.equal(result.pointer.y,215);
});
test('non-ARIA policy windows find I accept then Done by visible text',()=>{
 const accept=screen('<section><h2>Please review our non-discrimination policy</h2><div role="button" id="accept"><span>I accept</span></div></section>');
 assert.equal(accept.run('policy-state').stage,'accept');const p=accept.run('policy').pointer;assert.equal(accept.document.elementFromPoint(p.x,p.y).id,'accept');
 const done=screen('<section><h3>Thanks for accepting our non-discrimination policy</h3><div role="button" id="done"><span>Done</span></div></section>');
 assert.equal(done.run('policy-state').stage,'done');const q=done.run('policy').pointer;assert.equal(done.document.elementFromPoint(q.x,q.y).id,'done');
});
test('policy does not report clear while loading or while rules lack a button',()=>{
 assert.equal(screen('<div>Loading</div>').run('policy-state').stage,'absent');
 assert.equal(screen('<h2>Review our non-discrimination policy</h2><button>Add people</button>').run('policy-state').stage,'waiting');
 assert.equal(screen('<button>Add people</button>').run('policy-state').stage,'clear');
});
test('policy sequence waits through the gap before Done and sends each click once',async()=>{
 const {runner,frame,commands}=fixture();let polls=0;
 const stages=['accept','accept','clear','absent','done','done','clear','clear','clear','clear'];
 let stage='accept';frame.executeJavaScript=async script=>{if(script.endsWith('("policy-state","")')){stage=stages[Math.min(polls++,stages.length-1)];return {stage};}return {stage,done:true,pointer:{x:10,y:20}};};
 assert.equal(await runner.ensurePolicy('tab'),true);assert.equal(commands.filter(c=>c[1].type==='mousePressed').length,2);assert.ok(polls>=10);
});
test('rules inside a child frame take precedence over clear parent',async()=>{
 const {runner,frame,commands}=fixture();frame.executeJavaScript=async()=>({stage:'clear'});
 const child={executeJavaScript:async s=>s.endsWith('("policy-state","")')?{stage:'accept'}:{stage:'accept',done:true,pointer:{x:1,y:2}}};frame.framesInSubtree=[frame,child];
 runner.framePoint=async()=>({x:1,y:2});assert.equal(await runner.ensurePolicy('tab'),false);assert.equal(commands.filter(c=>c[1].type==='mousePressed').length,3);
});
test('name read retries navigation and reacquires webContents after an empty attempt',async()=>{
 let navigations=0,reads=0,lookups=0,focuses=0;
 const runner=new SetupRunner({open:()=> 'tab',navigate:async()=>{navigations++;},focus:()=>{focuses++;},contents:()=>{lookups++;return {executeJavaScript:async()=>{reads++;return navigations===2?'Anna Smith':'';}};},emit(){}});runner.delay=async()=>{};
 const person={id:'p',fbId:'123',name:'Profile'};
 assert.equal(await runner.facebookName(person),'Anna Smith');assert.equal(navigations,2);assert.equal(focuses,2);assert.equal(reads,13);assert.ok(lookups>=13);assert.equal(runner.running('p'),false);
});
test('name cache is reused only for the same profile and Facebook ID after retries',async()=>{
 const runner=new SetupRunner({open:()=> 'tab',navigate:async()=>{},contents:()=>({executeJavaScript:async()=>''}),emit(){}});runner.delay=async()=>{};
 runner.nameCache.set('p:123',{name:'Anna Smith',at:Date.now()});
 assert.equal(await runner.facebookName({id:'p',fbId:'123',name:'Profile'}),'Anna Smith');
 assert.equal(await runner.facebookName({id:'p',fbId:'456',name:'Profile'}),'');
});

test('policy skips I accept in explanatory text and targets the real button',()=>{
 const s=screen('<section><h2>Non-discrimination policy</h2><p>By clicking <span>I accept</span>, you certify that...</p><div role="button" id="real"><span>I accept</span></div></section>');
 const p=s.run('policy').pointer;assert.ok(p);assert.equal(s.document.elementFromPoint(p.x,p.y).id,'real');
});
test('policy text alone cannot be clicked as a button',()=>{
 const s=screen('<h2>Non-discrimination policy</h2><p>By clicking <span>I accept</span>, you certify that...</p>');
 assert.equal(s.run('policy-state').stage,'waiting');assert.equal(s.run('policy').pointer,undefined);
});
test('policy scroll preparation does not dispatch or mark a click',()=>{
 const s=screen('<h2>Non-discrimination policy</h2><button id="accept">I accept</button>');
 assert.equal(s.run('policy-prepare').done,true);assert.equal(s.document.getElementById('accept').getAttribute('data-fw-policy-click'),null);
 assert.equal(s.run('policy-clicked').done,false);
});

test('ad blocker warning clicks only its own OK and reports disappearance',()=>{
 const s=screen('<button>OK</button><div role="dialog"><h2>Turn off ad blocker</h2><p>Meta advertising tools</p><button id="ok">OK</button></div>');
 assert.equal(s.run('adblock-state').present,true);
 const r=s.document.getElementById('ok').getBoundingClientRect();
 assert.equal(s.run('adblock-ok').pointer.y,r.top+r.height/2);
 s.document.querySelector('[role="dialog"]').remove();
 assert.equal(s.run('adblock-state').done,true);assert.equal(s.run('adblock-ok').pointer,undefined);
});
test('ad blocker warning supports legacy wrapper without dialog role',()=>{
 const s=screen('<div><div>Turn off ad blocker</div><a role="button" id="ok">OK</a></div>');
 assert.ok(s.run('adblock-ok').pointer);
});
test('unrelated OK dialog is not clicked',()=>{
 const s=screen('<div role="dialog"><h2>Other confirmation</h2><button>OK</button></div>');
 assert.equal(s.run('adblock-ok').pointer,undefined);
});
test('ad blocker runner confirms disappearance after a single click',async()=>{
 const {runner,frame,commands}=fixture();let shown=true;
 frame.executeJavaScript=async script=>script.includes('"adblock-state"')?{present:shown}:{pointer:{x:50,y:50}};
 runner.delay=async()=>{shown=false;};
 assert.equal(await runner.dismissAdblockWarning('tab'),true);assert.equal(commands.length,3);
});
test('ad blocker runner fails when popup remains after retries',async()=>{
 const {runner,frame,commands}=fixture();frame.executeJavaScript=async script=>script.includes('"adblock-state"')?{present:true}:{pointer:{x:50,y:50}};
 assert.equal(await runner.dismissAdblockWarning('tab'),false);assert.equal(commands.length,9);
});

test('name is read while noncritical page resources are still loading',async()=>{
 const {runner,wc}=fixture();wc.isLoadingMainFrame=()=>true;wc.executeJavaScript=async()=> 'Tahlia Mercer';
 runner.bridge.open=()=> 'tab';runner.bridge.navigate=async()=>{};
 assert.equal(await runner.facebookName({id:'p',fbId:'123',name:'FB 1'}),'Tahlia Mercer');
});
