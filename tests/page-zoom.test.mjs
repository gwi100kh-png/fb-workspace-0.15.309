import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
import {pageZoomFactor,interfaceZoomFactor,pageViewBounds} from '../src/page-zoom.mjs';
import {fitZoom,validConfig} from '../src/policy.mjs';
import {parseConfig,repairConfig} from '../src/config-recovery.mjs';
import {SetupRunner} from '../src/setup-runner.mjs';
import {GeoRunner} from '../src/geo-runner.mjs';
const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
const id='12345678-1234-1234-1234-123456789abc';
const base={version:1,profiles:[{id,name:'Example'}],active:id};
test('page zoom fits width only and large adds 30 percent, regardless of height',()=>{
 for(const [w,h] of [[390,220],[800,600],[1070,560],[1440,900],[2200,1400]]){
  assert.equal(pageZoomFactor(w,h),fitZoom(w,900));assert.equal(pageZoomFactor(w,h,'large'),fitZoom(w,900)*1.3);
 }
 assert.equal(pageZoomFactor(393,600,'normal',true),1);assert.equal(pageZoomFactor(393,600,'large',true),1.3);
});
test('mode survives normal load and repair, legacy config defaults, invalid mode rejected',()=>{
 for(const mode of ['normal','large']){
  const data={...base,pageZoomMode:mode};assert.equal(validConfig(data),true);
  assert.equal(parseConfig(Buffer.from(JSON.stringify(data)),validConfig).pageZoomMode,mode);
  assert.equal(repairConfig(Buffer.from(JSON.stringify(data))).pageZoomMode,mode);
 }
 assert.equal(validConfig(base),true);assert.equal(validConfig({...base,pageZoomMode:'200%'}),false);
});
test('native bounds reserve scaled sidebar and header, including narrow windows',()=>{
 for(const mode of ['normal','large'])for(const [w,h] of [[640,480],[1320,860],[1920,1080]]){
  const z=interfaceZoomFactor(mode),b=pageViewBounds(w,h,200,mode);
  assert.equal(b.x,250*z);assert.equal(b.y,200*z);
  assert.equal(b.x+b.width,w);assert.equal(b.y+b.height,h);
 }
 assert.deepEqual(pageViewBounds(200,100,300,'large'),{x:200,y:100,width:0,height:0});
});
test('shell and all pages scale together; native view waits for header measurement',async()=>{
 const calls=[],bounds=[],visible=[];let shellZoom=1,size=[1320,860],headerHeight=200;
 const make=id=>({setBounds:b=>bounds.push(b),setVisible:v=>visible.push([id,v]),webContents:{setZoomFactor:z=>calls.push([id,z])}});
 const views=new Map([['a',make('a')],['b',make('b')]]),config={pageZoomMode:'large'};
 const js=transformSync(source.slice(source.indexOf('let chromeHeight=300;'),source.indexOf('function secure(')),{loader:'ts'}).code;
 const win={isDestroyed:()=>false,getContentSize:()=>size,webContents:{getZoomFactor:()=>shellZoom,setZoomFactor:z=>{shellZoom=z;},executeJavaScript:async()=>headerHeight}};
 const layout=new Function('win','views','mobileTabs','activeTab','applyMobile','editorOpen','config','pageZoomFactor','interfaceZoomFactor','pageViewBounds',js+';return layout;')(win,views,new Set(),()=> 'a',()=>{},false,config,pageZoomFactor,interfaceZoomFactor,pageViewBounds);
 layout();assert.equal(shellZoom,1.3);assert.ok(visible.every(c=>!c[1]));
 await new Promise(r=>setImmediate(r));
 assert.deepEqual(bounds.at(-1),{x:325,y:260,width:995,height:600});
 assert.deepEqual(visible.slice(-2),[['a',true],['b',false]]);
 assert.equal(calls.at(-1)[1],pageZoomFactor(995,600,'large'));
 const zoomBefore=calls.at(-1)[1];
 for(const height of [68,332,200]){headerHeight=height;layout();await new Promise(r=>setImmediate(r));assert.equal(calls.at(-1)[1],zoomBefore);assert.equal(bounds.at(-1).y,Math.ceil(height*1.3));assert.equal(bounds.at(-1).height,860-Math.ceil(height*1.3));}
 views.set('c',make('c'));calls.length=0;layout();assert.equal(calls.length,3);
 config.pageZoomMode='normal';layout();await new Promise(r=>setImmediate(r));
 assert.equal(shellZoom,1);assert.deepEqual(bounds.at(-1),{x:250,y:200,width:1070,height:660});
 size=[640,480];layout();assert.ok(visible.slice(-3).every(c=>!c[1]));
 await new Promise(r=>setImmediate(r));assert.deepEqual(bounds.at(-1),{x:250,y:200,width:390,height:280});
});
test('mode change persists but is blocked during every automation type',()=>{
 const part=source.slice(source.indexOf(" if(action==='page-zoom')"),source.indexOf(" if(action==='editor-open')"));
 const execute=new Function('action','text','setupRunner','geoRunner','nameJobs','config','save','layout','emit','fpRunner','proRunner','bmRunner',part);
 const config={},setup={snapshot:()=>({running:false})},geo={jobs:new Map()},names=new Map();let saved=0,laidOut=0;const fp={running:()=>false},pro={running:()=>false};
 const run=mode=>execute('page-zoom',mode,setup,geo,names,config,()=>saved++,()=>laidOut++,()=>{},fp,pro,{running:()=>false});
 run('large');assert.equal(config.pageZoomMode,'large');assert.equal(saved,1);assert.equal(laidOut,1);
 setup.snapshot=()=>({running:true});assert.throws(()=>run('normal'));
 setup.snapshot=()=>({running:false});geo.jobs.set('g',{});assert.throws(()=>run('normal'));
 geo.jobs.clear();names.set('n',{});assert.throws(()=>run('normal'));
 names.clear();fp.running=()=>true;assert.throws(()=>run('normal'));fp.running=()=>false;pro.running=()=>true;assert.throws(()=>run('normal'));pro.running=()=>false;assert.throws(()=>run('invalid'));assert.equal(saved,1);assert.equal(config.pageZoomMode,'large');
});
for(const mode of ['normal','large']){
 test(`setup pointer conversion in ${mode} mode: CDP and Electron fallback`,async()=>{
  const zoom=pageZoomFactor(1070,560,mode),events=[];
  const wc={focus(){},getZoomFactor:()=>zoom,sendInputEvent:e=>events.push(e),debugger:{isAttached:()=>true,sendCommand:async(m,e)=>events.push(e)}};
  const r=new SetupRunner({emit(){}});await r.clickAt(wc,120,180);
  assert.deepEqual(events.map(e=>[e.x,e.y]),[[120,180],[120,180],[120,180]]);
  events.length=0;wc.debugger.isAttached=()=>false;wc.debugger.attach=()=>{throw Error('unavailable');};await r.clickAt(wc,120,180);
  assert.ok(events.every(e=>e.x===Math.round(120*zoom)&&e.y===Math.round(180*zoom)));
 });
 test(`geo pointer conversion in ${mode} mode`,async()=>{
  const zoom=pageZoomFactor(1070,560,mode),events=[];
  const wc={getURL:()=> 'https://www.facebook.com/me',getZoomFactor:()=>zoom,focus(){},sendInputEvent:e=>events.push(e),executeJavaScript:async s=>s.startsWith('document.elementFromPoint')?null:{pointer:{x:150,y:210}}};
  const r=new GeoRunner({contents:()=>wc,isCurrent:()=>true,emit(){},minimized:()=>false});r.schedule=()=>{};
  const job={profileId:'p',phase:'current-save',city:{name:'City'},until:Date.now()+10000,phaseUntil:Date.now()+10000,results:[]};r.jobs.set('p',job);
  await r.tick(job);assert.equal(events.length,3);assert.ok(events.every(e=>e.x===Math.round(150*zoom)&&e.y===Math.round(210*zoom)));
 });
}
