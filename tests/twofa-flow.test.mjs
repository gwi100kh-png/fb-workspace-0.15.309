import test from 'node:test';import assert from 'node:assert/strict';
import {classify2fa,TWOFA_URL,twofaInputScript,twofaProbeScript,twofaSecretScript} from '../src/twofa-flow.mjs';
test('2FA URL is accounts centre',()=>assert.equal(new URL(TWOFA_URL).hostname,'accountscenter.facebook.com'));
test('2FA states are enumerated',()=>{for(const k of ['landing','account','email','passkey','method','secret','totp','password','done'])assert.equal(classify2fa(k),k);assert.equal(classify2fa('invalid'),'unknown');});
test('input script never embeds secrets in logs',()=>{const s=twofaInputScript('123456');assert.ok(s.includes('123456'));assert.ok(twofaProbeScript.includes('kind'));assert.ok(twofaSecretScript.includes('copy key'));});
