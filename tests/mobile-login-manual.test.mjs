import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
import {runInNewContext} from 'node:vm';

// Exercise the real handler with synthetic pages and no browser or network.
const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
const start=source.indexOf('async function fbLoginMobileStart(');
const end=source.indexOf('async function fbLoginStart(',start);
assert.ok(start>=0&&end>start);
const code=transformSync(source.slice(start,end),{loader:'ts'}).code;

async function run(screens,{fill=true,click=true,stopAfterFill=false}={}){
 const log=[],calls=[],profileId='test-profile',tabId='test-tab';
 let index=0,resolveDone;
 const done=new Promise(resolve=>{resolveDone=resolve;});
 const wc={
  isDestroyed:()=>false,isLoading:()=>false,getURL:()=>'https://www.facebook.com/login/',
  reload:async()=>{calls.push('reload');},
  loadURL:async()=>{calls.push('loadURL');},
  async executeJavaScript(script){
   if(script==='probe'){
    const kind=screens[index++];
    if(!kind)throw Error('Unexpected extra page probe');
    calls.push('probe:'+kind);
    return {kind};
   }
   if(script==='fill'){
    calls.push('fill');
    if(stopAfterFill){
     ctx.fbLoginJob.running=false;
     ctx.fbLoginJob.phase='stopped';
     ctx.fbLoginGeneration++;
    }
    return fill;
   }
   if(script==='click:login'){calls.push('click:login');return click;}
   calls.push(String(script));
   return false;
  }
 };
 let delays=0;
 const ctx={
  fbLoginJob:null,fbLoginGeneration:0,
  config:{active:profileId,profiles:[{id:profileId,accountData:'synthetic'}]},
  selectedTabs:new Map([[profileId,tabId]]),
  tabs:new Map([[profileId,[{id:tabId,mobile:true}]]]),
  views:new Map([[tabId,{webContents:wc}]]),mobileTabs:new Set([tabId]),
  setupRunner:{snapshot:()=>({running:false})},twoFaJob:null,outlookJob:null,
  parseFacebookData:()=>({login:'example',password:'fake-password',secret:''}),
  twoFaStoredSecret:()=>'',mobileLoginProbeScript:'probe',
  mobileLoginFillScript:()=> 'fill',
  mobileLoginClickScript:target=>'click:'+target,
  mobileLoginPointScript:()=>'point',
  fbLoginPointerClick:async()=>{calls.push('pointer');return false;},
  applyMobile:async()=>{},layout:()=>{},HOME:'https://www.facebook.com/',
  fbLoginSet:(job,phase,message)=>{job.phase=phase;job.message=message;log.push({phase,message});},
  emit:()=>{if(ctx.fbLoginJob&&!ctx.fbLoginJob.running)resolveDone();},
  setTimeout:fn=>{
   if(++delays>40){ctx.fbLoginJob.running=false;return queueMicrotask(fn);}
   return queueMicrotask(fn);
  },
  URL
 };
 const handler=runInNewContext(code+'\nfbLoginMobileStart;',ctx);
 await handler();
 await done;
 assert.ok(delays<=40,'handler must terminate after synthetic scenario');
 return {log,calls,job:ctx.fbLoginJob};
}

test('mobile login fills the profile fields and presses the blue Log in button',async()=>{
 const r=await run(['login','waiting','done']);
 assert.equal(r.calls.filter(x=>x==='fill').length,1);
 assert.equal(r.calls.filter(x=>x==='click:login').length,1);
 assert.ok(!r.calls.includes('reload'));
 assert.ok(r.log.some(x=>/нажали синюю Log in/.test(x.message)));
 assert.equal(r.job.phase,'done');
 assert.equal(r.job.running,false);
});

test('a failed fill does not press Log in',async()=>{
 const r=await run(['login','waiting','done'],{fill:false});
 assert.equal(r.calls.filter(x=>x==='fill').length,1);
 assert.ok(!r.calls.includes('click:login'));
 assert.ok(r.log.some(x=>/заполни недостающие данные/.test(x.message)));
});

test('a later login form is filled and submitted again',async()=>{
 const r=await run(['login','unable-to-login','login','done']);
 assert.equal(r.calls.filter(x=>x==='fill').length,2);
 assert.equal(r.calls.filter(x=>x==='click:login').length,2);
 assert.ok(!r.calls.includes('reload'));
});

test('after captcha help the login form is filled and submitted again',async()=>{
 const r=await run(['login','captcha','login','done']);
 assert.equal(r.calls.filter(x=>x==='fill').length,2);
 assert.equal(r.calls.filter(x=>x==='click:login').length,2);
 const challenge=r.log.findIndex(x=>/пройти капчу/.test(x.message));
 assert.ok(challenge>=0);
 assert.equal(r.job.phase,'done');
});

test('stopping during a fill does not replace the stopped status with a prompt',async()=>{
 const r=await run(['login'],{stopAfterFill:true});
 assert.equal(r.job.phase,'stopped');
 assert.equal(r.log.length,0);
 assert.ok(!r.calls.includes('click:login'));
 assert.ok(!r.calls.includes('reload'));
});
