import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {profileNameScript,isInterfaceName} from '../src/setup-profile-name.mjs';
function read(html,title='Facebook'){
 const {document}=parseHTML('<html><head><title>'+title+'</title></head><body>'+html+'</body></html>');
 for(const e of document.querySelectorAll('*'))e.getBoundingClientRect=()=>({width:200,height:30});
 return vm.runInNewContext(profileNameScript(),{document,getComputedStyle:()=>({display:'block',visibility:'visible',fontSize:'32px'})});
}
test('Chats and arbitrary large text never become profile name',()=>{assert.equal(read('<h1>Chats</h1><div>Chats</div>'),'');assert.equal(read('<div role="main"><h1>Chats</h1></div>'),'');});
test('profile heading wins over chat sidebar',()=>assert.equal(read('<aside role="complementary"><h1>Chats</h1></aside><main><h1>Anna Smith</h1></main>'),'Anna Smith'));
test('recognized title supports unloaded profile heading',()=>assert.equal(read('<h1>Chats</h1>','(2) Anna Smith | Facebook'),'Anna Smith'));
test('ambiguous headings and title conflict wait rather than guess',()=>{assert.equal(read('<main><h1>Anna Smith</h1><h1>Jane Doe</h1></main>'),'');assert.equal(read('<main><h1>Jane Doe</h1></main>','Anna Smith | Facebook'),'');});
test('cached UI labels are rejected',()=>{assert.equal(isInterfaceName('Chats'),true);assert.equal(isInterfaceName('Anna Smith'),false);});

test('profile heading outside main is read with generic Facebook title',()=>assert.equal(read('<section><h1>Tahlia Mercer</h1><div>6 friends · 3 mutual</div></section>','(20+) Facebook'),'Tahlia Mercer'));
test('semantic level one heading is supported',()=>assert.equal(read('<div role="heading" aria-level="1">Tahlia Mercer</div>'),'Tahlia Mercer'));
test('styled name needs local avatar and friend count evidence',()=>{
 assert.equal(read('<section><img><span>Tahlia Mercer</span><div>6 friends · 3 mutual</div></section>'),'Tahlia Mercer');
 assert.equal(read('<span>Tahlia Mercer</span>'),'');
 assert.equal(read('<aside role="complementary"><img><span>Chats</span><div>6 friends</div></aside>'),'');
});

function suppliedName(name){return `<div class="x78zum5 xdt5ytf x1wsgfga x9otpla"><div class="x1e56ztr x1xmf6yo"><span dir="auto"><div role="button" tabindex="0"><span>${name}&nbsp;<span></span></span><div role="none" data-visualcompletion="ignore" style="border-radius:12px;inset:-8px;"></div></div></span></div></div>`;}
test('supplied clickable span markup reads name without h1 avatar or friend count',()=>{assert.equal(read(suppliedName('U Min Zaw'),'(20+) Facebook'),'U Min Zaw');assert.equal(read(suppliedName('Tahlia Mercer')),'Tahlia Mercer');});
test('supplied structure still rejects Chats and competing candidates',()=>{assert.equal(read(suppliedName('Chats')),'');assert.equal(read(suppliedName('U Min Zaw')+suppliedName('Another Person')),'');});
test('same markup in navigation and feed is ignored',()=>{assert.equal(read('<div role="navigation">'+suppliedName('Other Name')+'</div>'),'');assert.equal(read('<div role="feed">'+suppliedName('Other Name')+'</div>'),'');});
