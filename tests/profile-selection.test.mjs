import test from 'node:test';
import assert from 'node:assert/strict';
import {selectionOrigin,selectionRange} from '../src/profile-selection.mjs';
import {sortProfilesByCreation} from '../src/profile-order.mjs';
import {filterProfiles} from '../src/policy.mjs';

const rows=Array.from({length:1150},(_,i)=>({id:String(i+1),name:'FB '+(i+1),creationOrder:i+1,geo:i%2?'US':'DE'}));

test('first and last batches follow the displayed sort and match the requested size',()=>{
  for(const n of [50,100,37,500]){
    for(const descending of [false,true]){
      const list=sortProfilesByCreation(rows,descending);
      assert.deepEqual(selectionRange(list,'first',n),list.slice(0,n).map(p=>p.id));
      assert.deepEqual(selectionRange(list,'last',n),list.slice(-n).map(p=>p.id));
    }
  }
});
test('the first click is number one even after another click or an upward selection',()=>{
  const marked=new Set(['400','3','500']);
  const origin=selectionOrigin(rows,marked);
  assert.equal(origin,399);
  const up=selectionRange(rows,'up',50,origin);
  assert.deepEqual([up.length,up[0],up.at(-1)],[50,'400','351']);
  const down=selectionRange(rows,'down',100,selectionOrigin(rows,new Set(up)));
  assert.deepEqual([down.length,down[0],down.at(-1)],[100,'400','499']);
  marked.delete('400');
  assert.equal(selectionOrigin(rows,marked),2);
});
test('filter and pasted order are respected, a hidden origin is never silently reassigned',()=>{
  const list=filterProfiles(rows,'FB 8\nFB 2\nFB 3\nFB 6','US','all');
  assert.deepEqual(selectionRange(list,'all'),['8','2','6']);
  assert.deepEqual(selectionRange(list,'down',50,1),['2','6']);
  assert.deepEqual(selectionRange(list,'up',100,1),['2','8']);
  const hidden=selectionOrigin(list,new Set(['3','6']));
  assert.equal(hidden,-1);
  assert.deepEqual(selectionRange(list,'up',50,hidden),[]);
  assert.equal(selectionOrigin(list,new Set()),-1);
});
test('never wrap at edges, ignore bad input and keep the original list intact',()=>{
  const small=rows.slice(0,4);
  assert.deepEqual(selectionRange(small,'up',100,0),['1']);
  assert.deepEqual(selectionRange(small,'down',50,3),['4']);
  assert.deepEqual(selectionRange(small,'last',9999),['1','2','3','4']);
  for(const n of [0,-5,1.3,NaN,Infinity,'50'])assert.deepEqual(selectionRange(small,'first',n),[]);
  assert.deepEqual(selectionRange(small,'down',50,4),[]);
  assert.deepEqual(selectionRange([],'last',50),[]);
  assert.deepEqual(small.map(p=>p.id),['1','2','3','4']);
});
