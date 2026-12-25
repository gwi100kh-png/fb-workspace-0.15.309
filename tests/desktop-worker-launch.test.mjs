import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {desktopWorkerLaunch} from '../src/desktop-worker-launch.mjs';
for(const defaultApp of [false,true])test(defaultApp?'development worker keeps entry point and session environment':'packaged workers launch concurrently beside a real ASAR file',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'desktop-launch-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const entry=join(dir,defaultApp?'entry.cjs':'app.asar');
 const code="require('fs').writeFileSync('ready.json',JSON.stringify({cwd:process.cwd(),args:process.argv.slice(2),launch:process.env.FBW_CRM_LAUNCH_ID}));";
 writeFileSync(entry,defaultApp?code:'placeholder archive');
 const executable=join(dir,'Desktop App');writeFileSync(executable,'#!/usr/bin/env node\n'+code,{mode:0o700});
 const env={...process.env,FBW_CRM_LAUNCH_ID:'test-current-launch'};
 await Promise.all(Array.from({length:5},async(_,i)=>{
  const root=join(dir,'window '+i);mkdirSync(root);const bootstrapPath=join(root,'bootstrap.json');writeFileSync(bootstrapPath,'{}');
  const launch=desktopWorkerLaunch({execPath:defaultApp?process.execPath:executable,appPath:entry,defaultApp,dataDirectory:root,bootstrapPath,env});
  await new Promise((resolve,reject)=>{const child=spawn(launch.command,launch.args,launch.options);child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error('exit '+code)));});
  const result=JSON.parse(readFileSync(join(root,'ready.json')));assert.equal(result.cwd,root);assert.deepEqual(result.args,['--fbw-farm-worker='+bootstrapPath]);assert.equal(result.launch,'test-current-launch');
 }));
});
