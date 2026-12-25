import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {parseHTML} from 'linkedom';
import {bmScript,bmEmail,splitOwner} from '../src/bm-dom.mjs';import {BMRunner} from '../src/bm-runner.mjs';
function screen(html,url='https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=12345'){
 const {document,window}=parseHTML('<html><body>'+html+'</body></html>');
 for(const e of document.querySelectorAll('*')){e.getClientRects=()=>e.hasAttribute('hidden')?[]:[1];e.getBoundingClientRect=()=>({left:Number(e.getAttribute('data-x')||0),top:Number(e.getAttribute('data-y')||0),width:100,height:30});e.scrollIntoView=()=>{};e.blur=()=>{};}
 document.elementFromPoint=()=>document.querySelector('button,[role="button"]');
 const context={document,location:new URL(url),URL,getComputedStyle:e=>({display:'block',visibility:'visible',fontSize:e.getAttribute('data-font')||'16px'}),HTMLInputElement:window.HTMLInputElement,Event:window.Event};
 return {document,run:j=>vm.runInNewContext(bmScript(j),context)};
}
const form='<div role="dialog"><h1>Create a business portfolio</h1><label>Business portfolio name<input id="biz"></label><label>First name<input id="first"></label><label>Last name<input id="last"></label><label>Business email<input id="email"></label><button>Create</button></div>';
const j={phase:'fill',name:'Open Horizon',first:'Erica',last:'Viana',email:'primary@mail.com'};
test('primary email and single name fallback',()=>{assert.equal(bmEmail('123456|fake@mail.com|secret|primary@gmx.com|password|backup@mail.com'),'primary@gmx.com');assert.deepEqual(splitOwner('Erica'),{first:'Erica',last:'Erica'});assert.deepEqual(splitOwner('Erica Viana'),{first:'Erica',last:'Viana'});assert.throws(()=>bmEmail('123|password'));});
test('owner from profile h1 then Ads Manager',()=>{const r=screen('<h1>Erica Viana</h1>','https://web.facebook.com/profile.php?id=123').run({phase:'owner'});assert.equal(r.owner,'Erica Viana');assert.match(r.navigate,/adsmanager/);});
test('exact supplied create selector',()=>{const r=screen('<div role="button" data-surface="/am/business_unified_scoping_selector/lib:scope_selector_create_biz_portfolio_button">Create a business portfolio</div>').run({phase:'menu'});assert.equal(r.phase,'fill');assert.ok(r.pointer);});
test('selector found by current ad account id',()=>assert.equal(screen('<button>12345 (12345)</button>').run({phase:'selector'}).phase,'menu'));
test('fill, verify and send Create once',()=>{const s=screen(form);assert.equal(s.run(j).phase,'ready');assert.equal(s.document.querySelector('#biz').value,j.name);assert.equal(s.document.querySelector('#email').value,j.email);assert.equal(s.run({...j,phase:'ready'}).phase,'submitted');assert.equal(s.run({...j,phase:'submitted'}).pointer,undefined);});
test('missing field, disabled Create and checkpoint cannot submit',()=>{assert.equal(screen(form.replace('<label>Last name<input id="last"></label>','')).run(j).phase,undefined);const s=screen(form.replace('<button>','<button disabled>'));s.run(j);assert.equal(s.run({...j,phase:'ready'}).pointer,undefined);assert.equal(screen('', 'https://www.facebook.com/checkpoint/').run(j).stop,true);});
test('unknown disappearance is not success; email confirmation is reported',()=>{assert.equal(screen('<h1>Campaigns</h1>').run({...j,phase:'submitted'}).done,undefined);assert.equal(screen('<h1>Confirm your email</h1>').run({...j,phase:'submitted'}).done,true);});
function runner(exec){const events=[];const wc={isLoading:()=>false,executeJavaScript:exec,focus(){},getZoomFactor:()=>1,sendInputEvent:e=>events.push(e),loadURL:async()=>{}};const r=new BMRunner({open:()=> 'tab',emit(){},isCurrent:()=>true,contents:()=>wc});r.start('p','https://www.facebook.com/profile.php?id=123','Open Horizon','p@mail.com');const job=r.jobs.get('p');clearTimeout(job.timer);return {r,job,events,wc};}
test('Create click intent stored before mouse dispatch; errors never retry',async()=>{const {r,job,wc}=runner(async()=>({phase:'submitted',pointer:{x:10,y:10}}));wc.sendInputEvent=()=>{assert.equal(job.phase,'submitted');throw Error('lost');};await r.tick(job);assert.equal(r.running(),false);assert.match(r.status('p').message,/ответ после Create\/Confirm потерян/);});
test('switch and stop during pending DOM prevent click',async()=>{let resolve;const {r,job,events}=runner(()=>new Promise(r=>resolve=r));const pending=r.tick(job);r.stopAll();resolve({phase:'submitted',pointer:{x:10,y:10}});await pending;assert.equal(events.length,0);});


test('BM reuses setup reader for supplied interactive profile name markup',()=>{
 const r=screen('<h1>Chats</h1><span dir="auto"><div role="button" tabindex="0"><span>Erica Viana</span><div role="none" data-visualcompletion="ignore"></div></div></span>','https://www.facebook.com/profile.php?id=123').run({phase:'owner'});assert.equal(r.owner,'Erica Viana');
});
test('BM uses setup title disambiguation',()=>{
 const s=screen('<h1>Other Person</h1><h1>Erica Viana</h1>','https://web.facebook.com/profile.php?id=123');s.document.title='Erica Viana | Facebook';assert.equal(s.run({phase:'owner'}).owner,'Erica Viana');
});
test('BM does not accept Chats as owner',()=>assert.equal(screen('<h1>Chats</h1>','https://www.facebook.com/profile.php?id=123').run({phase:'owner'}).owner,undefined));
test('owner name can be read while cover images are still loading',async()=>{const {r,job,wc}=runner(async()=>({owner:'Erica Viana',phase:'selector',navigate:'https://adsmanager.facebook.com/adsmanager/manage/campaigns'}));wc.isLoading=()=>true;await r.tick(job);assert.equal(job.first,'Erica');assert.equal(job.last,'Viana');r.stopAll();});

test('reported Ads Manager URL without act uses visible ID next to Campaigns',()=>{
 const s=screen('<h1 data-x="0" data-y="50">Campaigns</h1><div role="button" data-x="150" data-y="50">2240741036502289 (2240741...</div>','https://adsmanager.facebook.com/adsmanager/');assert.equal(s.run({phase:'selector'}).phase,'menu');
});
test('ID in table outside Campaigns row is ignored',()=>{
 const s=screen('<h1 data-x="0" data-y="50">Campaigns</h1><div role="row"><button data-x="150" data-y="300">2240741036502289</button></div>','https://adsmanager.facebook.com/adsmanager/');assert.equal(s.run({phase:'selector'}).pointer,undefined);
});
const assets='<div role="dialog"><h2>What do you want to add into this business portfolio?</h2><p>Open Horizon</p><button>Next</button></div>';
const people='<div role="dialog"><h2>Add people to this business portfolio</h2><input type="email"><button>Next</button></div>';
const review='<div role="dialog"><h2>Review and confirm your business portfolio</h2><p>Open Horizon primary@mail.com</p><button>Confirm</button></div>';
test('after creation Next, Next, Confirm; waits for each changed screen',()=>{
 const job={...j,phase:'submitted'};
 for(const [html,phase] of [[assets,'people'],[people,'review'],[review,'confirming']]){const s=screen(html);Object.assign(job,s.run(job));assert.equal(job.phase,phase);assert.ok(job.pointer);assert.equal(s.run(job).pointer,undefined);assert.equal(s.run(job).done,undefined);}
 assert.equal(screen('<h1>Campaigns</h1>').run(job).done,true);
});
test('review mismatch and filled invitation field do not proceed',()=>{
 assert.equal(screen(review.replace('Open Horizon','Other Portfolio')).run({...j,phase:'review'}).stop,true);
 const s=screen(people);s.document.querySelector('input').value='other@mail.com';assert.equal(s.run({...j,phase:'people'}).stop,true);
});
test('unrelated Next and disabled Next are not clicked',()=>{
 assert.equal(screen('<div role="dialog"><h2>Other</h2><button>Next</button></div>').run({...j,phase:'people'}).pointer,undefined);
 assert.equal(screen(assets.replace('<button>','<button disabled>')).run({...j,phase:'submitted'}).pointer,undefined);
});

test('reported UK English Surname and Business email address fill all fields',()=>{const s=screen(form.replace('Last name','Surname').replace('Business email','Business email address'));assert.equal(s.run(j).phase,'ready');assert.equal(s.document.querySelector('#last').value,j.last);assert.equal(s.document.querySelector('#email').value,j.email);assert.equal(s.run({...j,phase:'ready'}).phase,'submitted');});

const policyAccept='<div role="dialog"><h2>Please review and accept our non-discrimination policy</h2><p>By clicking I accept you agree.</p><button>I accept</button></div>';
const policyDone='<div role="dialog"><h2>Thanks for accepting our non-discrimination policy</h2><button>Done</button></div>';
test('optional policy: prepare, accept once, wait, Done once, then selector',()=>{
 const a=screen(policyAccept),d=screen(policyDone);let phase='selector';
 let r=a.run({phase});assert.equal(r.phase,'policy-prepare-accept');assert.equal(r.pointer,undefined);phase=r.phase;
 r=a.run({phase});assert.equal(r.phase,'policy-accept');assert.ok(r.pointer);phase=r.phase;
 assert.equal(a.run({phase}).pointer,undefined);assert.equal(screen('<h1>Campaigns</h1><button>12345</button>').run({phase}).pointer,undefined);
 r=d.run({phase});assert.equal(r.phase,'policy-prepare-done');phase=r.phase;
 r=d.run({phase});assert.equal(r.phase,'policy-done');assert.ok(r.pointer);phase=r.phase;
 assert.equal(d.run({phase}).pointer,undefined);
 const clear=screen('<button>12345</button>');assert.equal(clear.run({phase}).phase,'ads-wait');assert.equal(clear.run({phase:'selector'}).phase,'menu');
});
test('policy may appear late or with only Done; role-less legacy popup is supported',()=>{
 for(const phase of ['menu','fill','ready'])assert.equal(screen(policyAccept).run({phase}).phase,'policy-prepare-accept');
 assert.equal(screen(policyDone).run({phase:'selector'}).phase,'policy-prepare-done');
 assert.equal(screen(policyAccept.replace(' role="dialog"','')).run({phase:'selector'}).phase,'policy-prepare-accept');
});
test('unrelated Done, policy prose, disabled and covered buttons are not clicked',()=>{
 assert.equal(screen('<div role="dialog"><h2>Other action</h2><button>Done</button></div>').run({phase:'selector'}).pointer,undefined);
 assert.equal(screen(policyAccept.replace('<button>I accept</button>','<span>I accept</span>')).run({phase:'selector'}).pointer,undefined);
 assert.equal(screen(policyAccept.replace('<button>','<button disabled>')).run({phase:'policy-prepare-accept'}).pointer,undefined);
 const s=screen(policyAccept);s.document.elementFromPoint=()=>s.document.body;assert.equal(s.run({phase:'policy-prepare-accept'}).pointer,undefined);
});
test('policy button wins over background portfolio actions and unrelated Done',()=>{
 const s=screen('<button>Done</button>'+policyAccept+'<button>Create a business portfolio</button>');s.document.elementFromPoint=()=>s.document.querySelector('[role="dialog"] button');
 assert.equal(s.run({phase:'menu'}).phase,'policy-prepare-accept');assert.ok(s.run({phase:'policy-prepare-accept'}).pointer);
});
test('policy phase is saved before native click and does not recreate portfolio',async()=>{
 const {r,job,wc}=runner(async()=>({phase:'policy-accept',pointer:{x:10,y:10}}));
 wc.sendInputEvent=()=>assert.equal(job.phase,'policy-accept');await r.tick(job);assert.equal(job.phase,'policy-accept');r.stopAll();
});

const settingsURL='https://business.facebook.com/latest/settings/business_info?act=12345';
const settingsCard='<section><h2>Open Horizon</h2><div>Business portfolio ID: 984568838031774</div></section>';
const settingsTip='<div role="dialog"><h3>Switch between your user profiles</h3><p>View the profile you are currently logged into.</p><button id="tip-done">Done</button></div>';
test('reported settings redirect verifies portfolio, closes tutorial once, then reports success',()=>{
 const s=screen(settingsCard+settingsTip,settingsURL);
 const r=s.run({...j,phase:'confirming'});assert.equal(r.phase,'settings-tip-wait');assert.ok(r.pointer);assert.equal(r.done,undefined);
 assert.equal(s.run({...j,phase:r.phase}).pointer,undefined);assert.equal(s.run({...j,phase:r.phase}).done,undefined);
 const end=screen(settingsCard,settingsURL).run({...j,phase:r.phase});assert.equal(end.done,true);assert.match(end.message,/ID подтверждены/);
});
test('direct creation redirect and legacy settings route are recognized without onboarding',()=>{
 for(const url of [settingsURL,'https://business.facebook.com/settings/info?business_id=984568838031774'])assert.equal(screen(settingsCard,url).run({...j,phase:'submitted'}).done,true);
});
test('settings with another name, missing ID, unknown dialog or creation form cannot report success',()=>{
 for(const html of [settingsCard.replace('Open Horizon','Other Name'),'<h2>Open Horizon</h2>',settingsCard+'<div role="dialog"><p>Something needs attention</p><button>Done</button></div>',settingsCard+form])assert.equal(screen(html,settingsURL).run({...j,phase:'confirming'}).done,undefined);
});
test('only tutorial Done is selected; blocked or disabled buttons wait; role-less tutorial works',()=>{
 const s=screen('<button>Done</button>'+settingsCard+settingsTip,settingsURL);s.document.elementFromPoint=()=>s.document.querySelector('#tip-done');assert.equal(s.run({...j,phase:'confirming'}).phase,'settings-tip-wait');
 s.document.elementFromPoint=()=>s.document.body;assert.equal(s.run({...j,phase:'confirming'}).pointer,undefined);
 const d=screen(settingsCard+settingsTip.replace('id="tip-done"','id="tip-done" disabled'),settingsURL);assert.equal(d.run({...j,phase:'confirming'}).pointer,undefined);
 assert.ok(screen(settingsCard+settingsTip.replace(' role="dialog"',''),settingsURL).run({...j,phase:'confirming'}).pointer);
});
test('settings page before creation is not accepted as completion',()=>{
 assert.equal(screen(settingsCard,settingsURL).run({...j,phase:'selector'}).done,undefined);
});

const suiteHome='https://business.facebook.com/latest/home?act=12345&business_id=984568838031774';
test('Business Suite Home closes the reported tutorial once and resumes Confirm verification',()=>{
 const s=screen('<h1>Home</h1>'+settingsTip,suiteHome);
 const r=s.run({...j,phase:'confirming'});assert.ok(r.pointer);assert.equal(r.phase,'confirming');assert.equal(r.tipDismissed,true);assert.equal(r.done,undefined);
 const wait=s.run({...j,phase:'confirming',tipDismissed:true});assert.equal(wait.pointer,undefined);assert.equal(wait.done,undefined);
 assert.equal(screen('<h1>Home</h1>',suiteHome).run({...j,phase:'confirming',tipDismissed:true}).done,true);
});
test('home tutorial Close fallback, role-less card and background Done are handled',()=>{
 const s=screen('<button>Done</button>'+settingsTip.replace(' role="dialog"','').replace('<button id="tip-done">Done</button>','<button id="tip-close" aria-label="Close">×</button>'),suiteHome);
 s.document.elementFromPoint=()=>s.document.querySelector('#tip-close');
 assert.equal(s.run({...j,phase:'confirming'}).tipDismissed,true);
});
test('home unknown, disabled or covered tutorial cannot be clicked or mark success',()=>{
 const unknown=screen('<div role="dialog"><h3>Check your account</h3><button>Done</button></div>',suiteHome);
 assert.equal(unknown.run({...j,phase:'confirming'}).pointer,undefined);assert.equal(unknown.run({...j,phase:'confirming'}).done,undefined);
 const disabled=screen(settingsTip.replace('id="tip-done"','id="tip-done" disabled'),suiteHome);assert.equal(disabled.run({...j,phase:'confirming'}).tipDismissed,undefined);
 const covered=screen(settingsTip,suiteHome);covered.document.elementFromPoint=()=>covered.document.body;assert.equal(covered.run({...j,phase:'confirming'}).tipDismissed,undefined);
 assert.equal(screen(settingsTip,suiteHome).run({...j,phase:'selector'}).tipDismissed,undefined);
});
