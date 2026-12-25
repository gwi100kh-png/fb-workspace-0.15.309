// Preserve cookie JSON and other export lines as literal text, not Markdown.
export function rentryLiteral(text){
 const runs=String(text).match(/`+/g)||[];
 const fence='`'.repeat(Math.max(3,...runs.map(s=>s.length+1)));
 return fence+'\n'+text+'\n'+fence;
}
export function rentryVerifyScript(text){
 return `(() => {const expected=${JSON.stringify(text)};return [...document.querySelectorAll('pre')].some(el=>{const actual=el.textContent||'';return actual===expected||actual===expected+'\\n';});})()`;
}
