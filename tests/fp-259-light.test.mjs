import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fpStep} from '../src/fp-dom.mjs';
import {FPRunner} from '../src/fp-runner.mjs';

// Dependency-free smoke fixtures, so critical FP transitions can be tested
// even before npm ci installs linkedom for the full DOM fixture suite.
const node=(tag,text,attributes={})=>({
 tagName:tag.toUpperCase(),textContent:text,attributes,disabled:!!attributes.disabled,
 getAttribute(k){return this.attributes[k]??null;},
 getClientRects(){return [1];},closest(){return null;},querySelectorAll(){return [];},
 matches(selectors){return selectors.split(',').some(s=>matches(this,s.trim()));},
 click(){this.clicked=true;}
});
function matches(element,selector){
 if(selector.startsWith('[role="'))return element.getAttribute('role')===selector.slice(7,-2);
 if(selector==='a[href]')return element.tagName==='A'&&!!element.getAttribute('href');
 return element.tagName.toLowerCase()===selector.toLowerCase();
}
function run(elements,job,path='/pages/creation/'){
 const doc={
  body:{textContent:elements.map(e=>e.textContent).join(' ')},
  querySelectorAll(selectors){return elements.filter(e=>selectors.split(',').some(s=>matches(e,s.trim())));},
  getElementById(){return null;}
 };
 globalThis.document=doc;
 globalThis.location={protocol:'https:',hostname:'www.facebook.com',pathname:path};
 globalThis.getComputedStyle=()=>({display:'block',visibility:'visible'});
 return fpStep(job,()=>{});
}
const managed=name=>[node('h2','Manage Page'),node('span',name),node('a','Creator Dashboard',{href:'/dashboard'}),node('button','Edit')];
const wizard=(step,heading,action,attrs={})=>[node('span',`Step ${step} of 5`),node('h1',heading),node('button',action,attrs)];

test('259: Create Page transition is creation evidence but not FARM completion',()=>{
 const s=wizard(1,'An unfamiliar onboarding layout','Next');
 const first=run(s,{phase:'creating',name:'Open Horizon'});
 assert.equal(first.phase,'transition-check');assert.equal(first.done,undefined);
 const second=run(s,{phase:'transition-check',name:'Open Horizon'});
 assert.equal(second.phase,'onboard1');assert.equal(second.created,undefined);assert.equal(second.done,undefined);
 assert.equal(s.at(-1).clicked,undefined);
});
test('259: Next, Next, Skip, Next, Done all execute even with different headings',()=>{
 const cases=[
  wizard(1,'New setup view','Next'),wizard(2,'Completely different setup view','Next'),
  wizard(3,'Optional WhatsApp connection','Skip'),wizard(4,'Grow your audience','Next'),
  wizard(5,'Finish setup','Done')
 ];
 const job={phase:'creating',name:'Open Horizon'};
 Object.assign(job,run(cases[0],job));
 Object.assign(job,run(cases[0],job));
 assert.equal(job.phase,'onboard1');assert.equal(job.created,undefined);assert.equal(job.done,undefined);
 for(let i=0;i<5;i++){
  const result=run(cases[i],job);
  Object.assign(job,result);
  if(i<4){
   assert.equal(cases[i].at(-1).clicked,true,`step ${i+1} clicked`);
   assert.equal(job.phase,`onboard${i+2}`);assert.equal(result.done,undefined);
  }else{
   assert.equal(result.phase,'press-done');assert.equal(cases[i].at(-1).clicked,undefined);
   const clicked=run(cases[i],job);
   assert.equal(cases[i].at(-1).clicked,true,'Done clicked');
   assert.equal(clicked.phase,'done-pending');assert.equal(clicked.doneClicked,true);
   Object.assign(job,clicked);
  }
 }
});
test('259: no repeated Next on unchanged screen after a click',()=>{
 const first=wizard(1,'First step','Next');
 const job={phase:'onboard1',name:'Open Horizon'};
 Object.assign(job,run(first,job));
 assert.equal(job.phase,'onboard2');
 const unchanged=wizard(1,'First step','Next');
 const waiting=run(unchanged,job);
 assert.equal(waiting.phase,undefined);assert.equal(unchanged.at(-1).clicked,undefined);
 const changed=wizard(2,'Second step','Next');
 assert.equal(run(changed,job).phase,'onboard3');assert.equal(changed.at(-1).clicked,true);
});
test('259: Step counter and wizard heading are optional; Continue works',()=>{
 const s=[node('h1','An entirely different setup screen'),node('button','Continue')];
 const state={phase:'onboard1',name:'Open Horizon',created:true};
 const next=run(s,state);
 assert.equal(next.phase,'onboard2');assert.equal(s[1].clicked,true);
 assert.equal(next.done,undefined);
});
test('259: Skip is preferred at third step when both Skip and Next are offered',()=>{
 const skip=node('button','Skip');const next=node('button','Next');
 const result=run([node('h2','Optional setup'),skip,next],{phase:'onboard3',name:'Open Horizon',created:true});
 assert.equal(result.phase,'onboard4');assert.equal(skip.clicked,true);assert.equal(next.clicked,undefined);
});
test('267: Done click waits for updated Page; disabled Done cannot complete',()=>{
 const final=wizard(5,'Notifications setup','Done');
 const ready=run(final,{phase:'onboard5',name:'Open Horizon'});
 assert.equal(ready.phase,'press-done');assert.equal(final.at(-1).clicked,undefined);
 const result=run(final,{...ready,name:'Open Horizon'});
 assert.equal(result.done,undefined);assert.equal(result.doneClicked,true);assert.equal(final.at(-1).clicked,true);
 const same=run(wizard(5,'Notifications setup','Done'),{...result,name:'Open Horizon'});
 assert.equal(same.done,undefined);
 const updated=run(managed('Open Horizon'),{...result,name:'Open Horizon'},'/profile.php');
 assert.equal(updated.done,true);
 const disabled=wizard(5,'Notifications setup','Done',{'aria-disabled':'true'});
 assert.equal(run(disabled,{phase:'press-done',name:'Open Horizon'}).done,undefined);
 assert.equal(disabled.at(-1).clicked,undefined);
});
test('259: creation form, loading screen and Facebook errors are not success',()=>{
 const form=[node('input','',{'placeholder':'Page name'}),node('button','Create Page')];
 assert.equal(run(form,{phase:'creating',name:'Open Horizon'}).created,undefined);
 assert.equal(run([],{phase:'creating',name:'Open Horizon'}).created,undefined);
 assert.equal(run([node('div','Unable to create Page',{role:'alert'})],{phase:'creating',name:'Open Horizon'}).stop,true);
 assert.equal(run([node('h1','Something went wrong')],{phase:'creating',name:'Open Horizon'}).stop,true);
});
test('259: returning to the creation form resets transition confirmation',()=>{
 const s=[node('h1','New wizard'),node('button','Next')];
 assert.equal(run(s,{phase:'creating',name:'Open Horizon'}).phase,'transition-check');
 assert.equal(run([node('button','Create Page')],{phase:'transition-check',name:'Open Horizon'}).phase,'creating');
});
test('259: unknown new screen is created but requires onboarding completion',()=>{
 const s=[node('h1','Unknown new setup screen')];
 const transition=run(s,{phase:'transition-check',name:'Open Horizon'});
 assert.equal(transition.phase,'onboard1');assert.equal(transition.created,undefined);assert.equal(transition.done,undefined);
 assert.equal(run(s,{phase:'onboard1',name:'Open Horizon',created:true}).done,undefined);
});
test('267: Manage Page without Done does not falsely mark an FP as successfully completed',()=>{
 const s=managed('Open Horizon');
 const first=run(s,{phase:'creating',name:'Open Horizon'},'/profile.php');
 assert.equal(first.phase,'transition-check');
 const second=run(s,{phase:'transition-check',name:'Open Horizon'},'/profile.php');
 assert.equal(second.done,undefined);assert.equal(second.created,undefined);
});
test('267: runner persists created name only AFTER Done and page change',async()=>{
 const events=[];
 const runner=new FPRunner({randomIndex:()=>0,emit:()=>{},open:()=> 'tab',isCurrent:()=>true,
  contents:()=>({isLoading:()=>false,executeJavaScript:async script=>{
   const phase=script.match(/"phase":"([a-z0-9-]+)"/)?.[1];
   events.push(phase);
   if(phase==='creating')return {phase:'transition-check',message:'Next screen'};
   if(phase==='transition-check')return {phase:'onboard1',transitioned:true,message:'Continue onboarding'};
   if(phase==='onboard1')return {phase:'onboard2',lastScreen:'old-screen',message:'Next clicked'};
   if(phase==='onboard2')return {phase:'done-pending',doneClicked:true,doneScreen:'old-wizard',donePath:'/pages/creation',message:'Done clicked'};
   if(phase==='done-pending')return {done:true,created:true,message:'Page updated'};
   throw Error('Unexpected '+phase);
  }}),created:(id,name)=>events.push('saved '+name)});
 runner.start('p');const job=runner.jobs.get('p');clearTimeout(job.timer);job.phase='creating';
 for(let i=0;i<4;i++){await runner.tick(job);clearTimeout(job.timer);}
 assert.equal(job.created,false);assert.equal(runner.running(),true);
 assert.equal(job.phase,'done-pending');assert.equal(job.doneClicked,true);
 assert.equal(runner.status('p').success,undefined);
 await runner.tick(job);
 assert.equal(runner.running(),false);assert.equal(runner.status('p').success,true);
 assert.deepEqual(events,['creating','transition-check','onboard1','onboard2','done-pending','saved Open Horizo']);
});
test('259: navigation interrupted Create Page response is not resubmitted',async()=>{
 const phases=[];
 const runner=new FPRunner({randomIndex:()=>0,emit:()=>{},open:()=> 'tab',isCurrent:()=>true,
  contents:()=>({isLoading:()=>false,executeJavaScript:async script=>{
   const phase=script.match(/"phase":"([a-z0-9-]+)"/)?.[1];phases.push(phase);
   if(phase==='submit')throw Error('navigation interrupted script');
   if(phase==='creating')return {phase:'transition-check',message:'Loading'};
   if(phase==='transition-check')return {phase:'onboard1',created:true,message:'Continue onboarding'};
   return {message:'Waiting'};
  }})});
 runner.start('p');const job=runner.jobs.get('p');clearTimeout(job.timer);job.phase='submit';
 for(let i=0;i<3;i++){await runner.tick(job);clearTimeout(job.timer);}
 assert.deepEqual(phases,['submit','creating','transition-check']);
 assert.equal(job.phase,'onboard1');assert.equal(runner.running(),true);
 runner.stop('p','Stopped');
});
