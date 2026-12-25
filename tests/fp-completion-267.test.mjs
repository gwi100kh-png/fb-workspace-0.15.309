import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fpStep} from '../src/fp-dom.mjs';
import {FPRunner} from '../src/fp-runner.mjs';
import {createFarmRun,farmReportRows,mergeFarmActionResults} from '../src/farm-run-summary.mjs';

const node=(tag,value,attrs={})=>({
 tagName:tag.toUpperCase(),textContent:value,attrs,disabled:!!attrs.disabled,
 getAttribute(k){return this.attrs[k]??null;},getClientRects(){return [1]},
 closest(){return null},querySelectorAll(){return []},
 matches(selectors){return selectors.split(',').some(s=>s.trim()===tag)},
 click(){this.clicked=(this.clicked||0)+1;}
});
function screen(nodes,phase,path='/pages/creation/',extra={}){
 const old={document:globalThis.document,location:globalThis.location,getComputedStyle:globalThis.getComputedStyle};
 globalThis.document={body:{textContent:nodes.map(n=>n.textContent).join(' ')},
  querySelectorAll:selectors=>nodes.filter(n=>selectors.split(',').some(part=>{
   part=part.trim();return part===n.tagName.toLowerCase()||(part==='[role="heading"]'&&n.attrs.role==='heading')||(part==='[role="button"]'&&n.attrs.role==='button');
  })),getElementById:()=>null};
 globalThis.location={protocol:'https:',hostname:'www.facebook.com',pathname:path};
 globalThis.getComputedStyle=()=>({display:'block',visibility:'visible'});
 try{return fpStep({name:'Open Horizo',phase,...extra},()=>{});}finally{Object.assign(globalThis,old)}
}
const wizard=(stage,action)=>[node('span',`Step ${stage} of 5`),node('h1',`Wizard step ${stage}`),node('button',action)];
const ready=[node('h1','Page setup complete'),node('main','Ready for posting')];

// A clicked Done alone is not confirmation: the page must subsequently change.
test('267: final Done is clicked, but report remains unconfirmed on unchanged wizard',()=>{
 const step=wizard(5,'Done');
 const found=screen(step,'onboard5');
 assert.equal(found.phase,'press-done');assert.equal(found.created,undefined);
 const clicked=screen(step,'press-done','/pages/creation/',found);
 assert.equal(clicked.phase,'done-pending');assert.equal(clicked.doneClicked,true);
 assert.equal(step[2].clicked,1);
 const unchanged=screen(wizard(5,'Done'),'done-pending','/pages/creation/',clicked);
 assert.equal(unchanged.done,undefined);
 const loading=screen([],'done-pending','/profile.php',clicked);
 assert.equal(loading.done,undefined,'empty navigation shell is not a success');
});

test('267: changed Page after Done is confirmed and yields only Создано',()=>{
 const readyToPress=screen(wizard(5,'Done'),'onboard5');
 const clicked=screen(wizard(5,'Done'),'press-done','/pages/creation/',readyToPress);
 const first=screen(ready,'done-pending','/profile.php',clicked);
 assert.equal(first.phase,'done-confirm');assert.equal(first.done,undefined);
 const second=screen(ready,'done-confirm','/profile.php',{...clicked,...first});
 assert.equal(second.done,true);assert.equal(second.created,true);
 const run=mergeFarmActionResults(createFarmRun('aaaaaaaa-1111-2222-3333-444444444444',['p'],['fp']),
  [{profileId:'p',kind:'fp',status:'success',created:true,updatedAt:10}]);
 assert.equal(farmReportRows(run,[{id:'p',name:'SET 764'}])[0].cells.fp.value,'Создано');
});

test('267: after lost Next response, actual wizard stage chooses the correct action',()=>{
 const live=wizard(3,'Skip');
 const result=screen(live,'onboard1');
 assert.equal(result.phase,'onboard4');
 assert.equal(live[2].clicked,1);
});

test('267: after Create Page no changed screen, report says Не создано',()=>{
 const form=[node('button','Create Page')];
 const result=screen(form,'creating');
 assert.equal(result.phase,undefined);assert.equal(result.created,undefined);
 const run=mergeFarmActionResults(createFarmRun('aaaaaaaa-1111-2222-3333-444444444444',['p'],['fp']),
  [{profileId:'p',kind:'fp',status:'error',created:false,message:'FP не создано: нет перехода',updatedAt:10}]);
 assert.equal(farmReportRows(run,[{id:'p',name:'SET 764'}])[0].cells.fp.value,'Не создано');
});

test('267: Electron loses Done response, runner observes updated page without clicking Done twice',async()=>{
 const phases=[];const saved=[];
 const runner=new FPRunner({randomIndex:()=>0,emit(){},open:()=> 'tab',isCurrent:()=>true,
  contents:()=>({isLoading:()=>false,executeJavaScript:async script=>{
   const phase=script.match(/"phase":"([a-z0-9-]+)"/)?.[1];phases.push(phase);
   if(phase==='press-done')throw new Error('navigation cancelled JavaScript response');
   if(phase==='done-pending')return {done:true,created:true,message:'Page updated after Done'};
   throw Error('Unexpected '+phase);
  }}),created:(id,name)=>saved.push(name)});
 runner.start('p');const job=runner.jobs.get('p');clearTimeout(job.timer);
 job.phase='press-done';job.doneScreen='wizard-5';job.donePath='/pages/creation/';
 await runner.tick(job);clearTimeout(job.timer);
 assert.equal(job.phase,'done-pending');assert.equal(job.doneClicked,true);assert.equal(saved.length,0);
 await runner.tick(job);clearTimeout(job.timer);
 assert.deepEqual(phases,['press-done','done-pending']);
 assert.deepEqual(saved,['Open Horizo']);
 assert.equal(runner.status('p').success,true);
});
