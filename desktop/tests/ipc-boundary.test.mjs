import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';

async function harness(){
 const url=new URL('../modules/ipc-boundary.mjs',import.meta.url);assert.ok(existsSync(url),'built-in IPC boundary is not implemented');
 const {createAdvisorIpcHandler}=await import(url);const calls=[];
 const frame={url:'file:///E:/MindStellar/web/app.html'},sender={id:7,mainFrame:frame};
 const handle=createAdvisorIpcHandler({connection:{request:async input=>{calls.push(input);if(input.action==='chat')throw Object.assign(new Error('secret-do-not-show'),{code:'provider_credentials_rejected'});return {configured:false};}},webContents:sender,entryUrl:frame.url});
 return {handle,calls,event:{sender,senderFrame:frame}};
}
test('only the application main frame can invoke the built-in provider capability',async()=>{
 const h=await harness();assert.deepEqual(await h.handle(h.event,{action:'status',payload:{},requestId:'one'}),{ok:true,data:{configured:false}});
 assert.equal((await h.handle({...h.event,senderFrame:{url:'https://attacker.example'}},{action:'configure',payload:{},requestId:'two'})).ok,false);
 assert.equal((await h.handle({...h.event,sender:{id:9,mainFrame:h.event.senderFrame}},{action:'status',payload:{},requestId:'three'})).ok,false);
 assert.equal(h.calls.length,1);
});
test('IPC strips arbitrary error detail and rejects unlisted capabilities',async()=>{
 const h=await harness();const error=await h.handle(h.event,{action:'chat',payload:{},requestId:'one'});
 assert.deepEqual(error,{ok:false,error:'provider_credentials_rejected'});assert.equal(JSON.stringify(error).includes('secret-do-not-show'),false);
 assert.equal((await h.handle(h.event,{action:'executeShell',payload:{},requestId:'two'})).ok,false);assert.equal(h.calls.length,1);
});
test('saved connection and catalog operations are reachable only through the approved app frame',async()=>{
 const h=await harness();for(const action of ['connections','selectConnection','modelCatalog']){const result=await h.handle(h.event,{action,payload:{connectionId:'fixture'},requestId:action});assert.equal(result.ok,true);}
 assert.deepEqual(h.calls.map(item=>item.action),['connections','selectConnection','modelCatalog']);
});
