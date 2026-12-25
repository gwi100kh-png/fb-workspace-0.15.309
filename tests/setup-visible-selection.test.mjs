import test from 'node:test';
import assert from 'node:assert/strict';
import {getSetupVisibleIds} from '../src/setup-visible-selection.mjs';

const visible = [
 {id:'1',name:'SET 386'},
 {id:'2',name:'avt 685'},
 {id:'3',name:'AVT 686'},
 {id:'4',name:'Set 430'},
 {id:'5',name:'my-avt-test'},
];

test('primary setup selector selects only visible profiles without avt',()=>{
 assert.deepEqual(getSetupVisibleIds(visible,'primary'),['1','4']);
});
test('secondary setup selector selects only visible profiles containing avt, ignoring case',()=>{
 assert.deepEqual(getSetupVisibleIds(visible,'secondary'),['2','3','5']);
});
test('picker search further narrows current visible profiles',()=>{
 assert.deepEqual(getSetupVisibleIds(visible,'primary','set 4'),['4']);
 assert.deepEqual(getSetupVisibleIds(visible,'secondary','686'),['3']);
});
test('no matching visible profiles does not add unrelated profiles',()=>{
 assert.deepEqual(getSetupVisibleIds(visible,'secondary','set 4'),[]);
});
