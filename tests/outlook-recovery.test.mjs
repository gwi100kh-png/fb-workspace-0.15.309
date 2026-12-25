import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {smvGenerateScript,smvReadScript,smvCopyScript,smvInboxScript,smvCodeScript,microsoftRecoveryScript} from '../src/outlook-recovery.mjs';
const element=(text='',value='')=>({tagName:'BUTTON',innerText:text,value,dataset:{},disabled:false,getBoundingClientRect:()=>({width:100,height:20}),getAttribute:()=>'',click(){this.clicked=true;}});
test('SMVMail scripts generate, read, copy and open without exposing any other input',()=>{
 const generate=element('Generate a random address'),copy=element('Copy address'),inbox=element('View inbox'),address=element('', 'example.user@smvmail.com');
 const ctx={location:{hostname:'smvmail.com'},getComputedStyle:()=>({visibility:'visible',display:'block'}),document:{querySelectorAll(selector){return selector==='input'?[address]:[generate,copy,inbox];}}};
 assert.equal(vm.runInNewContext(smvGenerateScript,ctx).clicked,true);assert.equal(generate.clicked,true);
 assert.equal(vm.runInNewContext(smvReadScript,ctx).address,'example.user@smvmail.com');
 assert.equal(vm.runInNewContext(smvCopyScript,ctx).status,'copied');assert.equal(copy.clicked,true);
 assert.equal(vm.runInNewContext(smvInboxScript,ctx).clicked,true);assert.equal(inbox.clicked,true);
});
test('SMVMail script never returns a code from a page without a Microsoft-labelled message',()=>{
 const ctx={location:{hostname:'smvmail.com'},getComputedStyle:()=>({visibility:'visible',display:'block'}),document:{querySelectorAll(){return [element('Other service: verification code is 123456')];},body:{innerText:'Other service: verification code is 123456'}}};
 assert.equal(vm.runInNewContext(smvCodeScript,ctx).status,'waiting-mail');
});
test('Microsoft recovery helper does not act on a human check',()=>{
 const ctx={location:{hostname:'account.live.com'},document:{body:{innerText:"Let's prove you're human"}}};
 assert.equal(vm.runInNewContext(microsoftRecoveryScript('user@smvmail.com'),ctx).status,'human');
});
test('SMVMail opens Microsoft security message before attempting to read a code',()=>{
 const email=element('Personal Microsoft account security code');email.tagName='A';
 const ctx={location:{hostname:'smvmail.com',href:'https://smvmail.com/email/inbox'},getComputedStyle:()=>({visibility:'visible',display:'block'}),document:{querySelectorAll(sel){return sel.includes('a,button')?[email]:[];},body:{innerText:'Personal Microsoft account security code'}}};
 assert.equal(vm.runInNewContext(smvCodeScript,ctx).status,'opening-mail');assert.equal(email.clicked,true);
 assert.equal(vm.runInNewContext(smvCodeScript,ctx).status,'waiting-open');
});
test('SMVMail opens a security message whose subject is inside a DIV row',()=>{
 const subject=element('Personal Microsoft account security code');subject.tagName='DIV';
 const row=element('Personal Microsoft account security code');row.tagName='DIV';row.children=[subject];
 subject.children=[];subject.closest=()=>null;
 const ctx={location:{hostname:'smvmail.com',href:'https://smvmail.com/email/inbox'},getComputedStyle:()=>({visibility:'visible',display:'block'}),document:{querySelector:()=>null,querySelectorAll(sel){return sel==='*'?[row,subject]:[];},body:{innerText:'Email inbox'}}};
 assert.equal(vm.runInNewContext(smvCodeScript,ctx).status,'opening-mail');
 assert.equal(subject.clicked,true);
 assert.equal(vm.runInNewContext(smvCodeScript,ctx).status,'waiting-open');
});
