import {test} from 'node:test';
import assert from 'node:assert/strict';
import {filterProfiles,missingProfileNames} from '../src/policy.mjs';
const profiles=[{name:'FB1',geo:'US',gender:'male'},{name:'FB10',geo:'US',gender:'female'},{name:'Two Words',geo:'AU',gender:'male'},{name:'FB1',geo:'AU'}];
const search=(q,g='all',s='all')=>filterProfiles(profiles,q,g,s).map(p=>p.name);
test('single line retains substring search',()=>assert.deepEqual(search('fb1'),['FB1','FB10','FB1']));
test('spreadsheet list uses exact names, accepts CRLF, ignores blank rows and duplicates',()=>assert.deepEqual(search(' fb1 \r\n\r\nTWO WORDS\r\nfb1\r\n'),['FB1','FB1','Two Words']));
test('single cell with trailing newline uses exact matching',()=>assert.deepEqual(search('FB1\n'),['FB1','FB1']));
test('empty list shows all; unknown names do not match',()=>{assert.equal(search('\n \n').length,4);assert.deepEqual(search('missing\nunknown'),[]);});
test('other filters still apply',()=>assert.deepEqual(search('FB1\nTwo Words','US','male'),['FB1']));

test('pasted order overrides source order without mutating profiles',()=>{
 assert.deepEqual(search('Two Words\nFB1\nFB10'),['Two Words','FB1','FB1','FB10']);
 assert.deepEqual(profiles.map(p=>p.name),['FB1','FB10','Two Words','FB1']);
});

test('missing names ignore case, whitespace and duplicates and use entire base',()=>{assert.deepEqual(missingProfileNames(profiles,'fb1\n Unknown \nUNKNOWN\nOther'),['Unknown','Other']);assert.deepEqual(missingProfileNames(profiles,'FB'),[]);});
