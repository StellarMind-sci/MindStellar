import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdvisorTransport} from '../modules/ai-advisor-transport.mjs';
test('personal backend transport keeps provider credentials out of browser invocation headers',async()=>{
 const requests=[],fetch=async(url,init)=>{requests.push({url,init});return Response.json({ok:true,data:{runtime:'personal-backend',configured:true,connectionId:'fixture-connection'}});};
 const api=createAdvisorTransport({native:null,backend:true,fetch});
 assert.equal((await api.status()).runtime,'personal-backend');
 await api.configure({providerId:'deepseek',model:'fixture'},'fixture-key');
 await api.chat({connectionId:'fixture-connection',messages:[{role:'user',content:'Hi'}]});
 assert.deepEqual(requests.map(r=>r.url),['/api/advisor','/api/advisor','/api/advisor']);
 assert.equal(requests[2].init.headers.Authorization,undefined);
 assert.equal(JSON.parse(requests[2].init.body).payload.connectionId,'fixture-connection');
 assert.equal(JSON.stringify(requests[2]).includes('fixture-key'),false);
});
test('backend errors are translated without rendering remote secrets',async()=>{
 const api=createAdvisorTransport({native:null,backend:true,fetch:async()=>Response.json({ok:false,error:'provider_credentials_rejected',message:'fixture-private-key'})});
 await assert.rejects(api.status(),error=>error.code==='provider_credentials_rejected'&&!error.message.includes('fixture-private-key'));
});
test('saved-connection commands are exposed consistently by the transport',async()=>{
 const seen=[],api=createAdvisorTransport({native:{request:async input=>{seen.push(input);return {};}}});
 assert.equal(typeof api.connections,'function');await api.connections();await api.modelCatalog();await api.selectConnection({connectionId:'fixture',model:'fixture-model'});
 assert.deepEqual(seen.map(item=>item.action),['connections','modelCatalog','selectConnection']);
});

test('expired backend session fails closed instead of storing a key in an ephemeral direct gateway',async t=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'location');Object.defineProperty(globalThis,'location',{configurable:true,value:{protocol:'http:',hostname:'127.0.0.1'}});t.after(()=>previous?Object.defineProperty(globalThis,'location',previous):delete globalThis.location);
 const calls=[],api=createAdvisorTransport({fetch:async(url)=>{calls.push(url);return Response.json({ok:false,error:'session_required'},{status:401});}});
 await assert.rejects(api.configure({providerId:'deepseek',model:'fixture'},'fixture-expired-key'),error=>error.code==='personal_backend_unreachable');
 assert.deepEqual(calls,['/api/runtime']);
});

for(const failure of ['503','network','timeout'])test('backend '+failure+' cannot pin a direct registry and can recover on retry',async t=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'location');Object.defineProperty(globalThis,'location',{configurable:true,value:{protocol:'http:',hostname:'127.0.0.1'}});t.after(()=>previous?Object.defineProperty(globalThis,'location',previous):delete globalThis.location);
 let unavailable=true;const calls=[],api=createAdvisorTransport({fetch:async(url)=>{calls.push(url);if(url==='/api/runtime'){if(unavailable){if(failure==='503')return new Response('',{status:503});throw failure==='timeout'?new DOMException('Timed out','AbortError'):new Error('offline');}return Response.json({personalBackend:true,csrfToken:'fixture-csrf'});}return Response.json({ok:true,data:{runtime:'personal-backend',credentialStored:true}});}});
 await assert.rejects(api.configure({providerId:'deepseek',model:'fixture'},'fixture-key'),error=>error.code==='personal_backend_unreachable');
 unavailable=false;assert.equal((await api.configure({providerId:'deepseek',model:'fixture'},'fixture-key')).credentialStored,true);assert.deepEqual(calls,['/api/runtime','/api/runtime','/api/advisor']);
});
