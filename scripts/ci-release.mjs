import {spawnSync} from 'node:child_process';
import {createReadStream} from 'node:fs';
import {lstat, mkdtemp, readFile, rm, writeFile, appendFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {newerVersion, validVersion, validateRelease} from '../src/desktop-updates.mjs';
import {imageName} from './mac-installer.mjs';

const arches=['x64','arm64'];
const bucket='crm-fb-updates';
const latest='latest.json';
function versionCheck(v) {
  if(!validVersion(v)) throw Error('Invalid desktop version.');
}
async function digest(file) {
  const info=await lstat(file);
  if(!info.isFile() || !info.size || info.size>536870912) throw Error('Invalid DMG size or file type.');
  const hash=createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return {size:info.size,sha256:hash.digest('hex')};
}
export async function makeManifest(metadata, directory) {
  const {version,releaseNote}=metadata;
  versionCheck(version);
  const files={};
  for (const arch of arches) files[arch]=await digest(join(directory,imageName(version,arch)));
  if(files.x64.sha256===files.arm64.sha256) throw Error('The two installers are identical.');
  const manifest={version,notes:String(releaseNote||'').slice(0,2000),files};
  if(Buffer.byteLength(JSON.stringify(manifest))>16384) throw Error('Manifest too large.');
  return manifest;
}

// Only the standard R2 endpoint is allowed. No credentials in subprocess arguments.
export function storage(account, invoke=spawnSync) {
  if(!/^[a-f0-9]{32}$/i.test(account||'')) throw Error('Invalid R2_ACCOUNT_ID.');
  const endpoint='https://'+account+'.r2.cloudflarestorage.com';
  function call(operation,key,args) {
    const result=invoke('aws',['--endpoint-url',endpoint,'--region','auto','--no-cli-pager',
      '--output','json','s3api',operation,'--bucket',bucket,'--key',key,...args],{
      encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true',
        AWS_REQUEST_CHECKSUM_CALCULATION:'when_required',AWS_RESPONSE_CHECKSUM_VALIDATION:'when_required'}
    });
    if(result.error) throw result.error;
    if(result.status===0) return JSON.parse(result.stdout||'{}');
    if(operation==='get-object' && /\(NoSuchKey\)/.test(result.stderr)) return null;
    if(operation==='put-object' && /\((PreconditionFailed|412)\)/.test(result.stderr)) return false;
    const code=result.stderr.match(/\(([A-Za-z0-9]+)\)/)?.[1]||result.status;
    throw Error('R2 '+operation+' '+key+' failed ('+code+').');
  }
  return {
    get:(key,file)=>call('get-object',key,[file]),
    put:(key,file,etag)=>call('put-object',key,['--body',file,'--content-type',
      key===latest?'application/json':'application/x-apple-diskimage',
      ...(etag?['--if-match',etag]:['--if-none-match','*'])])
  };
}
async function current(store, temp) {
  const file=join(temp,'current.json');
  const response=await store.get(latest,file);
  if(response===null) return null;
  if(!response.ETag || (await lstat(file)).size>16384) throw Error('Invalid current R2 manifest.');
  const m=JSON.parse(await readFile(file,'utf8'));
  for(const arch of arches) validateRelease(m,arch);
  return {version:m.version,etag:response.ETag};
}
export async function release({metadata,directory,store,temp,checkOnly=false}) {
  const {version}=metadata;
  versionCheck(version);
  const old=await current(store,temp);
  if(old && !newerVersion(version,old.version)) return 'skip';
  if(checkOnly) return 'build';
  const manifest=await makeManifest(metadata,directory);
  // Recompute after the artifact transfer. This file came from the signing job.
  const recorded=await readFile(join(directory,'verified.json'),'utf8');
  if(recorded!==JSON.stringify(manifest)) throw Error('Artifact differs from verified macOS build.');
  for(const arch of arches) {
    const name=imageName(version,arch), key='releases/'+version+'/'+name;
    // Never replace a versioned object. A retry may reuse identical bytes.
    await store.put(key,join(directory,name),null);
    const copy=join(temp,name);
    if(!(await store.get(key,copy))) throw Error('Missing R2 file: '+name);
    const remote=await digest(copy);
    if(remote.sha256!==manifest.files[arch].sha256 || remote.size!==manifest.files[arch].size)
      throw Error('R2 verification failed or version collision: '+name);
    await rm(copy);
  }
  const file=join(temp,'publish.json');
  await writeFile(file,JSON.stringify(manifest));
  if(!await store.put(latest,file,old?.etag)) throw Error('Another release changed latest.json. Publication stopped.');
  const after=await current(store,temp);
  if(after?.version!==version || (await readFile(join(temp,'current.json'),'utf8'))!==JSON.stringify(manifest))
    throw Error('Published release could not be confirmed.');
  return 'published';
}
async function main() {
  const mode=process.argv[2];
  const metadata=JSON.parse(await readFile('package.json','utf8'));
  const directory=resolve('release');
  if(mode==='record') {
    await writeFile(join(directory,'verified.json'),JSON.stringify(await makeManifest(metadata,directory)));
    return;
  }
  if(!['check','publish'].includes(mode)) throw Error('Expected check, record or publish.');
  const temp=await mkdtemp(join(tmpdir(),'fbw-r2-'));
  try {
    const result=await release({metadata,directory,temp,store:storage(process.env.R2_ACCOUNT_ID),checkOnly:mode==='check'});
    const message='FB Workspace '+metadata.version+' — '+result;
    console.log(message);
    if(process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT,'result='+result+'\n');
    if(process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY,message+'\n');
  } finally {await rm(temp,{recursive:true,force:true});}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await main();
