import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const main=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
const ui=readFileSync(new URL('../src/ui.tsx',import.meta.url),'utf8');
test('manual navigation bypasses potentially stalled session preparation',()=>{
 const start=main.indexOf("if(['reload','navigate','home','back','forward'].includes(action))");
 const prepare=main.indexOf('if(config.active)await prepareSession(config.active);',start);
 assert.ok(start>=0&&prepare>start);
 assert.match(main.slice(start,prepare),/void target\.loadURL\(url\)/);
});
test('crashed tab can be reconstructed with the same persistent profile',()=>{
 assert.match(main,/function recoverCrashedTab\(profileId:string,tabId:string\)/);
 assert.match(main,/if\(tab\)openTab\(profileId,tab\)/);
 assert.match(main,/wc\.on\('render-process-gone'.*crashedTabs\.add\(tab\.id\)/);
});
test('page errors can be dismissed without staying in sidebar',()=>{
 assert.match(ui,/dismissedNotice/);
 assert.match(ui,/setDismissedNotice\(/);
});
