import {build} from 'esbuild';
import {mkdir,copyFile,readFile} from 'node:fs/promises';
let crmURL=process.env.FBW_CRM_URL;
if(!crmURL){try{crmURL=JSON.parse(await readFile('crm-config.json','utf8')).url;}catch{}}
if(!crmURL)throw Error('Укажи адрес CRM: npm run configure:crm -- https://адрес-твоей-crm');
const endpoint=new URL(crmURL);
if(endpoint.username||endpoint.password||endpoint.search||endpoint.hash||endpoint.pathname!=='/'||(endpoint.protocol!=='https:'&&!['127.0.0.1','localhost','[::1]'].includes(endpoint.hostname)))throw Error('Нужен HTTPS адрес CRM без пути. HTTP разрешён только для localhost.');
const crmDefine={FBW_CRM_URL:JSON.stringify(endpoint.origin)};
await mkdir('dist',{recursive:true});
await build({entryPoints:['src/main.ts'],define:crmDefine,bundle:true,platform:'node',format:'cjs',external:['electron'],outfile:'dist/main.cjs'});
await build({entryPoints:['src/preload.ts'],bundle:true,platform:'node',format:'cjs',external:['electron'],outfile:'dist/preload.cjs'});
await build({entryPoints:['src/ui.tsx'],bundle:true,platform:'browser',outfile:'dist/ui.js'});
await copyFile('src/index.html','dist/index.html');
await build({entryPoints:['src/studio-entry.tsx'],bundle:true,platform:'browser',outfile:'dist/studio.js'});
await copyFile('src/studio.html','dist/studio.html');
await copyFile('src/studio.css','dist/studio.css');

await build({entryPoints:['src/crm-preload.ts'],bundle:true,platform:'node',format:'cjs',external:['electron'],outfile:'dist/crm-preload.cjs'});
for(const file of ['crm-login.html','crm-login.css','crm-login.js'])await copyFile('src/'+file,'dist/'+file);

await copyFile('assets/icon.png','dist/icon.png');
