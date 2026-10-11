import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
async function create(ipc){const url=new URL('../modules/ai-desktop-bridge.mjs',import.meta.url);assert.ok(existsSync(url),'renderer bridge is missing');return (await import(url)).createDesktopAdvisorBridge({ipc});}
test('renderer bridge encodes Blob before the JSON-only isolated boundary',async()=>{
 const requests=[],bridge=await create({request:async value=>{requests.push(value);return {ok:true,data:{text:'recognized'}};}});
 const signal=new AbortController().signal;assert.equal((await bridge.request({action:'transcribe',payload:{audio:new Blob(['voice'],{type:'audio/webm;codecs=opus'}),signal}})).text,'recognized');
 assert.equal(requests[0].payload.audio.data,'dm9pY2U=');assert.equal(requests[0].payload.audio.mimeType,'audio/webm;codecs=opus');assert.equal(Object.hasOwn(requests[0].payload,'signal'),false);
});
test('renderer bridge forwards cancellation as a separate bounded native operation',async()=>{
 const requests=[];let release;const bridge=await create({request:async value=>{requests.push(value);if(value.action==='cancelRequest')return {ok:true,data:{cancelled:true}};return new Promise(resolve=>{release=resolve;});}});
 const controller=new AbortController(),pending=bridge.request({action:'chat',payload:{signal:controller.signal}});
 while(!release)await new Promise(resolve=>setTimeout(resolve,0));controller.abort();release({ok:true,data:{text:'late'}});
 await assert.rejects(pending,{name:'AbortError'});assert.equal(requests[1].action,'cancelRequest');assert.equal(requests[1].payload.cancelRequestId,requests[0].requestId);
});
