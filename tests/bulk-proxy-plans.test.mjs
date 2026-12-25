import test from 'node:test';
import assert from 'node:assert/strict';
import {bulkProxyPlans} from '../src/bulk-proxy-plans.mjs';
const saved=['a','b','c'].map(id=>({id,proxy:{server:'http://'+id+':8080',username:id}}));
test('cycles proxies in selection order, independently for each profile',()=>{
 const plans=bulkProxyPlans({proxyChoice:'pool',proxyIds:['c','a']},saved,5);
 assert.deepEqual(plans.map(p=>p.id),['c','a','c','a','c']);
 plans[0].proxy.username='changed';assert.equal(plans[2].proxy.username,'c');assert.equal(saved[2].proxy.username,'c');
});
test('keep and removal are distinct; no selection never silently removes proxies',()=>{
 assert.equal(bulkProxyPlans({proxyChoice:''},saved,3),undefined);
 assert.deepEqual(bulkProxyPlans({proxyChoice:'none'},saved,3),[{},{},{}]);
 assert.throws(()=>bulkProxyPlans({proxyChoice:'pool',proxyIds:[]},saved,3));
});
test('validates every selected proxy before returning an assignment plan',()=>{
 assert.throws(()=>bulkProxyPlans({proxyChoice:'pool',proxyIds:['a','deleted']},saved,1));
 assert.deepEqual(bulkProxyPlans({proxyChoice:'b'},saved,2).map(p=>p.id),['b','b']);
 assert.deepEqual(bulkProxyPlans({proxyChoice:'pool',proxyIds:['a','a','b']},saved,3).map(p=>p.id),['a','b','a']);
});
