import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFarmRun,mergeFarmActionResults,farmRunInoteLinks,farmReportRows,farmReportTsv} from '../src/farm-run-summary.mjs';
import {createFarmInoteLink,mergeFarmHistory,validInoteUrl,validateFarmInoteCheckpoint} from '../src/farm-profile-history.mjs';
import {FarmQueue,farmPlan} from '../src/farm-queue.mjs';
import {farmWorkerCounters} from '../src/farm-processes.mjs';

const runA='aaaaaaaa-1111-2222-3333-444444444444';
const runB='bbbbbbbb-1111-2222-3333-444444444444';
const ps=[{id:'p3',name:'SET 3'},{id:'p1',name:'SET 1'},{id:'p2',name:'SET 2'}];
const inote=i=>'https://inote.net/IN'+i;
const rentry=i=>'https://rentry.co/RE'+i;
const rec=(profileId,runId,url,at)=>createFarmInoteLink(profileId,runId,url,at);

function getReport(run,history){
 const links=farmRunInoteLinks(history.entries(),ps,run);
 return {links,rows:farmReportRows(run,ps,links)};
}

test('Rentry URL validation rejects unknown hosts, query strings, and malformed links',()=>{
 assert.equal(validInoteUrl(rentry(1)),rentry(1));
 for(const invalid of ['http://rentry.co/X','https://rentry.co.evil.example/X','https://rentry.co/a/b','https://rentry.co/X?edit=1','https://rentry.co/X#top','https://rentry.co/',''])assert.equal(validInoteUrl(invalid),'');
});

test('parallel workers return both note providers to exact matching profiles, latest run only',()=>{
 const histories=new Map();
 for(const [idx,p] of ps.entries()){
  const first=mergeFarmHistory(undefined,{inoteLinks:[rec(p.id,runA,inote(idx),10+idx)]});
  histories.set(p.id,mergeFarmHistory(first,{inoteLinks:[rec(p.id,runA,rentry(idx),20+idx)]}));
 }
 // An older/newer launch must not pollute current report, even when timestamps are more recent.
 histories.set('p1',mergeFarmHistory(histories.get('p1'),{inoteLinks:[rec('p1',runB,rentry('new'),100)]}));
 let run=createFarmRun(runA,['p1','p2','p3'],['inote','rentry']);
 run=mergeFarmActionResults(run,[
  {profileId:'p2',kind:'rentry',status:'success',updatedAt:101},
  {profileId:'p3',kind:'rentry',status:'error',message:'Rentry не выдал ссылку',updatedAt:102},
  {profileId:'p1',kind:'inote',status:'success',updatedAt:103},
 ]);
 const {links,rows}=getReport(run,histories);
 assert.equal(links.length,6);
 assert.deepEqual(rows.map(x=>x.profileId),['p3','p1','p2']);
 assert.equal(rows[1].inoteUrl,inote(1));assert.equal(rows[1].rentryUrl,rentry(1));
 assert.equal(rows[0].cells.rentry.status,'error');assert.equal(rows[2].cells.rentry.status,'success');
 assert.equal(rows.some(row=>row.rentryUrl===rentry('new')),false);
});

test('individual copy buttons select only requested provider; full table and export include both',()=>{
 const run=createFarmRun(runA,['p1','p2'],['fp','inote','rentry']);
 const rows=[{name:'SET 1',cells:{fp:{value:'Готово',status:'success'}},inoteUrl:inote(1),rentryUrl:rentry(1)},{name:'SET 2',cells:{fp:{value:'Ошибка',status:'error',detail:'bad'}},inoteUrl:'',rentryUrl:rentry(2)}];
 const onlyI=farmReportTsv(run,rows,'inote');
 const onlyR=farmReportTsv(run,rows,'rentry');
 const full=farmReportTsv(run,rows,'table');
 assert.deepEqual(onlyI.split('\n')[0].split('\t'),['Профиль','Ссылка inote']);
 assert.deepEqual(onlyR.split('\n')[0].split('\t'),['Профиль','Ссылка rentry']);
 assert.equal(onlyI.includes('rentry.co'),false);
 assert.equal(onlyR.includes('inote.net'),false);
 assert.match(onlyI,/SET 1\thttps:\/\/inote\.net\/IN1/);
 assert.match(onlyR,/SET 2\thttps:\/\/rentry\.co\/RE2/);
 assert.deepEqual(full.split('\n')[0].split('\t'),['Профиль','FP','inote','rentry','Ссылка inote','Ссылка rentry']);
 assert.ok(full.includes(inote(1))&&full.includes(rentry(1)));
 assert.equal(farmReportTsv(run,rows,true).split('\n')[0],'Профиль\tСсылка inote\tСсылка rentry');
 assert.throws(()=>farmReportTsv(run,rows,'unknown'),/Неизвестный формат/);
});

test('Rentry error stays an error and does not start later actions automatically',async t=>{
 const q=new FarmQueue({emit(){},stop(){},createRentry:async()=>{throw Error('Rentry временно недоступен');}});
 t.after(()=>{q.stop();clearTimeout(q.timer);});
 q.start(farmPlan({ids:['p1'],actions:['rentry']},ps));
 clearTimeout(q.timer);await q.tick();clearTimeout(q.timer);
 const s=q.snapshot();
 assert.equal(s.blocked,true);assert.equal(s.paused,true);
 assert.equal(s.index,0);assert.equal(s.actionResults[0].status,'error');
 assert.match(s.results[0].rentryError,/недоступен/);
});

test('Rentry valid link marks completion but invalid link keeps a report error',async t=>{
 for(const [url,good] of [[rentry('OK'),true],['https://example.test/no',false]]){
  const q=new FarmQueue({emit(){},stop(){},createRentry:async()=>url});
  t.after(()=>{q.stop();clearTimeout(q.timer);});
  q.start(farmPlan({ids:['p2'],actions:['rentry']},ps));
  clearTimeout(q.timer);await q.tick();clearTimeout(q.timer);
  assert.equal(q.snapshot().actionResults[0].status,good?'success':'error');
  assert.equal(q.snapshot().results[0].rentryStatus,good?'created':'error');
 }
});

test('worker checkpoint accepts Rentry links for assigned profile and rejects other workers',()=>{
 const note=rec('p1',runA,rentry('OK'),200);
 const checkpoint={version:1,runId:runA,notes:[{profileId:'p1',...note}]};
 assert.equal(validateFarmInoteCheckpoint(checkpoint,runA,['p1'])[0].url,rentry('OK'));
 assert.throws(()=>validateFarmInoteCheckpoint(checkpoint,runA,['p2']),/Чужой профиль/);
 assert.throws(()=>validateFarmInoteCheckpoint(checkpoint,runB,['p1']),/Некорректный результат/);
});

test('ten-window monitor counts status without confusing paused, help and stopped for errors',()=>{
 const statuses=['completed','completed','completed','running','running','saving','booting','error','waiting','stopped'];
 const stats=farmWorkerCounters(statuses.map(status=>({status})));
 assert.deepEqual(stats,{total:10,working:4,completed:3,errors:1,paused:1,needsHelp:0,stopped:1});
 assert.equal(farmWorkerCounters([{status:'waiting',needsHelp:true},{status:'waiting',blocked:true}]).needsHelp,2);
 assert.equal(farmWorkerCounters([]).total,0);
});

test('Rentry-only report copy uses 60-second sensitive clipboard path',()=>{
 const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
 const handler=source.slice(source.indexOf("if(action==='farm-report-copy'||action==='farm-report-export')"),source.indexOf("if(action==='farm-inote-copy')"));
 assert.match(handler,/else copySensitive\(content\)/);
 assert.match(source,/setTimeout\(\(\)=>\{if\(token===clipToken&&clipboard\.readText\(\)===text\)clipboard\.clear\(\);\},60_000\)/);
});
