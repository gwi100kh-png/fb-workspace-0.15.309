import {mkdir, mkdtemp, readFile, rename, rm, stat} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {createRequire} from 'node:module';
import {cpu, imageName, verifyApp, verifyImage} from './mac-installer.mjs';

const [target, mode, ...extra]=process.argv.slice(2);
if (process.platform!=='darwin') throw Error('Для сборки DMG нужен Mac.');
if (extra.length || (mode!==undefined && mode!=='--local')) throw Error('Неверные параметры сборки.');
const arches=target==='both'?['x64','arm64']:[target];
arches.forEach(cpu);
const local=mode==='--local';
const {version,build:{appId}}=JSON.parse(await readFile('package.json','utf8'));
console.log('Локальная подпись ad hoc. Установщики не отправляются в Apple.');
const {build,Platform,Arch}=createRequire(import.meta.url)('electron-builder');
const destination=resolve(local?'release-local':'release');
await mkdir(destination,{recursive:true});
const staging=await mkdtemp(join(destination,'.pending-'));
const ready=[];
try {
  for(const arch of arches) {
    const options={appId,version,arch};
    const name=imageName(version,arch,local);
    const image=join(staging,name);
    let checked=false;
    await build({
      targets:Platform.MAC.createTarget('dmg',Arch[arch]),
      publish:'never',
      config:{
        directories:{output:staging},
        artifactName:name,
        mac:{identity:'-',notarize:false,hardenedRuntime:false,
          type:'distribution',forceCodeSigning:true,strictVerify:true},
        dmg:{sign:false,format:'UDZO',writeUpdateInfo:false},
        afterSign: async ({appOutDir})=>{
          verifyApp(join(appOutDir,'FB Workspace.app'),options);
          checked=true;
        }
      }
    });
    if (!checked) throw Error('Пропущена проверка подписи перед упаковкой: '+arch);
    if (!(await stat(image)).isFile()) throw Error('Нет файла '+name);
    verifyImage(image,options);
    ready.push({image,name});
    console.log('Проверено: '+name);
  }
  // Keep failed builds out of the installation and publication directories.
  for (const {image,name} of ready) await rename(image,join(destination,name));
  console.log('Готово: '+destination);
} finally {
  await rm(staging,{recursive:true,force:true});
}
