import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';
import {EventEmitter} from 'node:events';
import {parseHTML} from 'linkedom';
import {PhotoPool} from '../src/photo-pool.mjs';
import {photoScript} from '../src/photo-dom.mjs';
import {PhotoRunner} from '../src/photo-runner.mjs';
import {installFarmControls} from '../src/farm-controls.mjs';
import {farmPlan} from '../src/farm-queue.mjs';
installFarmControls(PhotoRunner);
test('Photo goes before GEO for each selected profile',()=>{
 assert.deepEqual(farmPlan({ids:['a','b'],actions:['geo','photo'],country:'US',cityGroups:0,countryGroups:0},[{id:'a',name:'A'},{id:'b',name:'B'}]).map(t=>t.kind),['photo','geo','photo','geo']);
});
test('photo pool persists cycles, avoids repeats, tolerates added and removed files',t=>{
 const dir=mkdtempSync(join(process.cwd(),'photo-test-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const photos=join(dir,'Photo'),state=join(dir,'cycle.json');const pool=()=>new PhotoPool(photos,state,()=>0);
 assert.throws(()=>pool().next(),/добавь/);
 for(const n of ['a.jpg','b.PNG','c.webp','ignored.txt'])writeFileSync(join(photos,n),'test');mkdirSync(join(photos,'folder.jpg'));
 assert.equal(pool().next().name,'a.jpg');assert.equal(pool().next().name,'b.PNG');assert.equal(pool().next().name,'c.webp');assert.equal(pool().next().name,'a.jpg');
 rmSync(join(photos,'b.PNG'));writeFileSync(join(photos,'d.jpeg'),'test');
 assert.equal(pool().next().name,'c.webp');assert.equal(pool().next().name,'d.jpeg');
});
function screen(html,path='/profile.php',host='www.facebook.com'){
 const {document}=parseHTML('<html><body>'+html+'</body></html>');
 for(const e of document.querySelectorAll('*')){
  e.getClientRects=()=>[1];e.scrollIntoView=()=>{};
  e.getBoundingClientRect=()=>{const left=+(e.getAttribute('data-x')||0),top=+(e.getAttribute('data-y')||100),width=+(e.getAttribute('data-w')||60),height=+(e.getAttribute('data-h')||40);return {left,top,width,height,right:left+width,bottom:top+height};};
 }
 document.elementFromPoint=(x,y)=>[...document.querySelectorAll('*')].reverse().find(e=>{const r=e.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;});
 return j=>vm.runInNewContext(photoScript(j),{document,location:{protocol:'https:',hostname:host,pathname:path},getComputedStyle:()=>({visibility:'visible'}),innerWidth:1400,innerHeight:1000});
}
const profile=(source='old')=>`<h1 data-x="350" data-y="450" data-w="300">Name</h1><button data-x="900" data-y="450">Edit profile</button><button data-x="100" data-y="400" data-w="200" data-h="200"><svg data-x="100" data-y="400" data-w="200" data-h="200"><image href="${source}"/></svg></button>`;
test('photo DOM follows avatar, choose, upload, preview, save and changed avatar',()=>{
 const j={phase:'avatar'};Object.assign(j,screen(profile())(j));assert.equal(j.phase,'choose');assert.equal(j.before,'old');
 Object.assign(j,screen('<button>Choose profile picture</button>')(j));assert.equal(j.phase,'openDialog');
 assert.equal(screen('<button>Choose profile picture</button>')(j).pointer,undefined,'no repeated click while dialog opens');
 const upload='<div role="dialog"><button>Upload Photo</button></div>';
 Object.assign(j,screen(upload)(j));assert.equal(j.phase,'upload');Object.assign(j,screen(upload)(j));assert.equal(j.phase,'file');
 const preview='<div role="dialog"><button data-x="100">Crop photo</button><button data-x="300">Save</button></div>';
 Object.assign(j,{phase:'save'});Object.assign(j,screen(preview)(j));assert.equal(j.phase,'confirm');
 assert.ok(!screen(profile())(j).done);assert.equal(screen(profile('new'))(j).done,true);
});
test('DOM refuses login, foreign origins, unrelated Save and unconfirmed dismissal',()=>{
 assert.equal(screen('', '/login')({phase:'avatar'}).stop,true);
 assert.equal(screen('', '/', 'example.com')({phase:'avatar'}).stop,true);
 assert.ok(!screen('<div role="dialog"><button>Save</button></div>')({phase:'save'}).pointer);
 assert.ok(!screen(profile())({phase:'confirm',before:'old'}).done);
});
function harness(t){
 const debug=new EventEmitter();let attached=false,current=true,response={message:'waiting'};const calls=[];
 debug.isAttached=()=>attached;debug.attach=()=>attached=true;debug.detach=()=>attached=false;
 debug.sendCommand=async(method,args)=>{calls.push([method,args]);if(method==='Page.getFrameTree')return {frameTree:{frame:{id:'main'}}};return {};};
 const wc={debugger:debug,isLoading:()=>false,getZoomFactor:()=>1,focus(){},sendInputEvent:e=>calls.push([e.type]),executeJavaScript:async()=>response};
 const r=new PhotoRunner({open:()=> 'tab',emit(){},release(){},isCurrent:()=>current,contents:()=>wc});
 r.start('p','https://www.facebook.com/profile.php?id=123',{path:'/test/a.jpg',name:'a.jpg'});const j=r.jobs.get('p');clearTimeout(j.timer);
 t.after(()=>r.stopAll());
 const tick=async()=>{clearTimeout(j.timer);await r.tick(j);clearTimeout(j.timer);};
 return {r,j,wc,debug,calls,tick,setResponse:v=>response=v,setCurrent:v=>current=v};
}
test('upload chooser supplies only selected file, pause waits, Save is sent once',async t=>{
 const h=harness(t);h.j.phase='upload';h.setResponse({pointer:{x:10,y:10},phase:'file',message:'upload'});await h.tick();
 assert.equal(h.j.phase,'file');h.debug.emit('message',{},'Page.fileChooserOpened',{mode:'selectSingle',backendNodeId:42,frameId:'main'});
 h.r.pause('p');await h.tick();assert.ok(!h.calls.some(c=>c[0]==='DOM.setFileInputFiles'));
 h.r.resume('p');await h.tick();assert.equal(h.j.phase,'save');assert.deepEqual(h.calls.find(c=>c[0]==='DOM.setFileInputFiles')[1],{files:['/test/a.jpg'],backendNodeId:42});assert.equal(h.debug.isAttached(),false);
 h.setResponse({pointer:{x:20,y:20},phase:'confirm',message:'Save'});await h.tick();const clicks=h.calls.filter(c=>c[0]==='mouseUp').length;
 h.setResponse({message:'waiting'});await h.tick();assert.equal(h.calls.filter(c=>c[0]==='mouseUp').length,clicks);
 h.setResponse({done:true,message:'saved'});await h.tick();assert.equal(h.r.status('p').success,true);
});
test('stop releases chooser and late event never uploads',async t=>{
 const h=harness(t);h.j.phase='upload';h.setResponse({pointer:{x:10,y:10},phase:'file'});await h.tick();h.r.stopAll();
 h.debug.emit('message',{},'Page.fileChooserOpened',{mode:'selectSingle',backendNodeId:42,frameId:'main'});await h.tick();
 assert.equal(h.debug.listenerCount('message'),0);assert.equal(h.debug.isAttached(),false);assert.ok(!h.calls.some(c=>c[0]==='DOM.setFileInputFiles'));
});
test('switching profile and unexpected file-chooser frame fail without upload',async t=>{
 const h=harness(t);h.j.phase='upload';h.setResponse({pointer:{x:10,y:10},phase:'file'});await h.tick();
 h.debug.emit('message',{},'Page.fileChooserOpened',{mode:'selectSingle',backendNodeId:42,frameId:'foreign'});await h.tick();
 assert.equal(h.r.running(),false);assert.ok(!h.calls.some(c=>c[0]==='DOM.setFileInputFiles'));
});

test('profile name can be h2, ARIA heading or plain text; Edit profile may be a link with another aria label',()=>{
 for(const tag of ['h2','div role="heading"','span']){
  const close=tag.split(' ')[0];
  const html=profile().replace(/<h1([^>]*)>Name<\/h1>/,`<${tag}$1>Name</${close}>`).replace('<button data-x="900" data-y="450">Edit profile</button>','<a href="#" aria-label="Edit your profile" data-x="900" data-y="450"><span>Edit profile</span></a>');
  const r=screen(html)({phase:'avatar'});assert.equal(r.phase,'choose',tag);assert.equal(r.before,'old');
  assert.equal(screen(html.replace('href="old"','href="new"'))({phase:'confirm',before:'old'}).done,true,tag);
 }
});
test('missing name does not select large images in recommendations or navigation',()=>{
 const html=profile().replace(/<h1[^>]*>Name<\/h1>/,'')+'<div role="navigation"><svg data-x="100" data-y="100" data-w="200" data-h="200"></svg></div><img src="recommendation" data-x="100" data-y="750" data-w="200" data-h="200"/>';
 const r=screen(html)({phase:'avatar'});assert.equal(r.phase,'choose');assert.equal(r.before,'old');
});
test('profile without Edit profile and blocking dialog never triggers avatar upload',()=>{
 assert.ok(!screen(profile().replace('Edit profile','Add friend'))({phase:'avatar'}).pointer);
 const r=screen(profile()+'<div role="dialog"><button>Other prompt</button></div>')({phase:'avatar'});
 assert.ok(!r.pointer);assert.match(r.message,/открыто окно/);
});

test('existing avatar camera is preferred and nearby recommendation photos are excluded',()=>{
 const html=profile('existing')+'<button aria-label="Edit profile picture" data-x="265" data-y="565" data-w="40" data-h="40"><svg data-x="270" data-y="570" data-w="20" data-h="20"></svg></button><img src="recommendation" data-x="100" data-y="550" data-w="160" data-h="160"/>';
 const r=screen(html)({phase:'avatar'});assert.equal(r.phase,'choose');assert.equal(r.pointer.x,285);assert.equal(r.pointer.y,585);assert.equal(r.before,'existing');
});
test('unlabelled camera next to avatar can be used, cover-photo camera cannot',()=>{
 const html=profile('existing')+'<button data-x="265" data-y="565" data-w="40" data-h="40"><i></i></button><button aria-label="Edit cover photo" data-x="900" data-y="300" data-w="40" data-h="40"><i></i></button>';
 const r=screen(html)({phase:'avatar'});assert.equal(r.phase,'choose');assert.equal(r.pointer.x,285);assert.equal(r.pointer.y,585);
});
test('overlapping decorative avatar SVG does not make selection ambiguous',()=>{
 const html=profile('existing')+'<svg data-x="100" data-y="400" data-w="200" data-h="200"></svg>';
 // A decorative overlay blocks the pointer, but the avatar is recognised.
 const r=screen(html)({phase:'avatar'});assert.notEqual(r.message,'Photo: ожидаем круглую фотографию возле имени…');
});

test('missing avatar uses Edit profile once instead of waiting indefinitely',()=>{
 const html='<h1 data-x="350" data-y="450">Name</h1><button data-x="900" data-y="450">Edit profile</button>';
 const r=screen(html)({phase:'avatar'});assert.equal(r.phase,'editProfile');assert.equal(r.pointer.x,930);
 assert.ok(!screen(html)({phase:'editProfile'}).pointer);
});
const editor=(action='Edit')=>`<div role="dialog"><h2>Edit profile</h2><section><h3>Profile picture</h3><button data-x="400" data-y="200">${action}</button><svg><image xlink:href="old"/></svg></section><section><h3>Cover photo</h3><button data-x="400" data-y="400">Edit</button></section><section><h3>Bio</h3><button data-x="400" data-y="600">Add</button></section></div>`;
test('editor fallback targets only Profile picture and retains SVG source',()=>{
 for(const action of ['Edit','Add']){
  const r=screen(editor(action))({phase:'editProfile'});assert.equal(r.phase,'openDialog');assert.equal(r.pointer.y,220);assert.equal(r.before,'old');
 }
 const r=screen('<div role="dialog"><button>Upload photo</button></div>')({phase:'openDialog'});assert.equal(r.phase,'upload');
});
test('editor fallback rejects absent photo section, ambiguous controls and unrelated dialog',()=>{
 for(const html of [editor().replace('Profile picture','Intro'),editor().replace('<h3>Profile picture</h3>','<h3>Profile picture</h3><button>Add</button>'),'<div role="dialog"><h3>Cover photo</h3><button>Edit</button></div>']){
  assert.ok(!screen(html)({phase:'editProfile'}).pointer);
 }
});
test('fallback cannot claim success merely because old source was unavailable',()=>{
 assert.ok(!screen(profile('new'))({phase:'confirm',before:''}).done);
});
test('SVG image with oversized wrapper remains directly clickable',()=>{
 const html=profile().replace('<svg data-x="100" data-y="400" data-w="200" data-h="200"><image href="old"/>','<svg data-x="50" data-y="350" data-w="600" data-h="300"><image xlink:href="old" data-x="100" data-y="400" data-w="168" data-h="168"/>');
 const r=screen(html)({phase:'avatar'});assert.equal(r.phase,'choose');assert.equal(r.before,'old');assert.equal(r.pointer.x,184);
});

test('Save returning to profile editor confirms changed photo, not changed cover',()=>{
 const j={phase:'confirm',before:'old'};
 assert.ok(!screen(editor())(j).done);
 assert.equal(screen(editor().replace('xlink:href="old"','xlink:href="new"'))(j).done,true);
 assert.ok(!screen(editor().replace('<h3>Cover photo</h3>','<h3>Cover photo</h3><img src="new-cover"/>'))(j).done);
});
