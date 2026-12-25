export function decodeSecret(input){
 if(typeof input!=='string'||input.length>1024)throw Error('Некорректный секрет.');
 const text=input.replace(/[\s-]/g,'').toUpperCase();
 if(!/^[A-Z2-7]+=*$/.test(text))throw Error('Нужен секрет Base32: A–Z и 2–7.');
 const value=text.replace(/=+$/,'');
 if(![0,2,4,5,7].includes(value.length%8))throw Error('Секрет неполный.');
 const bytes=[];let bits=0,buffer=0;
 for(const char of value){buffer=(buffer<<5)|'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(char);bits+=5;if(bits>=8){bits-=8;bytes.push((buffer>>>bits)&255);buffer&=(1<<bits)-1;}}
 if(buffer!==0||bytes.length<10)throw Error('Секрет неполный или некорректный.');
 return new Uint8Array(bytes);
}
export async function createTotpGenerator(secret){
 const raw=decodeSecret(secret);
 const key=await globalThis.crypto.subtle.importKey('raw',raw,{name:'HMAC',hash:'SHA-1'},false,['sign']);
 raw.fill(0);
 return async function generate(timeMs=Date.now()){
  if(!Number.isFinite(timeMs)||timeMs<0)throw Error('Некорректное время.');
  const counter=BigInt(Math.floor(timeMs/30000));
  const message=new Uint8Array(8);new DataView(message.buffer).setBigUint64(0,counter);
  const hmac=new Uint8Array(await globalThis.crypto.subtle.sign('HMAC',key,message));
  const offset=hmac[hmac.length-1]&15;
  const value=((hmac[offset]&127)<<24)|(hmac[offset+1]<<16)|(hmac[offset+2]<<8)|hmac[offset+3];
  return {code:String(value%1000000).padStart(6,'0'),validUntil:(Number(counter)+1)*30000};
 };
}
