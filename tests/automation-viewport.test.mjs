import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
import {revealTarget} from '../src/automation-viewport.mjs';
function scene(rect,clip){let calls=[];const body={};const parent=clip?{parentElement:body,getBoundingClientRect:()=>clip}:body;const el={parentElement:parent,getBoundingClientRect:()=>rect,scrollIntoView:options=>calls.push(options)};const ctx=vm.createContext({element:el,document:{body},innerWidth:1000,innerHeight:700,getComputedStyle:()=>({overflow:'auto'})});return {calls,run:()=>vm.runInContext(`(${revealTarget.toString()})(element)`,ctx)};}
test('visible buttons stay in place across repeated polls',()=>{const s=scene({left:400,top:500,width:100,height:40});s.run();s.run();assert.equal(s.calls.length,0);});
test('offscreen target is revealed with nearest once, not recentered each poll',()=>{const s=scene({left:400,top:900,width:100,height:40});s.run();s.run();s.run();assert.equal(s.calls.length,1);assert.equal(s.calls[0].block,'nearest');});
test('clipped modal target is revealed even within window bounds',()=>{const s=scene({left:400,top:500,width:100,height:40},{left:300,top:200,width:400,height:200});s.run();assert.equal(s.calls.length,1);});
test('status changes of same height do not relayout or hide native view',()=>{
 const source=readFileSync(new URL('../src/ui.tsx',import.meta.url),'utf8');const body=source.match(/const fit=\(\)=>\{(.*?)\};fit\(\);/s)[1];let height=200,value='',commands=0;
 const document={querySelector:()=>({getBoundingClientRect:()=>({height})}),documentElement:{style:{getPropertyValue:()=>value,setProperty:(k,v)=>{value=v;}}}};
 const window={workspace:{command:()=>{commands++;return Promise.resolve();}}};
 const fit=new Function('document','window',body);fit(document,window);fit(document,window);fit(document,window);assert.equal(commands,1);height=230;fit(document,window);assert.equal(commands,2);
});
