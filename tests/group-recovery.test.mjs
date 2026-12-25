import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {AU_CITIES,geoFields,memberCount,rankGroups,groupURL} from '../src/geo-data.mjs';
import {geoScript} from '../src/geo-dom.mjs';
import {geoDiagnosticsScript} from '../src/geo-diagnostics.mjs';
import {GeoRunner} from '../src/geo-runner.mjs';

const city=AU_CITIES.find(c=>c.name==='Sydney');
function screen(html,path='/example/directory_personal_details'){
 const {document,window}=parseHTML('<html><body><main>'+html+'</main></body></html>');
 const clicks=[];
 let pos=0;const hitMap=new Map();
 for(const el of document.querySelectorAll('*')){const y=20+(pos++)*12;el.getBoundingClientRect=()=>({left:10,right:30,top:y,bottom:y+10});hitMap.set(y+5,el);el.getClientRects=()=>el.hasAttribute('hidden')?[]:[1];el.scrollIntoView=()=>{};el.focus=()=>{};el.addEventListener('click',()=>{if(el.id)clicks.push(el.id);});}
 document.elementFromPoint=(_x,y)=>hitMap.get(y)||null;
 const context={document,location:new URL(path,'https://www.facebook.com'),getComputedStyle:()=>({visibility:'visible'}),HTMLInputElement:window.HTMLInputElement,Event:window.Event,URL,URLSearchParams,window:{scrollBy(){},scrollTo(){},innerHeight:10000,innerWidth:10000}};
 return {clicks,document,context,run:(phase,extra={})=>{const result=vm.runInNewContext(geoScript({phase,city,owner:'example',...extra}),context);if(result.pointer)document.elementFromPoint(result.pointer.x,result.pointer.y)?.click();return result;}};
}
const extra={groupUrl:'https://www.facebook.com/groups/123/',query:'Sydney'};
test('unexpected group returns to search without counting its Joined status',()=>{
 const s=screen('<button>Joined</button>','/groups/456');
 assert.equal(s.run('group-confirm',extra).returnSearch,true);
 assert.equal(s.run('group-confirm',extra).groupResult,undefined);
 assert.equal(s.run('group-skip',extra).skipped,true);
});
test('expected group confirms Joined or pending after navigation',()=>{
 for(const [label,status] of [['Joined','joined'],['Cancel request','pending']]){
  assert.equal(screen('<button>'+label+'</button>','/groups/123').run('group-confirm',extra).groupResult,status);
 }
});
test('Join is clicked once, confirmation polls do not click again',()=>{
 const s=screen('<article><a href="/groups/123/">Sydney group</a><button id="join">Join</button></article>','/search/groups/?q=Sydney');
 assert.equal(s.run('group-card',extra).phase,'group-confirm');
 s.run('group-confirm',extra);s.run('group-confirm',extra);
 assert.deepEqual(s.clicks,['join']);
});
test('runner returns to saved search, keeps queue and bounds repeated recovery',async t=>{
 const loads=[],events=[];let result={returnSearch:true,message:'return'};
 const wc={getURL:()=> 'https://www.facebook.com/groups/456/',loadURL:u=>loads.push(u),executeJavaScript:async()=>result,getZoomFactor:()=>1,focus(){},sendInputEvent:e=>events.push(e)};
 const r=new GeoRunner({emit(){},open:()=> 'tab',contents:()=>wc,isCurrent:()=>true});
 r.start({profileId:'p',country:'AU',cityGroups:2,countryGroups:0});const j=r.jobs.get('p');clearTimeout(j.timer);t.after(()=>r.stop('p','done'));
 Object.assign(j,{phase:'group-confirm',groupUrl:extra.groupUrl,queue:[{url:'https://www.facebook.com/groups/789/',name:'Next'}]});
 const tick=async()=>{clearTimeout(j.timer);await r.tick(j);clearTimeout(j.timer);};
 await tick();assert.equal(j.phase,'group-rewind');assert.equal(j.groupUrl,extra.groupUrl);assert.equal(j.queue.length,1);assert.equal(j.results.length,0);assert.match(loads[0],/search\/groups/);
 await tick();await tick();assert.equal(loads.length,2);assert.equal(j.paused,true);
});
test('runner sends one native group click without a second DOM click',async t=>{
 const events=[],scripts=[];
 const wc={getURL:()=> 'https://www.facebook.com/search/groups/?q=Sydney',executeJavaScript:async script=>{scripts.push(script);return {pointer:{x:20,y:30},phase:'group-confirm'};},getZoomFactor:()=>1,focus(){},sendInputEvent:e=>events.push(e)};
 const r=new GeoRunner({emit(){},open:()=> 'tab',contents:()=>wc,isCurrent:()=>true});
 r.start({profileId:'p',country:'AU',cityGroups:1,countryGroups:0});const j=r.jobs.get('p');clearTimeout(j.timer);t.after(()=>r.stop('p','done'));j.phase='group-card';
 await r.tick(j);clearTimeout(j.timer);assert.equal(scripts.length,1);assert.equal(events.filter(e=>e.type==='mouseUp').length,1);assert.equal(j.phase,'group-confirm');
});
