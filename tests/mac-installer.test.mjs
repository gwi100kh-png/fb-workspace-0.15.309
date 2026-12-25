import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,rmdirSync,existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {imageName,verifyApp,verifyImage} from '../scripts/mac-installer.mjs';

const opts={version:'1.2.3',appId:'local.fbworkspace.desktop',arch:'arm64'};
function pretend(cmd,args) {
  if(cmd.endsWith('/PlistBuddy')) return ({'Print :CFBundleIdentifier':opts.appId,'Print :CFBundleShortVersionString':opts.version,'Print :CFBundleExecutable':'FB Workspace'})[args[1]];
  if(cmd.endsWith('/lipo')) return 'arm64';
  return '';
}

test('installer commands use checked packaging and lockfile, app and package versions match',()=>{
  const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
  const p=JSON.parse(read('package.json')),lock=JSON.parse(read('package-lock.json'));
  assert.equal(p.version,lock.version);
  assert.equal(p.version,lock.packages[''].version);
  assert.match(p.version,/^\d+\.\d+\.\d+$/);
  assert.match(p.releaseDate,/^\d{4}-\d{2}-\d{2}$/);
  assert.ok(p.releaseNote?.trim());
  assert.ok(read('src/main.ts').includes("version:BUILD,releaseDate:BUILD_DATE,releaseNote}=require('../package.json')"));
  for (const cmd of ['installer:apple','installer:intel','installer:both']) {
    assert.match(p.scripts[cmd],/scripts\/build-mac\.mjs (arm64|x64|both)$/);
  }
  assert.equal(p.build.mac.forceCodeSigning,true);
  assert.equal(imageName('1.2.3','x64'),'FB-Workspace-1.2.3-x64.dmg');
  assert.match(imageName('1.2.3','arm64',true),/-LOCAL\.dmg$/);
  assert.throws(()=>imageName('1.2.3','intel'));
});
test('build and upload never request Apple credentials or submit installers',()=>{
  const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
  const mac=JSON.parse(read('package.json')).build.mac;
  assert.equal(mac.notarize,false);
  assert.equal(mac.identity,'-');
  for(const name of ['build-mac','mac-installer','publish-update','ci-release']) {
    assert.doesNotMatch(read('scripts/'+name+'.mjs'),/notarytool|notarizeImage|stapler|APPLE_TEAM_ID|MAC_CERTIFICATE/);
  }
  assert.match(read('scripts/build-mac.mjs'),/notarize:false/);
});
test('rejects wrong executable, mismatched Electron framework, app ID, version or broken signature',()=>{
  verifyApp('/example.app',opts,pretend);
  assert.throws(()=>verifyApp('/example.app',{...opts,arch:'x64'},pretend),/x86_64/);
  verifyApp('/example.app',{...opts,arch:'x64'},(cmd,args)=>cmd.endsWith('/lipo')?'x86_64':pretend(cmd,args));
  assert.throws(()=>verifyApp('/example.app',opts,(cmd,args)=>args.at(-1).endsWith('/Electron Framework')?'x86_64':pretend(cmd,args)),/x86_64/);
  for(const key of ['version','appId']) assert.throws(()=>verifyApp('/example.app',{...opts,[key]:'bad'},pretend));
  assert.throws(()=>verifyApp('/example.app',opts,(cmd,args)=>{
    if(args.includes('--deep')) throw Error('Squirrel.framework');
    return pretend(cmd,args);
  }),/Squirrel/);
});
test('mounted image checked read-only and detached even on wrong architecture',()=>{
  let mount,detached=false;
  assert.throws(()=>verifyImage('a.dmg',{...opts,arch:'x64'},(cmd,args)=>{
    if(args[0]==='attach') {
      assert.ok(args.includes('-readonly'));
      mount=args[args.indexOf('-mountpoint')+1];
      mkdirSync(join(mount,'FB Workspace.app'));
    }
    if(args[0]==='detach') {
      assert.equal(args[1],mount);
      rmdirSync(join(mount,'FB Workspace.app'));
      detached=true;
    }
    return pretend(cmd,args);
  }),/x86_64/);
  assert.ok(detached);
  assert.equal(existsSync(mount),false);
});
