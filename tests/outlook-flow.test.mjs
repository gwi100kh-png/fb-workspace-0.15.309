import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyOutlookPage} from '../src/outlook-flow.mjs';
const page=(text,options={})=>({host:'account.live.com',text,...options});
test('Microsoft locked and press-and-hold screens require manual human verification',()=>{
 for(const text of ['Your account has been locked',"Let's prove you're human",'Press and hold the button.','Press again','Keep going. You might need a few more tries.']){
  assert.equal(classifyOutlookPage(page(text)),'human');
 }
});
test('unblocked, recovery and code screens are distinct manual states',()=>{
 assert.equal(classifyOutlookPage(page('Your account has been unblocked')),'unblocked');
 assert.equal(classifyOutlookPage(page('Add email')),'recovery');
 assert.equal(classifyOutlookPage(page('Enter verification code')),'code');
});
test('email, password and completed inbox detected',()=>{
 assert.equal(classifyOutlookPage({host:'login.live.com',hasEmail:true}),'email');
 assert.equal(classifyOutlookPage({host:'login.live.com',hasPassword:true}),'password');
 assert.equal(classifyOutlookPage({host:'outlook.live.com',text:'Inbox'}),'complete');
 assert.equal(classifyOutlookPage({host:'example.org',hasPassword:true}),'outside');
});

test('Microsoft updated terms are handled before recovery request',()=>{
 assert.equal(classifyOutlookPage(page("We're updating our terms. As part of our efforts to improve your Microsoft experience, we have updated the Microsoft Services Agreement.")),'terms');
 assert.equal(classifyOutlookPage(page('Help protect your account. Add an email so you can safely sign in')),'recovery');
});
test('passkey enrollment and stay signed in prompts are separate states',()=>{
 assert.equal(classifyOutlookPage(page('Create a passkey to sign in faster')),'passkey');
 assert.equal(classifyOutlookPage({host:'login.microsoft.com',text:'Microsoft Setting up your passkey... Your device is opening a security window. Cancel Next'}),'passkey');
 assert.equal(classifyOutlookPage({host:'login.live.com',text:'Stay signed in?'}),'stay-signed-in');
});

test('Microsoft temporary maintenance screen prompts a bounded normal sign-in retry',()=>{
 assert.equal(classifyOutlookPage(page('This site is temporarily unavailable. This site is temporarily unavailable due to maintenance. Please try again later. Sign in')),'unavailable');
 assert.equal(classifyOutlookPage({host:'login.live.com',text:'Enter password',hasPassword:true}),'password');
});
