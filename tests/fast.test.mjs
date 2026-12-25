import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blockFastRequest,isFacebookPost} from '../src/fast.mjs';
test('Fast blocks display downloads while retaining navigation, app requests and uploads',()=>{
 const request=(resourceType,url='https://example.com/data',method='GET')=>({resourceType,url,method});
 assert.equal(blockFastRequest(true,request('image')),true);
 assert.equal(blockFastRequest(false,request('image')),false);
 assert.equal(blockFastRequest(true,request('media')),true);
 assert.equal(blockFastRequest(true,request('xhr','https://example.com/video.mp4')),true);
 assert.equal(blockFastRequest(true,request('xhr','https://example.com/video.mp4','POST')),false);
 assert.equal(blockFastRequest(true,request('mainFrame')),false);
 assert.equal(blockFastRequest(true,request('script','https://example.com/app.js')),false);
 assert.equal(blockFastRequest(true,request('xhr','https://example.com/graphql','POST')),false);
 assert.equal(blockFastRequest(true,request('script','https://ad.doubleclick.net/script.js')),true);
 assert.equal(blockFastRequest(true,request('script','https://notdoubleclick.net/script.js')),false);
});

test('post exception uses Facebook permalinks only',()=>{
 assert.equal(isFacebookPost('https://www.facebook.com/123/posts/456/'),true);
 assert.equal(isFacebookPost('https://www.facebook.com/permalink.php?story_fbid=456&id=123'),true);
 assert.equal(isFacebookPost('https://www.facebook.com/story.php?story_fbid=456'),true);
 for(const url of ['https://www.facebook.com/','https://www.facebook.com/123','https://evil.example/123/posts/456','https://facebook.com.evil.example/123/posts/456'])assert.equal(isFacebookPost(url),false);
});

test('post dialog keeps media enabled while background media pauses; closing restores Fast',async()=>{
 const {runInNewContext}=await import('node:vm');
 const {FAST_MEDIA_SCRIPT}=await import('../src/fast.mjs');
 class Media{constructor(){this.pauses=0;}pause(){this.pauses++;}}
 const postVideo=new Media(),backgroundVideo=new Media();
 const attrs=new Set();
 const dialog={getBoundingClientRect:()=>({width:600,height:700}),contains:e=>e===postVideo,setAttribute:name=>attrs.add(name),removeAttribute:name=>attrs.delete(name),querySelectorAll:()=>[]};
 const handlers={};const document={documentElement:{},addEventListener:(name,fn)=>{handlers[name]=fn;},querySelectorAll:selector=>selector==='[role="dialog"]'?[dialog]:selector==='video,audio'?[postVideo,backgroundVideo]:[],querySelector:()=>null};
 const window={addEventListener(){}};const location={href:'https://www.facebook.com/123/posts/456/'};
 runInNewContext(FAST_MEDIA_SCRIPT,{window,document,location,HTMLMediaElement:Media,MutationObserver:class{observe(){}},URL,WeakSet,setTimeout:fn=>fn()});
 assert.ok(attrs.has('data-fw-post'));assert.equal(postVideo.pauses,0);assert.ok(backgroundVideo.pauses>0);
 handlers.play({target:postVideo});assert.equal(postVideo.pauses,0);
 location.href='https://www.facebook.com/';window.__fwFastRefresh();
 assert.equal(attrs.has('data-fw-post'),false);assert.ok(postVideo.pauses>0);
});
