import test from 'node:test';
import assert from 'node:assert/strict';
import {GeoRunner} from '../src/geo-runner.mjs';
import {createFarmSnapshot} from '../src/farm-controls.mjs';
test('GEO publishes progress, manual pause and stop to shared Farm log',()=>{
 const geo=new GeoRunner({emit(){}}),snapshot=createFarmSnapshot();
 const job={profileId:'p',phase:'current-open',city:{name:'Chicago'},results:[]};
 geo.jobs.set('p',job);geo.publish(job,'Настраиваем город');
 const runners=[['GEO',geo]];
 assert.equal(snapshot('p',runners).entries[0].kind,'GEO');
 geo.pause('p','Нужна помощь');assert.equal(snapshot('p',runners).active.paused,true);
 assert.equal(snapshot('other',runners).entries.length,0);
 geo.stop('p','Остановлено');const result=snapshot('p',runners);
 assert.equal(result.active,undefined);assert.equal(result.entries.at(-1).message,'Остановлено');
});
