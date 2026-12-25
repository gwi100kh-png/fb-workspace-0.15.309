import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fpStep} from '../src/fp-dom.mjs';
import {FPRunner,FP_CREATE_TRANSITION_TIMEOUT_MS,FP_CREATE_SETTLE_MS} from '../src/fp-runner.mjs';

const element=(tag,value,attrs={})=>({
 tagName:tag.toUpperCase(),textContent:value,attrs,
 getAttribute(k){return this.attrs[k]??null;},
 getClientRects(){return [1];},closest(){return null;},querySelectorAll(){return [];},
 click(){this.clicked=(this.clicked||0)+1;},
});
function probe(nodes,phase){
 const prev={document:globalThis.document,location:globalThis.location,getComputedStyle:globalThis.getComputedStyle};
 globalThis.document={body:{textContent:nodes.map(n=>n.textContent).join(' ')},
  querySelectorAll:selectors=>nodes.filter(n=>selectors.split(',').some(s=>s.trim()===n.tagName.toLowerCase())),
  getElementById:()=>null};
 globalThis.location={protocol:'https:',hostname:'www.facebook.com',pathname:'/pages/creation/'};
 globalThis.getComputedStyle=()=>({display:'block',visibility:'visible'});
 try{return fpStep({phase,name:'Daylight Diarie'},()=>{});}finally{Object.assign(globalThis,prev);}
}
function stageOne(){return [
 element('span','Step 1 of 5'),
 element('h1','Finish setting up your Page'),
 element('p',"Success! You've created Daylight Diarie."),
 element('button','Next'),
];}

test('272: visible Step 1 / Next after Create Page is recognized and Next is clicked, not skipped',()=>{
 const screen=stageOne();
 const first=probe(screen,'creating');
 assert.equal(first.phase,'transition-check');
 assert.equal(first.stop,undefined);
 const second=probe(screen,'transition-check');
 assert.equal(second.phase,'onboard1');
 assert.equal(second.transitioned,true);
 assert.equal(second.created,undefined,'creation is not counted until Done and navigation');
 const third=probe(screen,second.phase);
 assert.equal(third.phase,'onboard2');
 assert.equal(screen.at(-1).clicked,1);
});

test('272: stale Create Page button elsewhere in DOM cannot mask a visible setup wizard',()=>{
 const screen=[...stageOne(),element('button','Create Page')];
 assert.equal(probe(screen,'creating').phase,'transition-check');
 assert.equal(probe(screen,'transition-check').phase,'onboard1');
 assert.equal(probe(screen,'onboard1').phase,'onboard2');
 assert.equal(screen[3].clicked,1);
 assert.equal(screen[4].clicked,undefined);
});

test('272: 5-second watchdog rechecks real wizard and resumes setup instead of false Не создано',async()=>{
 const nodes=stageOne();
 const seen=[];
 const runner=new FPRunner({randomIndex:()=>0,emit(){},open:()=> 'tab',isCurrent:()=>true,
  contents:()=>({isLoading:()=>false,executeJavaScript:async script=>{
   const phase=script.match(/"phase":"([a-z0-9-]+)"/)?.[1];seen.push(phase);
   return probe(nodes,phase);
  }})});
 runner.start('p');
 const job=runner.jobs.get('p');clearTimeout(job.timer);
 job.phase='creating';job.createSubmittedAt=Date.now()-FP_CREATE_TRANSITION_TIMEOUT_MS-FP_CREATE_SETTLE_MS-100;
 await runner.createDeadline(job);clearTimeout(job.createTimer);
 assert.equal(job.phase,'transition-check');
 assert.equal(runner.running(),true);
 await runner.createDeadline(job);clearTimeout(job.createTimer);
 assert.equal(job.phase,'onboard1');
 assert.equal(job.transitioned,true);
 assert.equal(job.created,false);
 await runner.tick(job);clearTimeout(job.timer);
 assert.equal(job.phase,'onboard2');
 assert.equal(nodes.at(-1).clicked,1);
 assert.deepEqual(seen,['creating','transition-check','onboard1']);
 runner.stop('p','Stopped after fixture');
});

test('272: timer waits for an in-flight Electron inspection rather than claiming FP failed',async()=>{
 const runner=new FPRunner({randomIndex:()=>0,emit(){},open:()=> 'tab',isCurrent:()=>true,
  contents:()=>({isLoading:()=>false,executeJavaScript:async()=>{throw Error('must not inspect while click pending');}})});
 runner.start('p');const job=runner.jobs.get('p');clearTimeout(job.timer);
 job.phase='creating';job.createPending=true;
 job.createSubmittedAt=Date.now()-FP_CREATE_TRANSITION_TIMEOUT_MS-300;
 await runner.createDeadline(job);clearTimeout(job.createTimer);
 assert.equal(runner.running(),true);
 assert.equal(runner.status('p').skipFarmAction,undefined);
 runner.stop('p','Stopped after fixture');
});
