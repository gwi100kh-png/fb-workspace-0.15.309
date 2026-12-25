import {writeFileSync} from 'node:fs';
const input=process.argv[2];if(!input)throw Error('Пример: npm run configure:crm -- https://crm.example.com');
const url=new URL(input);
if(url.username||url.password||url.search||url.hash||url.pathname!=='/'||(url.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname)))throw Error('Укажи HTTPS адрес без пути, например https://crm.example.com. Для локальной проверки можно http://127.0.0.1:8787.');
writeFileSync('crm-config.json',JSON.stringify({url:url.origin},null,2)+'\n');console.log('CRM настроена: '+url.origin);
