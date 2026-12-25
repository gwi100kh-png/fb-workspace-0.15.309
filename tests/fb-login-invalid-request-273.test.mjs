import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {facebookLoginProbeScript} from '../src/facebook-login-flow.mjs';

const invalidMessage='Invalid request\nWe could not validate your request. Please try starting the flow from the beginning.';
function probe({pathname='/two_step_verification/authentication/',text=invalidMessage,hostname='www.facebook.com'}={}){
 const doc={readyState:'complete',body:{innerText:text},querySelector(){return null;},querySelectorAll(){return [];}};
 return runInNewContext(facebookLoginProbeScript,{document:doc,location:{pathname,hostname}});
}
test('Invalid request on an expired Facebook authentication flow has a dedicated recovery state',()=>{
 assert.equal(probe().kind,'invalid-request');
 assert.equal(probe({pathname:'/two_step_verification/two_factor/'}).kind,'invalid-request');
});
test('Similar text without the Facebook validation error never restarts login',()=>{
 assert.notEqual(probe({text:'Invalid request'}).kind,'invalid-request');
 assert.notEqual(probe({text:'We could not validate your request.'}).kind,'invalid-request');
 assert.notEqual(probe({pathname:'/pages/creation/'}).kind,'invalid-request');
});
test('Unknown verification screens still ask for assistance rather than restarting',()=>{
 assert.equal(probe({text:'Additional security check required'}).kind,'manual');
});
test('FARM Login FB recovers in its own tab with the toolbar home URL and resets its login guard',()=>{
 const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
 const branch=source.slice(source.indexOf("if(kind==='invalid-request')"),source.indexOf("if(kind!=='login')loginAttempts=0;"));
 assert.ok(branch.length>200,'Expected recovery branch');
 assert.match(branch,/invalidRequestRestarts>=2/);
 assert.match(branch,/await wc\.loadURL\(HOME\)/);
 assert.match(branch,/loginAttempts=0;loginLastAttemptAt=0/);
 assert.match(branch,/codeSubmittedAt=0/);
 assert.match(branch,/continue;/);
 assert.match(source,/if\(action==='home'\)await wc\.loadURL\(HOME\)/);
});
