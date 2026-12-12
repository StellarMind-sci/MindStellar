import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlowMonitorClient} from '../modules/flow-monitor-client.mjs';
import {browserFlowTransport} from '../modules/plugin-flow-entry.mjs';

test('desktop permission, polling and release use the same installed app bridge and lease',async()=>{
 const calls=[];
 const window={__mindstellarFlow:{async request(command){
  calls.push(command);
  const data=command.action==='permission'?{enabled:false}:command.action==='enable'?{enabled:true}:command.action==='start'?{status:{active:true,ready:true},lease:'bound'}:{active:command.action!=='stop'};
  return {ok:true,data};
 }}};
 const client=createFlowMonitorClient({window,pollIntervalMs:0});
 await assert.rejects(client.permission(),{code:'flow_permission'});await client.permission(true);
 await client.start({sessionId:'s'});await client.poll();await client.stop();await client.stop();
 assert.deepEqual(calls.map(row=>row.action),['permission','enable','start','status','stop']);
 assert.deepEqual(calls.slice(-2).map(row=>row.lease),['bound','bound']);client.dispose();
});
test('ordinary web page reports its fallback without accessing the network',async()=>{
 const client=createFlowMonitorClient({window:{navigator:{platform:'Win32'}}});
 await assert.rejects(client.permission(),{code:'flow_unsupported'});client.dispose();
});
test('browser plugin classifies only the focused browser tab and drops query strings',async()=>{
 let focused=true,url='https://github.com/lesson?q=private#secret',reads=0;
 const storage=new Map(),win={localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},chrome:{windows:{getLastFocused:async()=>({id:2,focused})},tabs:{query:async options=>{assert.deepEqual(options,{active:true,windowId:2});reads++;return [{url}];}}}};
 const client=createFlowMonitorClient({window:win,transport:browserFlowTransport(win),pollIntervalMs:0});
 await assert.rejects(client.permission(),{code:'flow_permission'});assert.equal(reads,0);await client.permission(true);
 const start=await client.start({sessionId:'test',rules:[{kind:'website',value:'github.com',classification:'allow'}]});
 assert.equal(start.current.value,'https://github.com/lesson');assert.equal(start.current.classification,'allow');
 url='https://video.test/watch';assert.equal((await client.poll()).current.classification,'grey');
 focused=false;assert.equal((await client.poll()).ready,false);assert.equal(reads,2);
 await client.stop();await client.poll();assert.equal(reads,2);client.dispose();
});
