// Ten largest Australian Significant Urban Areas (ABS classification).
// Regional population 2024–25, released 31 March 2026.
// Combined urban areas use their principal city's Facebook place name.
export const GEO_SOURCE='https://www.abs.gov.au/statistics/people/population/regional-population/2024-25';
export const AU_CITIES=[
 {name:'Melbourne',region:'Victoria',code:'VIC',area:'Melbourne'},
 {name:'Sydney',region:'New South Wales',code:'NSW',area:'Sydney'},
 {name:'Brisbane',region:'Queensland',code:'QLD',area:'Brisbane'},
 {name:'Perth',region:'Western Australia',code:'WA',area:'Perth'},
 {name:'Adelaide',region:'South Australia',code:'SA',area:'Adelaide'},
 {name:'Gold Coast',region:'Queensland',code:'QLD',area:'Gold Coast – Tweed Heads'},
 {name:'Newcastle',region:'New South Wales',code:'NSW',area:'Newcastle – Maitland'},
 {name:'Canberra',region:'Australian Capital Territory',code:'ACT',area:'Canberra – Queanbeyan'},
 {name:'Sunshine Coast',region:'Queensland',code:'QLD',area:'Sunshine Coast'},
 {name:'Central Coast',region:'New South Wales',code:'NSW',area:'Central Coast'}
];
export const US_CITIES=[
 {name:'New York',region:'New York',code:'NY',area:'New York'},
 {name:'Los Angeles',region:'California',code:'CA',area:'Los Angeles'},
 {name:'Chicago',region:'Illinois',code:'IL',area:'Chicago'},
 {name:'Houston',region:'Texas',code:'TX',area:'Houston'},
 {name:'Phoenix',region:'Arizona',code:'AZ',area:'Phoenix'},
 {name:'Philadelphia',region:'Pennsylvania',code:'PA',area:'Philadelphia'},
 {name:'San Antonio',region:'Texas',code:'TX',area:'San Antonio'},
 {name:'San Diego',region:'California',code:'CA',area:'San Diego'},
 {name:'Dallas',region:'Texas',code:'TX',area:'Dallas'},
 {name:'Austin',region:'Texas',code:'TX',area:'Austin'}
];
export const COUNTRIES={
 AU:{label:'Австралия',cities:AU_CITIES,terms:['Australia','Australian','Австралия','Австралии'],search:'Australia'},
 US:{label:'США',cities:US_CITIES,terms:['United States','USA','US','America','Америка','США'],search:'United States'}
};
export function geoFields(data){
 if(!data||typeof data.profileId!=='string'||!data.profileId)throw Error('Выбери профиль.');
 if(!COUNTRIES[data.country])throw Error('Доступны Австралия (AU) и США (US).');
 for(const key of ['cityGroups','countryGroups'])if(!Number.isInteger(data[key])||data[key]<0||data[key]>10)throw Error('Число групп: от 0 до 10 для города и страны.');
 return {profileId:data.profileId,country:data.country,cityGroups:data.cityGroups,countryGroups:data.countryGroups};
}
export function groupURL(value){
 try{const u=new URL(value);if(u.protocol!=='https:'||!['www.facebook.com','web.facebook.com','facebook.com'].includes(u.hostname)||u.username||u.password||u.port)return null;
 const id=u.pathname.match(/^\/groups\/([a-zA-Z0-9._-]+)\/?$/)?.[1];
 if(!id||['feed','discover','joins','create','search','notifications'].includes(id.toLowerCase()))return null;
 return 'https://www.facebook.com/groups/'+id+'/';}catch{return null;}
}
export function memberCount(text){
 const match=String(text).replace(/\u00a0/g,' ').match(/([\d][\d\s.,]*?)\s*(k|m|тыс\.?|млн\.?|million|thousand)?\s*(?:members?|участник[а-я]*|участниц[а-я]*)/i);
 if(!match)return 0;
 const suffix=(match[2]||'').toLowerCase(),raw=match[1].replace(/\s/g,'');
 const n=Number(suffix?raw.replace(',','.'):raw.replace(/[.,]/g,''));
 return Number.isFinite(n)?Math.round(n*(/^(m|млн|million)/.test(suffix)?1e6:suffix?1e3:1)):0;
}
export function rankGroups(items,scope,city,seen=[],country='AU'){
 const used=new Set(seen),result=[];
 const meta=COUNTRIES[country]||COUNTRIES.AU;
 for(const item of items){
  const url=groupURL(item.url);if(!url||used.has(url)||typeof item.name!=='string')continue;
  const name=item.name.replace(/\s+/g,' ').trim().slice(0,180);
  const terms=scope==='city'?[city.name]:meta.terms;
  if(!terms.some(term=>name.toLowerCase().includes(term.toLowerCase())))continue;
  const members=memberCount(item.description);if(!members)continue;
  used.add(url);result.push({url,name,members,scope});
 }
 return result.sort((a,b)=>b.members-a.members||a.name.localeCompare(b.name));
}
export function groupSearch(scope,city,country='AU'){
 const meta=COUNTRIES[country]||COUNTRIES.AU;
 const q=scope==='city'?`${city.name} ${city.region} ${meta.search}`:meta.search;
 return 'https://www.facebook.com/search/groups/?q='+encodeURIComponent(q);
}
