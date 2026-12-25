import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFarmInoteLink,mergeFarmHistory,recentFarmInoteLinks} from '../src/farm-profile-history.mjs';
const file=(name)=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');

test('the top FARM Processing uses only current profile history, never the global list',()=>{
 const top=file('FarmControl.tsx');
 assert.match(top,/saved\?\.inoteLinks/);
 assert.match(top,/<FarmInoteLinks items=\{inoteLinks\} run=\{run\} scope="profile"\/>/);
 assert.doesNotMatch(top,/s\?\.farmInoteLinks/);
});

test('the LEFT FARM queue panel renders one unified report containing all actions and inote links',()=>{
 const sidebar=file('FarmQueueControl.tsx');
 assert.match(sidebar,/<FarmReportTable report=\{state\.farmRunReport\}/);
 assert.doesNotMatch(sidebar,/scope="all" selectedCount=/);
 assert.match(file('FarmReportTable.tsx'),/Копировать таблицу/);
 assert.match(file('FarmReportTable.tsx'),/Копировать inote/);
 assert.match(file('FarmReportTable.tsx'),/Сохранить TSV/);
});

test('persisted links stay with their profile, including historical 0.15.250 data',()=>{
 const ids=['pA','pB','pC'];
 const url=(suffix)=>'https://inote.net/'+suffix;
 const map=new Map(ids.map((id,i)=>[id,mergeFarmHistory(null,{inoteLinks:[createFarmInoteLink(id,'run',url('NOTE'+i),100+i)]})]));
 const all=recentFarmInoteLinks(map,ids.map((id,i)=>({id,name:'SET '+(500+i)})));
 assert.equal(all.length,3);
 assert.deepEqual(new Set(all.map(row=>row.profileId)),new Set(ids));
 assert.deepEqual(map.get('pB').inoteLinks.map(row=>row.url),[url('NOTE1')]);
 assert.deepEqual(map.get('pA').inoteLinks.map(row=>row.url),[url('NOTE0')]);
});
