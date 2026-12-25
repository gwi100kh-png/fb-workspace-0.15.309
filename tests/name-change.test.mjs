import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {nameFields,nameScript} from '../src/name-change.mjs';

function fixture(){
 class Input{
  constructor(label,value=''){this.attrs={'aria-label':label};this.type='text';this.value=value;this.events=[];}
  get value(){return this._value;}set value(value){this._value=value;}
  getAttribute(key){return this.attrs[key]||null;}getClientRects(){return [1];}
  dispatchEvent(e){this.events.push(e.type);}
 }
 const el=(value)=>({textContent:value,innerText:value,attrs:{},getAttribute(key){return this.attrs[key]||null;},getClientRects(){return [1];},click(){this.clicked=(this.clicked||0)+1;}});
 const first=new Input('First name','Old'),last=new Input('Last name','Name'),middle=new Input('Middle name','Preserved');
 const name=el('Name'),review=el('Review change'),save=el('Save changes'),facebook=el('Facebook');
 let nodes=[facebook,name],inputs=[],buttons=[name],password=false,checkbox=false,radio=[];
 const root={querySelectorAll(selector){if(selector==='*')return nodes;if(selector==='input')return inputs;if(selector==='button,[role="button"],a')return buttons;if(selector==='input[type="password"]')return password?[new Input('Password')]:[];if(selector==='input[type="checkbox"],[role="checkbox"]')return checkbox?[el('Sync')]:[];if(selector==='[role="radio"],input[type="radio"]')return radio;return [];}};
 const location={protocol:'https:',hostname:'accountscenter.facebook.com',pathname:'/profiles/123/'};
 const context={location,document:{body:root,querySelectorAll:()=>[],querySelector:()=>root,getElementById:()=>null},getComputedStyle:()=>({visibility:'visible'}),HTMLInputElement:Input,Event:class{constructor(type){this.type=type;}}};
 const run=job=>vm.runInNewContext(nameScript(job),context);
 return {run,first,last,middle,name,review,save,location,form(){inputs=[first,middle,last];nodes=inputs;buttons=[review];},confirmation(full){inputs=[];nodes=[el(full)];buttons=[save];},password(){password=true;},checkbox(){checkbox=true;}};
}
test('name automation scopes origin and identity, fills fields, preserves middle name and saves once',()=>{
 const f=fixture(),job={first:'New',last:'Person',phase:'open'};
 Object.assign(job,f.run(job));assert.equal(job.target,'123');
 Object.assign(job,f.run(job));assert.equal(f.name.clicked,1);assert.equal(job.phase,'form');
 f.form();Object.assign(job,f.run(job));Object.assign(job,f.run(job));
 assert.equal(f.first.value,'New');assert.equal(f.last.value,'Person');assert.equal(f.middle.value,'Preserved');assert.equal(job.full,'New Preserved Person');
 Object.assign(job,f.run(job));assert.equal(f.review.clicked,1);assert.equal(job.phase,'review');
 f.confirmation(job.full);const result=f.run(job);assert.equal(result.stop,true);assert.equal(f.save.clicked,1);assert.match(result.message,/Проверь результат/);
 f.location.pathname='/profiles/999/';assert.equal(f.run(job).stop,true);
 f.location.hostname='accountscenter.facebook.com.evil.example';assert.equal(f.run({...job,target:undefined}).stop,true);
});
test('password, cross-profile sync and unexpected name never get saved automatically',()=>{
 for(const kind of ['password','checkbox','different']){
  const f=fixture();f.confirmation(kind==='different'?'Other Person':'New Person');
  if(kind!=='different')f[kind]();
  f.run({first:'New',last:'Person',full:'New Person',phase:'review',target:'123'});
  assert.equal(f.save.clicked,undefined);
 }
 assert.throws(()=>nameFields({profileId:'x',first:'',last:'Person'}));
 assert.deepEqual(nameFields({profileId:'x',first:' New ',last:' Person '}),{profileId:'x',first:'New',last:'Person'});
});
