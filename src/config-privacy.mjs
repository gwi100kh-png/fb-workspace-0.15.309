import {createHash} from 'node:crypto';
// The disk envelope is deliberately distinct from version 1. Old clients
// must reject it rather than silently saving profiles with missing fields.
const privateKeys=['login','password','accountData'];
function locked(){
 return Object.assign(Error('Не удалось проверить защищённые данные профилей. Проверь доступ к связке ключей macOS. Исходный файл не заменён.'),{code:'PROFILE_STORAGE'});
}
export function configPrivacy(storage){
 // Cache only ciphertext. Unrelated tab updates do not need a new encryption.
 const previous=new WeakMap();
 function available(){
  if(!storage.isEncryptionAvailable()||(process.platform==='linux'&&storage.getSelectedStorageBackend?.()==='basic_text'))throw locked();
 }
 function seal(text){
  available();
  const bytes=storage.encryptString(text);
  if(!bytes.length||storage.decryptString(bytes)!==text)throw locked();
  return bytes.toString('base64');
 }
 function encode(config){
  const confidential=[];
  const profiles=config.profiles.map(profile=>{
   const copy={...profile},values={};
   for(const k of privateKeys){
    if(Object.hasOwn(copy,k)&&copy[k]!==undefined){
     if(typeof copy[k]!=='string')throw locked();
     values[k]=copy[k];delete copy[k];
    }
   }
   if(Object.values(values).some(Boolean))confidential.push([profile.id,values]);
   else return profile;
   return copy;
  });
  if(!confidential.length)return config;
  try{
   available();
   const serialized=JSON.stringify(confidential);
   const cached=previous.get(config.profiles);
   const digest=createHash('sha256').update(serialized).digest('hex');
   const encrypted=cached?.digest===digest?cached.encrypted:seal(serialized);
   previous.set(config.profiles,{digest,encrypted});
   return {version:2,settings:{...config,protectedProfiles:true,profiles},protectedRows:encrypted};
  }catch{throw locked();}
 }
 function decode(file){
  if(file?.version!==2){
   if(file?.protectedRows!==undefined||file?.settings?.protectedProfiles)throw locked();
   return file;
  }
  try{
   available();
   const text=storage.decryptString(Buffer.from(file.protectedRows,'base64'));
   const fields=JSON.parse(text),map=new Map(fields);
   if(!Array.isArray(fields)||!fields.length||map.size!==fields.length||file.settings?.version!==1||!file.settings.protectedProfiles)throw locked();
   const profiles=file.settings.profiles.map(row=>{
    if(privateKeys.some(k=>row[k]))throw locked();
    if(!map.has(row.id))return row;
    const values=map.get(row.id);map.delete(row.id);
    if(!values||!Object.keys(values).length||!Object.entries(values).every(([k,v])=>privateKeys.includes(k)&&typeof v==='string'))throw locked();
    return {...row,...values};
   });
   if(map.size)throw locked();
   return {...file.settings,profiles};
  }catch{throw locked();}
 }
 return {encode,decode};
}
