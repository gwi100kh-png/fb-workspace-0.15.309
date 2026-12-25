import {numberedProfileName} from './profile-numbering.mjs';

export function selectedRows(visible,ordered,checked,includeHidden=false){
 const rows=visible.filter(row=>checked.has(row.id));
 const visibleCount=rows.length;
 const hiddenCount=Math.max(0,checked.size-visibleCount);
 if(includeHidden&&hiddenCount){
  const shown=new Set(rows.map(p=>p.id));
  for(const p of ordered)if(checked.has(p.id)&&!shown.has(p.id))rows.push(p);
 }
 return {rows,visibleCount,hiddenCount};
}

export function checkedGeo(value){
 if(value===undefined||value===''||value==='__clear')return value;
 if(typeof value!=='string'||!/^[a-zA-Z]{2}$/.test(value))throw Error('Гео должно содержать две латинские буквы. Можно оставить поле пустым.');
 return value.toUpperCase();
}

export function batchNames(template,count){
 const names=Array.from({length:count},(_,i)=>numberedProfileName(template,i));
 if(names.some(name=>name.length>60))throw Error('Название с номером длиннее 60 символов. Сократи название.');
 return names;
}

export function requireTargets(ids,profiles){
 const targets=new Set(Array.isArray(ids)?ids:[]);
 const existing=new Set(profiles.map(p=>p.id));
 if(!targets.size)throw Error('Нет подходящих профилей. Проверь фильтр.');
 if([...targets].some(id=>!existing.has(id)))throw Error('Список профилей изменился. Повтори выбор.');
 return [...targets];
}

// Keep the original file order and numbering after a partially completed form.
export function remainingDraft(lines,names,completed){
 return {name:names[completed],facebookDataText:lines.slice(completed).join('\n')};
}
