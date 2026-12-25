import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {diagnosticsScript} from '../src/name-diagnostics.mjs';
test('diagnostics export structure and fixed UI labels without profile text or field values',()=>{
 const {document}=parseHTML('<html><body><main><h2>Profiles</h2><a href="/profiles/7654321/"><span>PRIVATE_FULL_NAME</span><span>Facebook</span></a><div role="dialog"><input type="password" value="PRIVATE_PASSWORD"><input type="text" aria-label="PRIVATE_LABEL" value="PRIVATE_EMAIL"><button aria-label="PRIVATE_BUTTON">Private caption</button><button>Done</button></div></main></body></html>');
 for(const e of document.querySelectorAll('*'))e.getClientRects=()=>[1];
 const report=vm.runInNewContext(diagnosticsScript('PRIVATE_FULL_NAME'),{document,location:{protocol:'https:',hostname:'accountscenter.facebook.com',pathname:'/profiles/7654321/name/',search:'?secret=PRIVATE_QUERY'},getComputedStyle:()=>({visibility:'visible'})});
 const serialized=JSON.stringify(report);assert.equal(report.screen,'name-form');assert.ok(serialized.includes('Done'));
 for(const privateText of ['PRIVATE','7654321','Private caption'])assert.equal(serialized.includes(privateText),false);
});
