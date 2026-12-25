import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {dirname,resolve,extname} from 'node:path';
import {farmWorkerCounters as browserCounters} from '../src/farm-worker-counters.mjs';
import {farmWorkerCounters as nodeCounters} from '../src/farm-processes.mjs';

test('FARM worker monitor only imports a browser-safe counter module',()=>{
 const ui=readFileSync(new URL('../src/FarmQueueControl.tsx',import.meta.url),'utf8');
 const helper=readFileSync(new URL('../src/farm-worker-counters.mjs',import.meta.url),'utf8');
 assert.match(ui,/from\s+['"]\.\/farm-worker-counters\.mjs['"]/);
 assert.doesNotMatch(ui,/from\s+['"]\.\/farm-processes\.mjs['"]/);
 assert.doesNotMatch(helper,/(?:from\s*['"]node:|require\(['"]node:|import\s*\(\s*['"]node:)/);
 assert.doesNotMatch(helper,/\b(?:readFileSync|writeFileSync|join|process\.env|require\()\b/);
});

test('FARM counters give identical results in UI and Node',()=>{
 const workers=[
  {status:'booting'},{status:'running'},{status:'saving'},{status:'completed'},
  {status:'error'},{status:'waiting',paused:true},{status:'waiting',needsHelp:true},
  {status:'stopped'}
 ];
 const expected={total:8,working:3,completed:1,errors:1,paused:1,needsHelp:1,stopped:1};
 assert.deepEqual(browserCounters(workers),expected);
 assert.deepEqual(nodeCounters(workers),expected);
});

// Catch future Node-only imports entering either browser bundle before
// packaging, when esbuild cannot be installed in the test environment.
test('browser entrypoints have no transitive Node/Electron built-in imports',()=>{
 const seen=new Set();
 const importPattern=/\bfrom\s*["']([^"']+)["']|\bimport\s*["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']\s*\)/g;
 const sourceDirectory=new URL('../src/',import.meta.url).pathname;
 const resolveModule=(parent,entry)=>{
  const target=resolve(dirname(parent),entry);
  if(existsSync(target))return target;
  for(const suffix of ['.tsx','.ts','.mjs','.js','.jsx','.css']){
   if(existsSync(target+suffix))return target+suffix;
  }
  return null;
 };
 const walk=(path,trace)=>{
  if(seen.has(path))return;
  seen.add(path);
  const text=readFileSync(path,'utf8');
  for(const match of text.matchAll(importPattern)){
   const specifier=match[1]||match[2]||match[3];
   assert.ok(!/^(?:node:|electron$|fs$|path$|child_process$|os$)/.test(specifier),`Node import ${specifier} in ${trace.join(' -> ')}`);
   if(!specifier.startsWith('.'))continue;
   const next=resolveModule(path,specifier);
   if(next&&next.startsWith(sourceDirectory)&&extname(next)!=='.css')walk(next,[...trace,specifier]);
  }
 };
 for(const name of ['ui.tsx','studio-entry.tsx'])walk(resolve(sourceDirectory,name),[name]);
});
