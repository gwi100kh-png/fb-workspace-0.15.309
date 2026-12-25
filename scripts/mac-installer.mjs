import {execFileSync} from 'node:child_process';
import {mkdtempSync, rmdirSync, lstatSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

export function run(program, args) {
  return execFileSync(program, args, {encoding:'utf8', stdio:['ignore','pipe','inherit']}).trim();
}

export function cpu(arch) {
  if (arch === 'arm64') return 'arm64';
  if (arch === 'x64') return 'x86_64';
  throw Error('Неизвестная архитектура: '+arch);
}

export function imageName(version, arch, local=false) {
  cpu(arch);
  return 'FB-Workspace-'+version+'-'+arch+(local?'-LOCAL':'')+'.dmg';
}

// The same checks run before packaging and on the read-only mounted image.
export function verifyApp(app, {version, arch, appId}, execute=run) {
  const expected=cpu(arch);
  const plist=join(app,'Contents','Info.plist');
  const read=key=>execute('/usr/libexec/PlistBuddy',['-c','Print :'+key,plist]);
  if (read('CFBundleIdentifier')!==appId || read('CFBundleShortVersionString')!==version ||
      read('CFBundleExecutable')!=='FB Workspace') throw Error('В DMG неверное приложение или версия: '+app);
  const main=join(app,'Contents','MacOS','FB Workspace');
  const framework=join(app,'Contents','Frameworks','Electron Framework.framework','Electron Framework');
  for(const file of [main,framework]) {
    const actual=execute('/usr/bin/lipo',['-archs',file]);
    if (actual!==expected) throw Error(file+': ожидалось '+expected+', получено '+actual);
  }
  execute('/usr/bin/codesign',['--verify','--deep','--strict','--verbose=2',app]);
}

export function verifyImage(image, options, execute=run) {
  const mount=mkdtempSync(join(tmpdir(),'fbw-verify-'));
  let attached=false;
  try {
    execute('/usr/bin/hdiutil',['attach','-readonly','-nobrowse','-noautoopen','-mountpoint',mount,image]);
    attached=true;
    const app=join(mount,'FB Workspace.app');
    if (!lstatSync(app).isDirectory()) throw Error('В образе нет папки FB Workspace.app');
    verifyApp(app,options,execute);
  } finally {
    if (attached) execute('/usr/bin/hdiutil',['detach',mount]);
    // Never recursively delete a mount point, even when detach fails.
    rmdirSync(mount);
  }
}
