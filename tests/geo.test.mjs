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
const fields=(content,hometown='<button>Hometown</button>')=>`<section><h3>Location</h3>${content}</section><section><h3>Hometown</h3>${hometown}</section><section><h3>Birthday</h3><button id="birthday">Edit</button></section>`;
test('AU pool uses exactly ten urban areas; request validates bounded group counts',()=>{
 assert.equal(AU_CITIES.length,10);assert.equal(new Set(AU_CITIES.map(c=>c.name)).size,10);
 assert.ok(AU_CITIES.some(c=>c.name==='Central Coast'));assert.ok(!AU_CITIES.some(c=>c.name==='Hobart'));
 assert.throws(()=>geoFields({profileId:'p',country:'US',cityGroups:3,countryGroups:2}));
 for(const n of [-1,11,2.5,'2'])assert.throws(()=>geoFields({profileId:'p',country:'AU',cityGroups:n,countryGroups:2}));
 assert.equal(geoFields({profileId:'p',country:'AU',cityGroups:0,countryGroups:0}).cityGroups,0);
});
test('membership counts and geographic relevance determine ranking, duplicates and unsafe URLs excluded',()=>{
 assert.equal(memberCount('Public group · 12.5K members'),12500);assert.equal(memberCount('2,3 тыс. участников'),2300);assert.equal(memberCount('1,234 members'),1234);
 const items=[{url:'https://www.facebook.com/groups/a/',name:'Sydney community',description:'5K members'},{url:'https://www.facebook.com/groups/b/',name:'Sydney locals',description:'50K members'},{url:'https://www.facebook.com/groups/b/?ref=x',name:'Sydney locals',description:'50K members'},{url:'https://www.facebook.com/groups/c/',name:'London locals',description:'1M members'},{url:'https://evil.example/groups/d/',name:'Sydney',description:'2M members'}];
 assert.deepEqual(rankGroups(items,'city',city).map(g=>g.name),['Sydney locals','Sydney community']);
 assert.equal(rankGroups(items,'city',city,['https://www.facebook.com/groups/b/']).length,1);
 assert.equal(groupURL('https://www.facebook.com.evil.test/groups/1/'),null);assert.equal(groupURL('https://www.facebook.com/groups/feed/'),null);
});
test('owner locks own profile before navigating; other profile and login never mutate',()=>{
 const own=screen('<button>Edit profile</button><a>Friends</a>','/example/');const r=own.run('owner');assert.equal(r.owner,'example');assert.equal(r.phase,'details-open');assert.equal(r.navigate,undefined);
 const wrong=screen(fields('<button id="city">Current city or town</button>'),'/someone-else/directory_personal_details');assert.equal(wrong.run('current-open').stop,true);assert.deepEqual(wrong.clicks,[]);
 const login=screen('<input type="password"/><button id="save">Save</button>');assert.equal(login.run('current-open').stop,true);assert.deepEqual(login.clicks,[]);
});
test('screenshot layout opens Current city and Hometown, never birthday Edit',()=>{
 const s=screen(fields('<button id="current">Current city or town</button>','<button id="hometown">Hometown</button>'));
 assert.equal(s.run('current-open').phase,'current-type');assert.deepEqual(s.clicks,['current']);
 assert.equal(s.run('hometown-open').phase,'hometown-type');assert.deepEqual(s.clicks,['current','hometown']);
});
test('numeric profile uses actual About and Personal details tabs before opening editor',()=>{
 const s=screen('<a role="tab" id="about">About</a>','/profile.php?id=123');
 assert.equal(s.run('details-open',{owner:'123'}).phase,'details-about');assert.deepEqual(s.clicks,['about']);
 const details=screen('<a role="tab" id="details">Personal details</a>','/profile.php?id=123&sk=about');
 assert.equal(details.run('details-about',{owner:'123'}).phase,'details-wait');assert.deepEqual(details.clicks,['details']);
 details.run('details-wait',{owner:'123'});assert.deepEqual(details.clicks,['details']);
 const editor=screen(fields('<button>Current city or town</button>'),'/profile.php?id=123&sk=about_contact_and_basic_info');
 assert.equal(editor.run('details-wait',{owner:'123'}).phase,'current-open');
});
test('unlabelled city combobox uses Location section, never banner search; disabled Save does not block typing',()=>{
 const perth=AU_CITIES.find(c=>c.name==='Perth');
 for(const kind of ['current','hometown']){
  const form='<form><div><div><div><div><input id="city" role="combobox"/></div></div></div></div><div role="button" aria-label="Discard location changes"><span>Cancel</span></div><div role="button" id="save" aria-disabled="true" aria-label="Save location changes"><span>Save</span></div></form>';
  const markup=fields(kind==='current'?form:'<a>Perth, Western Australia</a>',kind==='hometown'?form:'<button>Hometown</button>').replace('<h3>Location</h3>','<div><h3>Location</h3><button>Public</button></div>').replace('<h3>Hometown</h3>','<div><h3>Hometown</h3><button>Public</button></div>');
  const s=screen('<div role="banner"><input id="search" role="combobox" aria-label="Search Facebook"/></div>'+markup);
  assert.equal(s.run(kind+'-type',{city:perth}).phase,kind+'-choose');assert.equal(s.document.getElementById('city').value,'Perth');assert.equal(s.document.getElementById('search').value,'');
  s.document.getElementById('city').value='Perth, Western Australia';s.document.getElementById('save').setAttribute('aria-disabled','false');
  assert.equal(s.run(kind+'-save',{city:perth}).phase,kind+'-saved');assert.deepEqual(s.clicks,['save']);
 }
});
test('fills labelled input then selects Australian city only, uses first exact match',()=>{
 const s=screen(fields('<label>Current city<input id="input"/></label><div role="listbox"><div role="option" id="us">Sydney, Florida, United States</div><div role="option" id="au">Sydney, New South Wales, Australia</div></div>'));
 assert.equal(s.run('current-type').phase,'current-choose');assert.equal(s.document.getElementById('input').value,'Sydney');
 assert.equal(s.run('current-choose').phase,'current-selected');assert.deepEqual(s.clicks,['au']);
 const ambiguous=screen('<div role="option">Sydney, New South Wales, Australia</div><div role="option">Sydney, Australia</div>');assert.equal(ambiguous.run('current-choose').phase,'current-selected');assert.deepEqual(ambiguous.clicks,[]);
 const foreign=screen('<div role="option" id="us">Sydney, United States</div>');assert.equal(foreign.run('current-choose').phase,undefined);assert.deepEqual(foreign.clicks,[]);
});
test('Save scoped to active field, one click followed by observation, confirms both locations',()=>{
 const s=screen(fields('<form><label>Current city<input value="Sydney"/></label><button id="save">Save</button></form>','<button id="other">Save</button>'));
 assert.equal(s.run('current-save').phase,'current-saved');assert.deepEqual(s.clicks,['save']);s.run('current-saved');assert.deepEqual(s.clicks,['save']);
 const saved=screen(fields('<a>Sydney, Australia</a>','<a>Sydney, Australia</a>'));assert.equal(saved.run('verify').locationsDone,true);
 const wrong=screen(fields('<a>Sydney, Australia</a>','<a>Melbourne, Australia</a>'));assert.equal(wrong.run('verify').locationsDone,undefined);
});
test('Adelaide screenshot: airport and suburbs do not block city selection; both fields select then Save',()=>{
 const adelaide=AU_CITIES.find(c=>c.name==='Adelaide');
 for(const kind of ['current','hometown']){
  const label=kind==='current'?'Current city':'Hometown';
  const form=`<form><label>${label}<input id="value" value="Adelaide"/></label><div role="listbox"><div role="option" id="city"><b>Adelaide, South Australia</b><div>Australia</div><small>Added by 10.0K others</small></div><div role="option" id="north">North Adelaide, South Australia Australia</div><div role="option" id="port">Port Adelaide, South Australia Australia</div><div role="option" id="airport">Adelaide Airport, South Australia Australia</div><div role="option" id="africa">Adelaide, Eastern Cape South Africa</div></div><button id="save" disabled>Save</button></form>`;
  const s=screen(kind==='current'?fields(form):fields('<a>Adelaide, South Australia</a>',form));
  s.document.getElementById('city').addEventListener('click',()=>{
   s.document.getElementById('value').value='Adelaide, South Australia';
   s.document.querySelector('[role="listbox"]').remove();
   s.document.getElementById('save').removeAttribute('disabled');
  });
  s.document.getElementById('save').addEventListener('click',()=>{
   const form=s.document.querySelector('form');form.innerHTML='<a>Adelaide, South Australia</a>';form.querySelector('a').getClientRects=()=>[1];
  });
  const result=s.run(kind+'-choose',{city:adelaide});assert.equal(result.phase,kind+'-selected');assert.deepEqual(s.clicks,['city']);
  assert.equal(s.run(result.phase,{city:adelaide}).phase,kind+'-save');
  assert.equal(s.run(kind+'-save',{city:adelaide}).phase,kind+'-saved');assert.deepEqual(s.clicks,['city','save']);
  assert.equal(s.run(kind+'-saved',{city:adelaide}).phase,kind==='current'?'hometown-open':'verify');
 }
});
test('group search extracts joinable cards but excludes already joined groups',()=>{
 const s=screen('<article><a href="https://www.facebook.com/groups/123/">Sydney community</a><span>35K members</span><button>Join</button></article><article><a href="https://www.facebook.com/groups/456/">Sydney locals</a><span>70K members</span><button>Joined</button></article>','/search/groups/?q=Sydney');
 const r=s.run('group-search',{query:'Sydney'});assert.equal(r.items.length,1);assert.equal(r.items[0].url,'https://www.facebook.com/groups/123/');assert.deepEqual(s.clicks,[]);
});
test('group action uses selected URL without requiring matching heading; no duplicate click in confirmation phase; pending distinct from joined',()=>{
 const s=screen('<h1>Sydney community</h1><button id="join">Join group</button>','/groups/123/'),extra={groupUrl:'https://www.facebook.com/groups/123/',groupName:'Sydney community'};
 assert.equal(s.run('group-open',extra).phase,'group-confirm');assert.deepEqual(s.clicks,['join']);s.run('group-confirm',extra);assert.deepEqual(s.clicks,['join']);
 const pending=screen('<h1>Sydney community</h1><button>Cancel request</button>','/groups/123/');assert.equal(pending.run('group-confirm',extra).groupResult,'pending');
 const joined=screen('<h1>Sydney community</h1><button>Joined</button>','/groups/123/');assert.equal(joined.run('group-confirm',extra).groupResult,'joined');
 const other=screen('<h1>Other group</h1><button id="join">Join group</button>','/groups/456/');other.run('group-open',extra);assert.deepEqual(other.clicks,[]);
});
test('group questions pause automation and do not send answers',()=>{
 const s=screen('<h1>Sydney community</h1><div role="dialog"><input/><button id="submit">Submit</button></div>','/groups/123/');assert.equal(s.run('group-confirm',{groupUrl:'https://www.facebook.com/groups/123/',groupName:'Sydney community'}).pause,true);assert.deepEqual(s.clicks,[]);
});
test('diagnostics exclude values, profile names, arbitrary labels and URL identifiers',()=>{
 const s=screen('<h1>Private Person</h1><input aria-label="Current city" value="SECRET"/><button aria-label="Secret control">Secret text</button><button>Save</button>');
 const output=JSON.stringify(vm.runInNewContext(geoDiagnosticsScript(),s.context));assert.ok(output.includes('Save'));for(const forbidden of ['SECRET','Private Person','Secret control','example'])assert.ok(!output.includes(forbidden));
});
test('runner enforces active tab, stops after pending result, and verifies reload before group search',async()=>{
 let current=true,result={},listener,loads=[],saves=0;
 const wc={getURL:()=> 'https://www.facebook.com/example/directory_personal_details',loadURL:async u=>loads.push(u),executeJavaScript:async()=>result,reload(){},once(_event,fn){listener=fn;}};
 const r=new GeoRunner({emit(){},open:()=> 'tab',contents:()=>wc,isCurrent:()=>current,saved(){saves++;}});
 const start=()=>{r.start({profileId:'p',country:'AU',cityGroups:1,countryGroups:0});const j=r.jobs.get('p');clearTimeout(j.timer);return j;};
 const tick=async j=>{clearTimeout(j.timer);await r.tick(j);clearTimeout(j.timer);};
 let j=start();current=false;await tick(j);assert.equal(r.running('p'),false);assert.match(r.status('p').message,/переключены/);
 current=true;j=start();j.phase='verify';result={locationsDone:true};await tick(j);assert.equal(saves,0);assert.equal(loads.length,0);await tick(j);assert.equal(saves,0);listener();await tick(j);assert.equal(saves,1);assert.equal(j.phase,'group-search');assert.equal(loads.length,1);
 j.phase='group-confirm';j.groupUrl='https://www.facebook.com/groups/123/';j.groupName='Sydney community';result={groupResult:'pending'};await tick(j);assert.equal(r.running('p'),false);assert.equal(r.status('p').results[0].status,'pending');assert.match(r.status('p').message,/заявки: 1/);
});
test('cancellation during in-flight DOM step prevents follow-up navigation',async()=>{
 let resolve,loads=0;const wc={getURL:()=> 'https://www.facebook.com/example/',loadURL:async()=>{loads++;},executeJavaScript:()=>new Promise(r=>resolve=r)};
 const r=new GeoRunner({emit(){},open:()=> 'tab',contents:()=>wc,isCurrent:()=>true,saved(){}});
 r.start({profileId:'p',country:'AU',cityGroups:1,countryGroups:0});const j=r.jobs.get('p');clearTimeout(j.timer);const pending=r.tick(j);r.stop('p','cancel');resolve({owner:'example',phase:'current-open',navigate:'https://www.facebook.com/example/directory_personal_details'});await pending;assert.equal(loads,0);assert.equal(r.status('p').message,'cancel');
});

test('open suggestions never permit Save; deep editor nesting still finds Save after selection',()=>{
 const nested='<div>'.repeat(12)+'<input aria-label="Current city" value="Sydney, Australia"/>'+'</div>'.repeat(12);
 const s=screen(fields('<form>'+nested+'<div role="listbox"><div role="option">Sydney, Australia</div></div><button id="save">Save</button><button>Cancel</button></form>'));
 assert.equal(s.run('current-selected').phase,undefined);assert.deepEqual(s.clicks,[]);
 assert.equal(s.run('current-save').phase,'current-choose');assert.deepEqual(s.clicks,[]);
 s.document.querySelector('[role="listbox"]').remove();
 assert.equal(s.run('current-selected').phase,'current-save');
 assert.equal(s.run('current-save').phase,'current-saved');assert.deepEqual(s.clicks,['save']);
});
test('runner delivers native mouse down/up at zoomed view coordinates and then waits for selection',async()=>{
 const events=[];let focused=false;
 const wc={getURL:()=> 'https://www.facebook.com/example/',getZoomFactor:()=>0.5,focus(){focused=true;},sendInputEvent:e=>events.push(e),executeJavaScript:async()=>({pointer:{x:200,y:100},phase:'current-selected',message:'Selecting'})};
 const r=new GeoRunner({emit(){},open:()=> 'tab',contents:()=>wc,isCurrent:()=>true,saved(){}});
 r.start({profileId:'p',country:'AU',cityGroups:0,countryGroups:0});const j=r.jobs.get('p');clearTimeout(j.timer);j.phase='current-choose';
 await r.tick(j);clearTimeout(j.timer);
 assert.equal(focused,true);assert.deepEqual(events.map(e=>e.type),['mouseMove','mouseDown','mouseUp']);
 assert.ok(events.every(e=>e.x===100&&e.y===50));assert.equal(j.phase,'current-selected');
 r.stop('p','done');
});

test('reported Home town spelling: saved Location → decline Feed prompt → open/type/select/save/verify hometown',()=>{
 const canberra=AU_CITIES.find(c=>c.name==='Canberra');
 for(const label of ['Home town','Hometown']){
  const layout=home=>`<section><h3>Location</h3><a>Canberra, Australian Capital Territory</a><span>Current town/city</span></section><section><h3>${label}</h3>${home}</section><section><h3>Date of birth</h3><button id="birthday">Edit</button></section>`;
  const prompt=screen(layout('<button id="home">'+label+'</button>')+'<section id="prompt"><h3>Share on Feed now?</h3><button id="share">Share</button><button id="no">No</button></section><button id="unrelated">No</button>');
  prompt.document.getElementById('no').addEventListener('click',e=>{e.stopPropagation();prompt.document.getElementById('prompt').remove();});
  const dismissed=prompt.run('hometown-open',{city:canberra});assert.equal(dismissed.declineShare,true);assert.equal(dismissed.phase,'hometown-open');assert.deepEqual(prompt.clicks,['no']);
  const opened=prompt.run(dismissed.phase,{city:canberra});assert.equal(opened.phase,'hometown-type');assert.deepEqual(prompt.clicks,['no','home']);
  const form=screen(layout(`<form><label>${label}<input id="input" type="search" role="combobox"/></label><div role="listbox"><div id="canberra" role="option">Canberra, Australian Capital Territory Australia</div><div id="suburb" role="option">Canberra City, Australian Capital Territory Australia</div></div><button id="save" disabled>Save</button><button>Cancel</button></form>`));
  form.document.getElementById('canberra').addEventListener('click',()=>{form.document.getElementById('input').value='Canberra, Australian Capital Territory';form.document.querySelector('[role="listbox"]').remove();form.document.getElementById('save').removeAttribute('disabled');});
  assert.equal(form.run(opened.phase,{city:canberra}).phase,'hometown-choose');assert.equal(form.document.getElementById('input').value,'Canberra');
  assert.equal(form.run('hometown-choose',{city:canberra}).phase,'hometown-selected');assert.deepEqual(form.clicks,['canberra']);
  assert.equal(form.run('hometown-selected',{city:canberra}).phase,'hometown-save');assert.equal(form.run('hometown-save',{city:canberra}).phase,'hometown-saved');assert.deepEqual(form.clicks,['canberra','save']);
  const complete=screen(layout('<a>Canberra, Australian Capital Territory</a>'));
  assert.equal(complete.run('hometown-saved',{city:canberra}).phase,'verify');assert.equal(complete.run('verify',{city:canberra}).locationsDone,true);
  const report=JSON.stringify(vm.runInNewContext(geoDiagnosticsScript(),complete.context));assert.ok(report.includes(label));assert.ok(report.includes('Current town/city'));
 }
});
test('unknown No and Share buttons are never pressed without the identified Feed prompt',()=>{
 const s=screen('<button id="no">No</button><button id="share">Share</button>'+fields('<a>Sydney, Australia</a>'));
 s.run('verify');assert.deepEqual(s.clicks,[]);
});

test('legacy Overview from screenshot opens Add current city then Add home town, without waiting for Personal details',()=>{
 const s=screen('<a role="tab">Overview</a><a role="tab">Work and education</a><a role="tab">Places lived</a><a role="button" id="work">Add a workplace</a><a role="button" id="current">Add current city</a><a role="button" id="home">Add home town</a><a role="button" id="relation">Add a relationship status</a>','/profile.php?id=123&sk=about_overview');
 assert.equal(s.run('details-about',{owner:'123'}).phase,'current-open');assert.deepEqual(s.clicks,[]);
 assert.equal(s.run('current-open',{owner:'123'}).phase,'current-type');assert.deepEqual(s.clicks,['current']);
 assert.equal(s.run('hometown-open',{owner:'123'}).phase,'hometown-type');assert.deepEqual(s.clicks,['current','home']);
 const report=JSON.stringify(vm.runInNewContext(geoDiagnosticsScript(),s.context));assert.ok(report.includes('Add home town'));assert.ok(report.includes('Places lived'));
});
test('legacy navigation uses Places lived when Overview has no city controls',()=>{
 const s=screen('<a role="tab" id="places">Places lived</a><a role="tab" id="contact">Contact and basic info</a>','/profile.php?id=123&sk=about_overview');
 assert.equal(s.run('details-about',{owner:'123'}).phase,'details-wait');assert.deepEqual(s.clicks,['places']);
 s.run('details-wait',{owner:'123'});assert.deepEqual(s.clicks,['places']);
});
test('legacy labelled editor supports both city fields and Save changes',()=>{
 for(const [kind,label] of [['current','Current City'],['hometown','Home Town']]){
  const s=screen(`<div role="dialog"><label>${label}<input id="input"/></label><div role="listbox"><div id="choice" role="option">Sydney, New South Wales, Australia</div></div><button id="save" disabled>Save changes</button><button>Cancel</button></div>`);
  s.document.getElementById('choice').addEventListener('click',()=>{s.document.getElementById('input').value='Sydney, New South Wales';s.document.querySelector('[role="listbox"]').remove();s.document.getElementById('save').removeAttribute('disabled');});
  assert.equal(s.run(kind+'-type').phase,kind+'-choose');assert.equal(s.document.getElementById('input').value,'Sydney');
  assert.equal(s.run(kind+'-choose').phase,kind+'-selected');assert.equal(s.run(kind+'-selected').phase,kind+'-save');assert.equal(s.run(kind+'-save').phase,kind+'-saved');assert.deepEqual(s.clicks,['choice','save']);
 }
});

test('reported Overview saved Lives in row advances to Add home town and verifies separate From row',()=>{
 const melbourne=AU_CITIES.find(c=>c.name==='Melbourne');
 const s=screen('<a role="tab">Overview</a><a role="tab">Places lived</a><div><span>Lives in <a>Melbourne, Victoria, Australia</a></span><button>Options</button></div><button id="home">Add home town</button>','/profile.php?id=123&sk=about');
 const next=s.run('current-saved',{owner:'123',city:melbourne});assert.equal(next.phase,'hometown-open');assert.deepEqual(s.clicks,[]);
 assert.equal(s.run(next.phase,{owner:'123',city:melbourne}).phase,'hometown-type');assert.deepEqual(s.clicks,['home']);
 const both=screen('<div><span>Lives in <a>Melbourne, Victoria, Australia</a></span></div><div><span>From <a>Melbourne, Victoria, Australia</a></span></div>','/profile.php?id=123&sk=about');
 assert.equal(both.run('hometown-saved',{owner:'123',city:melbourne}).phase,'verify');assert.equal(both.run('verify',{owner:'123',city:melbourne}).locationsDone,true);
 const beforeHome=s.run('verify',{owner:'123',city:melbourne});assert.equal(beforeHome.locationsDone,undefined);
});
test('legacy verification does not confuse current and hometown, other cities, countries, posts or open editors',()=>{
 const melbourne=AU_CITIES.find(c=>c.name==='Melbourne');
 for(const content of ['<span>From Melbourne, Victoria, Australia</span>','<span>Lives in Melbourne Beach, Florida, United States</span>','<span>Lives in Sydney, New South Wales, Australia</span>','<article role="article"><span>Lives in Melbourne, Victoria, Australia</span></article>','<form><span>Lives in Melbourne, Victoria, Australia</span></form>']){
  const s=screen(content,'/profile.php?id=123&sk=about');assert.equal(s.run('current-saved',{owner:'123',city:melbourne}).phase,undefined);
 }
 const profile=screen('<span>Lives in Melbourne, Victoria, Australia</span>','/profile.php?id=123');assert.equal(profile.run('current-saved',{owner:'123',city:melbourne}).phase,undefined);
});
test('existing different city in Overview opens Places lived editor instead of waiting for Add',()=>{
 const s=screen('<a role="tab" id="places" aria-selected="false">Places lived</a><div><span>Lives in Melbourne, Victoria, Australia</span></div><button>Add home town</button>','/profile.php?id=123&sk=about');
 assert.equal(s.run('current-open',{owner:'123'}).phase,'current-places');assert.deepEqual(s.clicks,['places']);
});
test('selected group joins despite changed, truncated or missing heading and sends no second click',()=>{
 const extra={groupUrl:'https://www.facebook.com/groups/123/',groupName:'Sydney community…'};
 for(const heading of ['<h1>Sydney Community & Local Events 🇦🇺</h1>','<div role="heading" aria-level="2">Sydney Community</div>','']){
  const s=screen(heading+'<button id="join">Join group</button>','/groups/123/?ref=search');
  assert.equal(s.run('group-open',extra).phase,'group-confirm');assert.deepEqual(s.clicks,['join']);
  s.run('group-confirm',extra);assert.deepEqual(s.clicks,['join']);
 }
});

test('search-card joins selected group directly, accepts screenshot rules, submits once, then reports Visit',()=>{
 const path='/search/groups/?q=Australia',extra={query:'Australia',groupUrl:'https://www.facebook.com/groups/123/',groupName:'Example Australia'};
 const card='<article><a href="https://www.facebook.com/groups/123/">Example Australia</a><span>20K members</span><button id="join">Join</button></article><article><a href="https://www.facebook.com/groups/456/">Other Australia</a><button id="other">Join</button></article>';
 const s=screen(card,path);assert.equal(s.run('group-card',extra).phase,'group-confirm');assert.deepEqual(s.clicks,['join']);
 s.run('group-confirm',extra);assert.deepEqual(s.clicks,['join']);
 const rules=screen(card+'<div role="dialog"><h2>Participant questions</h2><p>You’re now a member of this public group.</p><h3>Group rules from the admins</h3><label><input id="agree" type="checkbox"/>I agree to the group rules</label><button id="submit" disabled>Submit</button><button>Not now</button></div>',path);
 rules.document.getElementById('agree').addEventListener('click',()=>{rules.document.getElementById('agree').checked=true;rules.document.getElementById('submit').removeAttribute('disabled');});
 let result=rules.run('group-confirm',extra);assert.equal(result.phase,'group-rules-check');assert.deepEqual(rules.clicks,['agree']);assert.equal(result.memberKnown,true);
 result=rules.run(result.phase,extra);assert.equal(result.phase,'group-rules-wait');assert.equal(result.rulesSubmitted,true);assert.deepEqual(rules.clicks,['agree','submit']);
 rules.run('group-rules-wait',{...extra,rulesSubmitted:true});assert.deepEqual(rules.clicks,['agree','submit']);
 const done=screen(card.replace('id="join">Join','id="join">Visit'),path);result=done.run('group-rules-wait',{...extra,rulesSubmitted:true});assert.equal(result.groupResult,'joined');assert.equal(result.participation,'submitted');assert.deepEqual(done.clicks,[]);
});
test('text questions, unrelated checkboxes and unknown dialogs pause without fabricated answers',()=>{
 const extra={query:'Australia',groupUrl:'https://www.facebook.com/groups/123/'};
 for(const form of [
  '<h2>Participant questions</h2><textarea></textarea><label><input type="checkbox"/>I agree to the group rules</label>',
  '<h2>Participant questions</h2><label><input type="checkbox"/>Subscribe to emails</label>',
  '<h2>Something different</h2><label><input type="checkbox"/>I agree to the group rules</label>'
 ]){const s=screen('<div role="dialog">'+form+'<button id="submit">Submit</button></div>','/search/groups/?q=Australia');assert.equal(s.run('group-confirm',extra).pause,true);assert.deepEqual(s.clicks,[]);}
});
test('skip closes known dialog, waits for disappearance, and does not submit',()=>{
 const extra={query:'Australia',groupUrl:'https://www.facebook.com/groups/123/'};
 const s=screen('<div role="dialog"><h2>Participant questions</h2><button id="close">Not now</button><button id="submit">Submit</button></div>','/search/groups/?q=Australia');
 s.document.getElementById('close').addEventListener('click',()=>s.document.querySelector('[role="dialog"]').remove());
 assert.equal(s.run('group-skip',extra).phase,'group-skip-wait');assert.deepEqual(s.clicks,['close']);
 assert.equal(s.run('group-skip-wait',extra).skipped,true);
});
test('pause retains queue; resume accepts manual completion; skip advances in same search without visiting group URLs',async()=>{
 let result={},loads=[];const url='https://www.facebook.com/search/groups/?q=Australia';
 const wc={getURL:()=>url,loadURL:async u=>loads.push(u),executeJavaScript:async()=>result};
 const r=new GeoRunner({emit(){},open:()=> 'tab',contents:()=>wc,isCurrent:()=>true,saved(){}});
 r.start({profileId:'p',country:'AU',cityGroups:0,countryGroups:3});const j=r.jobs.get('p');clearTimeout(j.timer);
 j.scope='country';j.query='Australia';j.groupUrl='https://www.facebook.com/groups/123/';j.groupName='First';j.phase='group-confirm';j.queue=[{url:'https://www.facebook.com/groups/456/',name:'Second',members:1000},{url:'https://www.facebook.com/groups/789/',name:'Third',members:500}];
 const tick=async()=>{clearTimeout(j.timer);await r.tick(j);clearTimeout(j.timer);};
 result={pause:true,message:'Questions'};await tick();assert.equal(r.status('p').paused,true);assert.equal(r.running('p'),true);assert.equal(j.queue.length,2);
 r.continue('p');clearTimeout(j.timer);result={groupResult:'joined'};await tick();assert.equal(j.groupUrl,'https://www.facebook.com/groups/456/');assert.equal(j.queue.length,1);assert.equal(j.phase,'group-rewind');assert.deepEqual(loads,[]);
 r.pause('p');r.skip('p');clearTimeout(j.timer);assert.equal(j.phase,'group-skip');result={skipped:true};await tick();assert.equal(j.groupUrl,'https://www.facebook.com/groups/789/');assert.equal(j.results[1].status,'skipped');assert.deepEqual(loads,[]);r.stop('p','done');
});
test('pause while DOM request is in flight prevents the pending native click',async()=>{
 let resolve;const events=[];
 const wc={getURL:()=> 'https://www.facebook.com/search/groups/?q=Australia',executeJavaScript:()=>new Promise(r=>resolve=r),getZoomFactor:()=>1,focus(){},sendInputEvent:e=>events.push(e)};
 const r=new GeoRunner({emit(){},open:()=> 'tab',contents:()=>wc,isCurrent:()=>true,saved(){}});
 r.start({profileId:'p',country:'AU',cityGroups:1,countryGroups:0});const j=r.jobs.get('p');clearTimeout(j.timer);j.phase='group-card';j.groupUrl='https://www.facebook.com/groups/123/';
 const task=r.tick(j);r.pause('p');resolve({pointer:{x:20,y:30},phase:'group-confirm'});await task;assert.deepEqual(events,[]);assert.equal(r.status('p').paused,true);r.stop('p','done');
});
