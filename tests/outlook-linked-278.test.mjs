import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {linkedMicrosoftScript,fboxScript,LinkedOutlookRecovery} from '../src/outlook-linked.mjs';
import {classifyOutlookPage} from '../src/outlook-flow.mjs';
import {parseMailCredentials} from '../src/outlook-login.mjs';
const credentials={email:'owner@outlook.com',password:'example',backupEmail:'owner@fviainboxes.com'};
function screen(html,host='login.live.com'){
 const {window,document}=parseHTML('<html><body>'+html+'</body></html>');
 for(const el of document.querySelectorAll('*')){el.getBoundingClientRect=()=>({width:100,height:20});el.focus=()=>{};}
 const clicks=[];for(const el of document.querySelectorAll('button,[role="button"],.mail-subject'))el.addEventListener('click',()=>clicks.push(el.id));
 const context={document,location:{protocol:'https:',hostname:host,href:'https://'+host+'/'},HTMLInputElement:window.HTMLInputElement,HTMLSelectElement:window.HTMLSelectElement,
 DataTransfer:class{setData(type,value){this.value=value;}getData(){return this.value;}},
 ClipboardEvent:class extends window.Event{constructor(type,options){super(type,options);this.clipboardData=options.clipboardData;}},Event:window.Event,URL,Date,getComputedStyle:()=>({display:'block',visibility:'visible'})};
 return {document,clicks,run:script=>vm.runInNewContext(script,context)};
}
test('account row supplies linked email; code page recognized; add email still uses old recovery',()=>{
 assert.equal(parseMailCredentials('123|fbpassword|SECRET|owner@outlook.com|mailpassword|owner@fviainboxes.com').backupEmail,credentials.backupEmail);
 assert.equal(classifyOutlookPage({host:'login.live.com',text:'Enter your code Use your password'}),'code');
 assert.equal(classifyOutlookPage({host:'account.live.com',text:'Add an email address'}),'recovery');
});
test('verify email fills saved address and sends on Microsoft',()=>{
 const s=screen('<h1>Verify your email</h1><p>Send to ow****@fviainboxes.com</p><input type="email"><button id="send">Send code</button>');
 assert.equal(s.run(linkedMicrosoftScript({email:credentials.email,address:credentials.backupEmail})).status,'address-submitted');
 assert.equal(s.document.querySelector('input').value,credentials.backupEmail);assert.deepEqual(s.clicks,['send']);
});
test('wrong host, masked domain mismatch and human challenge do not submit',()=>{
 for(const [host,text,status] of [['example.com','Verify your email','wrong-host'],['login.live.com','Verify your email ow***@another.com','wrong-address'],['login.live.com',"Verify your email Prove you're human",'manual']]){
  const s=screen('<h1>'+text+'</h1><input type="email"><button>Send code</button>',host);
  assert.equal(s.run(linkedMicrosoftScript({email:credentials.email,address:credentials.backupEmail})).status,status);assert.deepEqual(s.clicks,[]);
 }
});
test('six separate digits and ordinary code input are supported',()=>{
 const s=screen('<h1>Enter your code</h1>'+Array(6).fill('<input type="text" maxlength="1">').join(''));
 assert.equal(s.run(linkedMicrosoftScript({email:credentials.email,code:'123456'})).status,'code-submitted');
 assert.equal([...s.document.querySelectorAll('input')].map(e=>e.value).join(''),'123456');
 const one=screen('<h1>Enter your code</h1><input name="otc"><button id="next">Next</button>');
 assert.equal(one.run(linkedMicrosoftScript({email:credentials.email,code:'123456'})).status,'code-submitted');assert.deepEqual(one.clicks,['next']);
});
test('Fbox accepts full address and polls only when requested, ignoring advertising numbers',()=>{
 const s=screen('<input placeholder="Enter your username"><button role="combobox">fviainboxes.com</button><button id="get">Get Email</button><p>Advertisement 123456</p>','fviainboxes.com');
 const data={address:credentials.backupEmail,poll:false};
 assert.equal(s.run(fboxScript(data)).status,'pasting');assert.equal(s.run(fboxScript(data)).status,'filled');assert.equal(s.document.querySelector('input').value,'owner');
 assert.equal(s.run(fboxScript(data)).status,'waiting-mail');assert.deepEqual(s.clicks,[]);
 assert.equal(s.run(fboxScript({...data,poll:true})).status,'polling');assert.deepEqual(s.clicks,['get']);
});
test('Fbox opens Microsoft row and reads only message for matching recipient',()=>{
 const input='<input placeholder="Enter your username" value="owner"><button role="combobox">fviainboxes.com</button>';
 const list=screen(input+'<main><div class="mail-subject" id="mail">account-security-noreply<div>Your single-use code</div></div></main>','fviainboxes.com');
 assert.equal(list.run(fboxScript({address:credentials.backupEmail,poll:false})).status,'opening-mail');assert.deepEqual(list.clicks,['mail']);
 for(const recipient of ['owner@fviainboxes.com','other@fviainboxes.com']){
  const s=screen(input+`<article><h2>Your single-use code</h2><p>account-security-noreply@accountprotection.microsoft.com</p><button>📋 123456</button><p>Hi ${recipient}. Your single-use code is: 123456</p></article>`,'fviainboxes.com');
  assert.equal(s.run(fboxScript({address:credentials.backupEmail,poll:false})).status,recipient.startsWith('owner')?'code':'waiting-code');
 }
});
test('runner sends once, starts inbox once and submits once',async()=>{
 let now=0,polls=0,sends=0,inserts=0,available=false;
 const runner=new LinkedOutlookRecovery(credentials,{now:()=>now});
 const wc={executeJavaScript:async script=>{if(script.includes('"code":"123456"')){inserts++;return {status:'code-submitted'};}sends++;return {status:'address-submitted'};}};
 const box={isDestroyed:()=>false,isLoading:()=>false,executeJavaScript:async script=>{if(available)return {status:'code',code:'123456'};if(script.includes('"poll":true')){polls++;return {status:'polling'};}return {status:'waiting-mail'};}};
 await runner.step('recovery',wc,async()=>box);await runner.step('code',wc,async()=>box);
 now=4999;await runner.step('code',wc,async()=>box);assert.equal(polls,1);
 now=5000;await runner.step('code',wc,async()=>box);assert.equal(polls,1);
 available=true;await runner.step('code',wc,async()=>box);await runner.step('code',wc,async()=>box);
 assert.equal(sends,1);assert.equal(inserts,1);assert.equal(runner.submitted,true);
});
test('pause and waiting timeout prevent further actions',async()=>{
 let active=true,now=0,calls=0;
 const runner=new LinkedOutlookRecovery(credentials,{now:()=>now,active:()=>active});
 const wc={executeJavaScript:async()=>{calls++;return {status:'address-submitted'};}};
 active=false;await runner.step('recovery',wc,()=>{});assert.equal(calls,0);
 active=true;await runner.step('recovery',wc,()=>{});now=120001;
 assert.match(await runner.step('code',wc,()=>{throw Error('must not poll');}),/2 минуты/);
});
test('pause during Send code does not cause duplicate send on resume',async()=>{
 let active=true,sends=0;
 const runner=new LinkedOutlookRecovery(credentials,{active:()=>active});
 const wc={executeJavaScript:async()=>{sends++;active=false;return {status:'address-submitted'};}};
 await runner.step('recovery',wc,()=>{});active=true;
 await runner.step('code',wc,async()=>({isDestroyed:()=>false,isLoading:()=>true}));
 assert.equal(sends,1);
});
test('stop while reading Fbox prevents insertion into Microsoft',async()=>{
 let active=true,inserts=0;
 const runner=new LinkedOutlookRecovery(credentials,{active:()=>active});runner.sent=true;runner.started=Date.now();
 const box={isDestroyed:()=>false,isLoading:()=>false,executeJavaScript:async()=>{active=false;return {status:'code',code:'123456'};}};
 await runner.step('code',{executeJavaScript:async()=>{inserts++;}},async()=>box);
 assert.equal(inserts,0);
});

for(const domain of ['fviainboxes.com','fviadropinbox.com','fviamail.work','dropinboxes.com']){
 test('paste distributes full address for '+domain,()=>{
  const s=screen('<input placeholder="Enter your username"><button role="combobox">fviainboxes.com</button><button id="get">Get Email</button>','fviainboxes.com');
  const field=s.document.querySelector('input'),picker=s.document.querySelector('[role="combobox"]');let pasted='';
  field.addEventListener('paste',e=>{e.preventDefault();pasted=e.clipboardData.getData('text/plain');const parts=pasted.split('@');field.value=parts[0];picker.textContent=parts[1];});
  const data={address:'example.user@'+domain,poll:true};
  assert.equal(s.run(fboxScript(data)).status,'pasting');assert.equal(pasted,data.address);assert.deepEqual(s.clicks,[]);
  assert.equal(field.value,'example.user');assert.equal(picker.textContent,domain);
  assert.equal(s.run(fboxScript(data)).status,'polling');assert.deepEqual(s.clicks,['get']);
 });
}
test('fallback selects custom domain and strips username before Get Email',()=>{
 const s=screen('<input placeholder="Enter your username" value="owner@dropinboxes.com"><button role="combobox" id="picker">fviainboxes.com</button><div role="listbox"><button role="option" id="choice">dropinboxes.com</button></div><button id="get">Get Email</button>','fviainboxes.com');
 s.document.querySelector('#choice').addEventListener('click',()=>s.document.querySelector('#picker').textContent='dropinboxes.com');
 const data={address:'owner@dropinboxes.com',poll:true};
 assert.equal(s.run(fboxScript(data)).status,'pasting');
 assert.equal(s.run(fboxScript(data)).status,'selecting-domain');assert.equal(s.clicks.includes('get'),false);
 assert.equal(s.run(fboxScript(data)).status,'filled');assert.equal(s.document.querySelector('input').value,'owner');assert.equal(s.clicks.includes('get'),false);
 assert.equal(s.run(fboxScript(data)).status,'polling');
});
test('unconfirmed or unsupported domain blocks Get Email',()=>{
 const s=screen('<input placeholder="Enter your username" value="owner"><button id="get">Get Email</button>','fviainboxes.com');
 const data={address:'owner@fviainboxes.com',poll:true};
 assert.equal(s.run(fboxScript(data)).status,'pasting');assert.equal(s.run(fboxScript(data)).status,'domain-unconfirmed');
 assert.equal(s.run(fboxScript({...data,address:'owner@unknown.test'})).status,'unsupported-domain');assert.deepEqual(s.clicks,[]);
});
test('top message with span/p subject opens and repeated probes never click Get Email',()=>{
 const s=screen('<input placeholder="Enter your username" value="owner"><button role="combobox">fviainboxes.com</button><button id="get">Get Email</button><div class="mail-subject" id="first"><span>account-security-noreply</span><p>Your single-use code</p></div><div class="mail-subject" id="second"><span>account-security-noreply</span><p>Your single-use code</p></div>','fviainboxes.com');
 const data={address:credentials.backupEmail,poll:true};
 assert.equal(s.run(fboxScript(data)).status,'opening-mail');assert.deepEqual(s.clicks,['first']);
 for(let i=0;i<6;i++)assert.equal(s.run(fboxScript(data)).status,'waiting-open');
 assert.deepEqual(s.clicks,['first']);
});
test('opened Microsoft message awaiting its code never refreshes inbox',()=>{
 const s=screen('<input placeholder="Enter your username" value="owner"><button role="combobox">fviainboxes.com</button><button id="get">Get Email</button><article>Your single-use code account-security-noreply@accountprotection.microsoft.com Hi owner@fviainboxes.com Loading...</article>','fviainboxes.com');
 assert.equal(s.run(fboxScript({address:credentials.backupEmail,poll:true})).status,'waiting-code');assert.deepEqual(s.clicks,[]);
});
test('runner permanently disables polling after finding mail even if DOM temporarily loses row',async()=>{
 let now=0,n=0;const polls=[];
 const runner=new LinkedOutlookRecovery(credentials,{now:()=>now});runner.sent=true;runner.started=0;
 const box={isDestroyed:()=>false,isLoading:()=>false,executeJavaScript:async script=>{polls.push(script.includes('"poll":true'));return {status:n++===0?'opening-mail':'waiting-mail'};}};
 for(let i=0;i<4;i++){now=i*6000;await runner.step('code',{},async()=>box);}
 assert.deepEqual(polls,[true,false,false,false]);
});
for(const tag of ['a','span','div']){
 test('reads code from '+tag+' copy chip in header when body is in iframe',()=>{
  const s=screen('<input placeholder="Enter your username" value="owner"><button role="combobox">fviainboxes.com</button><button id="get">Get Email</button><section><h2>Your single-use code</h2><p>account-security-noreply@accountprotection.microsoft.com</p><'+tag+' class="copy-code"><span>📋️</span><span> 123456 </span></'+tag+'><iframe></iframe></section>','fviainboxes.com');
  const result=s.run(fboxScript({address:credentials.backupEmail,poll:false}));
  assert.equal(result.status,'code');assert.equal(result.code,'123456');assert.deepEqual(s.clicks,[]);
 });
}
test('conflicting codes in opened header are not guessed',()=>{
 const s=screen('<input placeholder="Enter your username" value="owner"><button role="combobox">fviainboxes.com</button><section>Your single-use code account-security-noreply@accountprotection.microsoft.com <a>📋 123456</a><a>📋 654321</a></section>','fviainboxes.com');
 assert.equal(s.run(fboxScript({address:credentials.backupEmail,poll:false})).status,'waiting-code');
});
test('Get Email is requested once even if inbox stays empty for a minute',async()=>{
 let now=0;const polls=[];
 const runner=new LinkedOutlookRecovery(credentials,{now:()=>now});runner.sent=true;runner.started=0;
 const box={isDestroyed:()=>false,isLoading:()=>false,executeJavaScript:async script=>{const poll=script.includes('"poll":true');polls.push(poll);return {status:poll?'polling':'waiting-mail'};}};
 for(const time of [0,5000,10000,30000,60000]){now=time;await runner.step('code',{},async()=>box);}
 assert.deepEqual(polls,[true,false,false,false,false]);
});
