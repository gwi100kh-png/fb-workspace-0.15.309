import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';
import {rentryLiteral,rentryVerifyScript} from '../src/rentry-text.mjs';
const text=['TOKEN','example','USER-AGENT','Test UA','COOKIES',JSON.stringify([{name:'test',value:'**bold** _x_ `tick` <b>& &#2; \\u0002 \u0002',domain:'.example.com'}])].join('\n');
test('export is fenced without changing a single data character',()=>{
 const output=rentryLiteral(text);const lines=output.split('\n');assert.equal(lines[0],'```');assert.equal(lines.at(-1),lines[0]);assert.equal(lines.slice(1,-1).join('\n'),text);
});
test('embedded fence cannot end literal export block',()=>{
 const payload=text+'\n```\n`````';assert.ok(rentryLiteral(payload).startsWith('``````\n'));assert.equal(rentryLiteral(payload).split('\n').slice(1,-1).join('\n'),payload);
});
function verify(contents){return vm.runInNewContext(rentryVerifyScript(text),{document:{querySelectorAll:()=>contents.map(textContent=>({textContent}))}});}
test('published text accepts exact data and renderer final newline only',()=>{
 assert.equal(verify([text]),true);assert.equal(verify([text+'\n']),true);assert.equal(verify([]),false);assert.equal(verify(['advertisement',text]),true);
 for(const damaged of [text.replace('\\u0002','\u0002'),text.slice(0,-1),text.replace('example','changed'),text+'\n\n'])assert.equal(verify([damaged]),false);
});
