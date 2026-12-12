import test from 'node:test';
import assert from 'node:assert/strict';
import {serveFlowComponent,createFlowController} from '../server/flow-component-service.mjs';
import {FLOW_SITE,FLOW_BROWSER,FLOW_DESKTOP} from '../modules/flow-component.mjs';
import {createFlowMonitor} from '../server/flow-monitor.mjs';

test('idle component starts only an authorized origin-owned session and never needs a browser extension',async t=>{
 let starts=0,stops=0;
 const component=await serveFlowComponent({port:0,makeMonitor:options=>createFlowMonitor({...options,watchdog:false,nativeFactory:async emit=>{
  starts++;emit({type:'sample',application:'chrome.exe',website:'https://github.com/study?private=secret',locked:false});return {stop:()=>stops++};
 }})});
 t.after(()=>component.close());
 const url='http://127.0.0.1:'+component.port+'/v1/flow';
 const call=async(origin,action,payload={},lease)=>{const response=await fetch(url,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({action,payload,lease})});return response.json();};
 for(const origin of ['null','http://127.0.0.1:8000','https://site.example','https://mindstellar.pages.dev.evil.example'])assert.equal((await call(origin,'start')).ok,false);
 assert.equal((await call(FLOW_SITE,'permission')).data.enabled,true);assert.equal(starts,0);
 const [first,second]=await Promise.all([call(FLOW_SITE,'start',{sessionId:'one',rules:[]}),call(FLOW_BROWSER,'start',{sessionId:'two',rules:[]})]);
 const result=first.ok?first:second,owner=first.ok?FLOW_SITE:FLOW_BROWSER;
 assert.notEqual(first.ok,second.ok);assert.equal(starts,1);assert.equal(result.data.status.ready,true);
 assert.equal(result.data.status.extension.connected,false);assert.equal(result.data.status.current.value,'https://github.com/study');
 const {lease}=result.data;assert.equal((await call(FLOW_DESKTOP,'status',{},lease)).ok,false);
 assert.equal((await call(owner,'stop',{},'invalid')).ok,false);assert.equal((await call(owner,'status',{},lease)).ok,true);
 await call(owner,'disable');assert.equal(stops,1);assert.equal((await call(owner,'start',{sessionId:'three'})).ok,false);
 await call(owner,'enable');const next=await call(owner,'start',{sessionId:'three'});assert.notEqual(next.data.lease,lease);
 assert.equal((await call(owner,'stop',{},lease)).ok,false);assert.equal((await call(owner,'stop',{},next.data.lease)).ok,true);
});

test('the desktop controller asks for permission, starts on demand and releases its helper on stop',async t=>{
 let starts=0,stops=0;
 const controller=await createFlowController({makeMonitor:options=>createFlowMonitor({...options,watchdog:false,nativeFactory:async emit=>{
  starts++;emit({type:'sample',application:'code.exe',locked:false});return {stop:()=>{stops++;}};
 }})});
 t.after(()=>controller.close());
 const call=(action,payload={},lease)=>controller.request(FLOW_DESKTOP,{action,payload,lease});
 assert.equal((await call('permission')).data.enabled,false);
 assert.equal((await call('start',{sessionId:'desktop'})).ok,false);
 assert.equal((await call('enable')).data.enabled,true);assert.equal(starts,0);
 const result=await call('start',{sessionId:'desktop',rules:[{kind:'application',classification:'allow',value:'code.exe'}]});
 assert.equal(starts,1);assert.equal(result.data.status.current.classification,'allow');
 assert.equal((await call('stop',{},result.data.lease)).ok,true);assert.equal(stops,1);
});
