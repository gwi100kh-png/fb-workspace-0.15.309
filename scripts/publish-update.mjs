import {createReadStream} from 'node:fs';
import {readFile,stat,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {verifyImage} from './mac-installer.mjs';
const args=process.argv.slice(2),dry=args.includes('--dry-run');
const {version,releaseNote,build:{appId}}=JSON.parse(await readFile('package.json','utf8'));
if(!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version))throw Error('Неверная версия в package.json');
if(process.platform!=='darwin')throw Error('Для проверки и публикации DMG нужен Mac.');
const bucket='crm-fb-updates',files={},uploads=[];
// Validate both DMGs before uploading anything. latest.json is always published last.
for(const arch of ['x64','arm64']){
 const name=`FB-Workspace-${version}-${arch}.dmg`,file=resolve('release',name),info=await stat(file);
 if(!info.isFile()||info.size<=0||info.size>536870912)throw Error('Неверный DMG: '+name);
 verifyImage(file,{version,arch,appId});
 const hash=createHash('sha256');for await(const chunk of createReadStream(file))hash.update(chunk);
 files[arch]={size:info.size,sha256:hash.digest('hex')};uploads.push({key:`releases/${version}/${name}`,file});
}
const manifest=JSON.stringify({version,notes:String(releaseNote||'').slice(0,2000),files},null,2)+'\n';
if(dry){console.log(manifest);console.log('Проверено. Ничего не опубликовано.');process.exit(0);}
const temp=await mkdtemp(join(tmpdir(),'fbw-update-'));
try{
 const file=join(temp,'latest.json');await writeFile(file,manifest);uploads.push({key:'latest.json',file});
 for(const item of uploads){console.log('Публикуем '+item.key);execFileSync('npx',['--yes','wrangler@4','r2','object','put',bucket+'/'+item.key,'--remote','--file',item.file],{stdio:'inherit'});}
 console.log('Обновление '+version+' опубликовано. Сотрудники могут нажать «Проверить обновления».');
}finally{await rm(temp,{recursive:true,force:true});}
