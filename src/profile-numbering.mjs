// Increment the first number and preserve the surrounding text and leading zeroes.
export function numberedProfileName(value,index=0){
 const base=String(value).trim()||'FB';
 if(!Number.isSafeInteger(index)||index<0)throw Error('Некорректный номер профиля.');
 const match=/\d+/.exec(base);
 if(!match)return `${base} ${index+1}`;
 const next=(BigInt(match[0])+BigInt(index)).toString().padStart(match[0].length,'0');
 return base.slice(0,match.index)+next+base.slice(match.index+match[0].length);
}
