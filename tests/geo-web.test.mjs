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
const markup='<section><h3>Location</h3><div tabindex="0" id="current">Current city or town</div></section><section><h3>Hometown</h3><div tabindex="0" id="home">Hometown</div></section><section><h3>Birthday</h3><button id="birthday">Edit</button></section>';
for(const host of ['web.facebook.com','www.facebook.com','facebook.com'])test(host+': numeric Personal details opens both rows, never birthday',()=>{
 const s=screen(markup,'https://'+host+'/profile.php?id=123&sk=directory_personal_details');
 assert.equal(s.run('details-wait',{owner:'123'}).phase,'current-open');
 assert.equal(s.run('current-open',{owner:'123'}).phase,'current-type');assert.equal(s.run('hometown-open',{owner:'123'}).phase,'hometown-type');assert.deepEqual(s.clicks,['current','home']);
 assert.equal(vm.runInNewContext(geoDiagnosticsScript(),s.context).screen,'personal-details');
});
test('web profile recognises own profile and real About / Personal details tabs',()=>{
 const own=screen('<button>Edit profile</button><a>Friends</a>','https://web.facebook.com/profile.php?id=123');assert.equal(own.run('owner').owner,'123');
 const s=screen('<div role="tab" id="details">Personal details</div>','https://web.facebook.com/profile.php?id=123&sk=about');assert.equal(s.run('details-about',{owner:'123'}).phase,'details-wait');assert.deepEqual(s.clicks,['details']);
});
test('web editor types into labelled city field rather than search',()=>{
 const s=screen('<div role="banner"><input id="search"/></div><section><h3>Location</h3><input id="city" placeholder="Current city or town"/><button>Save</button><button>Cancel</button></section>','https://web.facebook.com/profile.php?id=123&sk=directory_personal_details');
 assert.equal(s.run('current-type',{owner:'123'}).phase,'current-choose');assert.equal(s.document.getElementById('city').value,'Sydney');assert.equal(s.document.getElementById('search').value,'');
});
test('foreign hosts remain blocked and web group links normalize',()=>{
 const s=screen(markup,'https://web.facebook.com.evil.test/profile.php?id=123');assert.equal(s.run('current-open').stop,true);
 assert.equal(groupURL('https://web.facebook.com/groups/123/'),'https://www.facebook.com/groups/123/');assert.equal(groupURL('https://web.facebook.com.evil.test/groups/123/'),null);
});
test('continue after help recognizes manually opened city editor on web host',async()=>{
 const s=screen('<section><h3>Location</h3><input placeholder="Current city or town"/><button>Save</button><button>Cancel</button></section>','https://web.facebook.com/profile.php?id=123&sk=directory_personal_details');
 const runner=new GeoRunner({emit(){},contents:()=>({getURL:()=>s.context.location.href,executeJavaScript:async()=>s.run('current-open',{owner:'123'})}),isCurrent:()=>true});
 const job={profileId:'p',city,phase:'current-choose',owner:'123',paused:true,pausedAt:Date.now(),until:Date.now()+60000,phaseUntil:Date.now()+60000,results:[]};runner.jobs.set('p',job);
 runner.continue('p');clearTimeout(job.timer);await runner.tick(job);clearTimeout(job.timer);assert.equal(job.phase,'current-type');assert.equal(job.paused,false);runner.stop('p','done');
});
