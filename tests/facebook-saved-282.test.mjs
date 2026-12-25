import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {parseHTML} from 'linkedom';
import {savedFacebookScript} from '../src/facebook-saved-login.mjs';
import {facebookLoginProbeScript} from '../src/facebook-login-flow.mjs';
const chooser='<button id="continue">Continue</button><button>Use another profile</button><button>Create new account</button>';
function page(html,{host='www.facebook.com',path='/'}={}){
 const {window,document}=parseHTML('<html><body>'+html+'</body></html>');document.readyState='complete';
 const clicks=[];for(const e of document.querySelectorAll('*')){e.getClientRects=()=>[1];e.focus=()=>{};e.addEventListener('click',()=>{if(e.id)clicks.push(e.id);});}
 const ctx={document,location:{protocol:'https:',hostname:host,pathname:path},HTMLInputElement:window.HTMLInputElement,Event:window.Event};
 return {run:s=>vm.runInNewContext(s,ctx),document,clicks};
}
test('remembered-profile chooser is not mistaken for authenticated page',()=>{
 const p=page(chooser+'<a aria-label="Facebook"></a>');
 assert.equal(p.run(facebookLoginProbeScript).kind,'saved-profile');assert.equal(p.run(savedFacebookScript('continue')).ok,true);assert.deepEqual(p.clicks,['continue']);
});
test('modal password without name is recognized, filled and submitted only inside modal',()=>{
 const p=page(chooser+'<button id="outside">Log in</button><div role="dialog"><h2>Saved person</h2><input type="password" placeholder="Password"><button id="login">Log in</button></div>');
 assert.equal(p.run(facebookLoginProbeScript).kind,'saved-password');
 assert.equal(p.run(savedFacebookScript('fill','test-password')).ok,true);assert.deepEqual(p.clicks,[]);
 assert.equal(p.run(savedFacebookScript('submit','wrong')).ok,false);assert.deepEqual(p.clicks,[]);
 assert.equal(p.run(savedFacebookScript('submit','test-password')).ok,true);assert.deepEqual(p.clicks,['login']);
});
test('unknown host, checkpoint and generic Continue are untouched',()=>{
 for(const p of [page(chooser,{host:'notfacebook.com'}),page(chooser,{path:'/checkpoint/'}),page('<button id="continue">Continue</button>')]){
  assert.equal(p.run(savedFacebookScript('continue')).kind,'none');assert.deepEqual(p.clicks,[]);
 }
});
test('ambiguous chooser does not click an arbitrary Continue',()=>{
 const p=page(chooser+'<button>Continue</button>');assert.equal(p.run(savedFacebookScript('continue')).kind,'none');assert.deepEqual(p.clicks,[]);
});
