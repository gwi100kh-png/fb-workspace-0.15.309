import test from 'node:test';
import assert from 'node:assert/strict';
import {
 validInoteUrl,createFarmInoteLink,normalizeFarmHistory,mergeFarmHistory,
 recentFarmInoteLinks,validateFarmInoteCheckpoint
} from '../src/farm-profile-history.mjs';
const run='aaaaaaaa-1111-2222-3333-444444444444';
const url=(s)=>'https://inote.net/'+s;

test('inote URLs have an exact safe origin, no query, redirects, paths or injected text',()=>{
 assert.equal(validInoteUrl(url('ABC123')),url('ABC123'));
 for(const bad of ['https://inote.net.evil.com/A','http://inote.net/A','https://inote.net/A?x=1','https://inote.net/A/B','https://inote.net/A#tag','https://inote.net/A\nsecret',''])
  assert.equal(validInoteUrl(bad),'');
});

test('links from three child windows remain attached to the right profile and are available together',()=>{
 const profiles=[{id:'p1',name:'SET 599'},{id:'p2',name:'SET 598'},{id:'p3',name:'SET 596'}];
 const histories=new Map();
 for(const [index,p] of profiles.entries()){
  const note=createFarmInoteLink(p.id,run,url('abc'+index),1000+index);
  histories.set(p.id,mergeFarmHistory(undefined,{inoteLinks:[note]}));
 }
 assert.deepEqual(recentFarmInoteLinks(histories,profiles).map(n=>[n.name,n.url]),[
  ['SET 596',url('abc2')],['SET 598',url('abc1')],['SET 599',url('abc0')]
 ]);
});

test('replayed worker result and checkpoint do not duplicate a link',()=>{
 const n=createFarmInoteLink('p1',run,url('abc'),1000);
 const one=mergeFarmHistory(undefined,{inoteLinks:[n]});
 const twice=mergeFarmHistory(one,{inoteLinks:[n]});
 assert.deepEqual(twice,one);
 assert.equal(twice.inoteLinks.length,1);
 const withNewTask=mergeFarmHistory(twice,{entries:[{id:'next',kind:'GEO',message:'done',at:2000}]});
 assert.deepEqual(withNewTask.inoteLinks,[n]);
});

test('two different runs are stored without destroying earlier links',()=>{
 const n1=createFarmInoteLink('p1',run,url('old'),1000);
 const n2=createFarmInoteLink('p1','bbbbbbbb-1111-2222-3333-444444444444',url('new'),2000);
 const merged=mergeFarmHistory({inoteLinks:[n1]},{inoteLinks:[n2]});
 assert.deepEqual(merged.inoteLinks.map(x=>x.url),[url('old'),url('new')]);
});

test('checkpoint contains only preassigned profiles and the correct run',()=>{
 const note=createFarmInoteLink('p1',run,url('good'),1000);
 const checkpoint={version:1,runId:run,notes:[{profileId:'p1',...note},{profileId:'p1',...note}]};
 assert.equal(validateFarmInoteCheckpoint(checkpoint,run,['p1']).length,1);
 assert.throws(()=>validateFarmInoteCheckpoint(checkpoint,run,['p2']),/Чужой профиль/);
 assert.throws(()=>validateFarmInoteCheckpoint(checkpoint,'other',['p1']),/Некорректный результат/);
 assert.throws(()=>validateFarmInoteCheckpoint({...checkpoint,notes:[{profileId:'p1',...note,url:'https://evil.net/abc'}]},run,['p1']),/Некорректная ссылка/);
});

test('history limits note count but retains all ten simultaneous results',()=>{
 const notes=Array.from({length:100},(_,i)=>createFarmInoteLink('a','run',url('N'+i),i));
 const history=normalizeFarmHistory({inoteLinks:notes});
 assert.equal(history.inoteLinks.length,50);
 assert.equal(history.inoteLinks[0].url,url('N50'));
 const map=new Map(Array.from({length:10},(_,i)=>['p'+i,{inoteLinks:[createFarmInoteLink('p'+i,run,url('P'+i),i)]}]));
 assert.equal(recentFarmInoteLinks(map,Array.from(map.keys(),id=>({id,name:id}))).length,10);
});
