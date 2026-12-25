import test from 'node:test';
import assert from 'node:assert/strict';
import {SetupRunner} from '../src/setup-runner.mjs';

test('secondary send clicks in target webview without global background input', async()=>{
  let count=0;
  const calls=[];
  const wc={
    executeJavaScript:async script=>{
      calls.push(script);
      count++;
      if(count===1)return {pointer:{x:235,y:410}};
      if(count===2)return {clicked:true,label:'Add friend'};
      return {done:'sent'};
    },
    sendInputEvent(){throw new Error('background view cannot receive Electron input');},
    debugger:{isAttached:()=>true,sendCommand:async()=>{throw new Error('unexpected CDP click')}}
  };
  const runner=new SetupRunner({contents:()=>wc,emit(){}});
  const result=await runner.wait('tab','send');
  assert.equal(result.code,'sent');
  assert.equal(calls.length,3);
});
