import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlowExtension,isHostPage} from '../flow-extension/background.mjs';
const event=()=>({addListener(){}});
function fixture(){let now=10000;const sent=[],updated=[];const chrome={runtime:{id:'fixture',getURL:p=>'chrome-extension://fixture/'+p,onMessage:event()},tabs:{onActivated:event(),onUpdated:event(),onRemoved:event(),query:async()=>[{id:2,url:'https://blocked.test/path?private=1',active:true}],sendMessage:async(id,data)=>{sent.push({id,data});return {ok:true,foregroundBrowser:true};},update:async(id,data)=>updated.push({id,data})},windows:{onFocusChanged:event()}};const extension=createFlowExtension({chrome,now:()=>now});return {extension,sent,updated,tick(ms){now+=ms;},sender:{tab:{id:1},frameId:0,url:'http://127.0.0.1:18765/'}};}
test('extension validates exact loopback page sender before collecting or redirecting',async()=>{
 assert.equal(isHostPage('http://127.0.0.1:18765/'),true);assert.equal(isHostPage('http://127.0.0.1.evil.test:18765/'),false);assert.equal(isHostPage('http://127.0.0.1:18765/other.html'),false);
 const f=fixture();await assert.rejects(f.extension.message({type:'start',token:'x'.repeat(43),rules:[]},{...f.sender,url:'https://evil.test/'}));assert.equal(f.sent.length,0);
});
test('extension strips query and fragment, redirects blocked domain and stops at lease expiry',async()=>{
 const f=fixture();await f.extension.message({type:'start',token:'x'.repeat(43),rules:[{kind:'website',value:'blocked.test',classification:'block'}]},f.sender);
 assert.equal(f.updated.length,1);assert.equal(f.updated[0].data.url,'chrome-extension://fixture/blocked.html');
 assert.equal(f.sent[0].data.url,'https://blocked.test/path');assert.equal(JSON.stringify(f.sent).includes('private'),false);
 f.tick(10001);await f.extension.inspect();assert.equal(f.sent.length,1);assert.equal(f.updated.length,1);
});
test('unrelated tab cannot refresh or stop an active session',async()=>{
 const f=fixture();await f.extension.message({type:'start',token:'x'.repeat(43),rules:[]},f.sender);
 await assert.rejects(f.extension.message({type:'stop'},{...f.sender,tab:{id:8}}));
 await f.extension.message({type:'stop'},f.sender);await f.extension.inspect();assert.equal(f.sent.length,1);
});
test('blocked page continues authenticated heartbeat of original target without exposing query',async()=>{
 let tab={id:2,url:'https://blocked.test/path?private=1',active:true};const sent=[];const chrome={runtime:{id:'fixture',getURL:p=>'chrome-extension://fixture/'+p,onMessage:event()},tabs:{onActivated:event(),onUpdated:event(),onRemoved:event(),query:async()=>[tab],sendMessage:async(id,data)=>{sent.push(data);return {ok:true,foregroundBrowser:true};},update:async(id,data)=>{tab={...tab,url:data.url};}},windows:{onFocusChanged:event()}};
 const extension=createFlowExtension({chrome});const sender={tab:{id:1},frameId:0,url:'http://127.0.0.1:18765/'};
 await extension.message({type:'start',token:'x'.repeat(43),rules:[{kind:'website',value:'blocked.test',classification:'block'}]},sender);
 await extension.message({type:'heartbeat'},sender);assert.equal(sent.length,2);assert.equal(sent[1].url,'https://blocked.test/path');
});
test('worker heartbeat remains alive with authenticated page acknowledgements while page timers are throttled',async()=>{
 let now=10000,tick;const sent=[];const chrome={runtime:{id:'fixture',getURL:p=>'chrome-extension://fixture/'+p,onMessage:event()},tabs:{onActivated:event(),onUpdated:event(),onRemoved:event(),query:async()=>[{id:2,url:'https://github.com/',active:true}],sendMessage:async(id,data)=>{sent.push(data);return {ok:true};},update:async()=>{}},windows:{onFocusChanged:event()}};
 const extension=createFlowExtension({chrome,now:()=>now,schedule:callback=>{tick=callback;return 1;},unschedule(){}});await extension.message({type:'start',token:'x'.repeat(43),rules:[]},{tab:{id:1},frameId:0,url:'http://127.0.0.1:18765/'});
 for(let i=0;i<7;i++){now+=2000;await tick();}assert.equal(sent.length,8);
});
test('extension does not redirect background browser tab when native reports a different foreground app',async()=>{
 const updates=[];const chrome={runtime:{id:'fixture',getURL:p=>'chrome-extension://fixture/'+p,onMessage:event()},tabs:{onActivated:event(),onUpdated:event(),onRemoved:event(),query:async()=>[{id:2,url:'https://blocked.test/',active:true}],sendMessage:async()=>({ok:true,foregroundBrowser:false}),update:async(id,data)=>updates.push(data)},windows:{onFocusChanged:event()}};
 const extension=createFlowExtension({chrome});await extension.message({type:'start',token:'x'.repeat(43),rules:[{kind:'website',value:'blocked.test',classification:'block'}]},{tab:{id:1},frameId:0,url:'http://127.0.0.1:18765/'});assert.equal(updates.length,0);
});
test('extension never redirects without an authenticated server acknowledgement',async()=>{
 const updates=[];const chrome={runtime:{id:'fixture',getURL:p=>'chrome-extension://fixture/'+p,onMessage:event()},tabs:{onActivated:event(),onUpdated:event(),onRemoved:event(),query:async()=>[{id:2,url:'https://blocked.test/',active:true}],sendMessage:async()=>({ok:false,foregroundBrowser:true}),update:async(id,data)=>updates.push(data)},windows:{onFocusChanged:event()}};
 const extension=createFlowExtension({chrome});await extension.message({type:'start',token:'x'.repeat(43),rules:[{kind:'website',value:'blocked.test',classification:'block'}]},{tab:{id:1},frameId:0,url:'http://127.0.0.1:18765/'});assert.equal(updates.length,0);
});
test('legacy blocked page cannot send an unbound rule change',async()=>{
 const f=fixture();await f.extension.message({type:'start',token:'x'.repeat(43),rules:[{kind:'website',value:'blocked.test/path',classification:'block'}]},f.sender);
 await assert.rejects(f.extension.message({type:'choice',choice:'allow'},{frameId:0,tab:{id:2},url:'chrome-extension://fixture/blocked.html'}),/invalid_session/);
});

test('website notice forwards direct action with session and target identity',async()=>{
 const f=fixture(),sent=[];let notice;
 const chrome={runtime:{id:'fixture',getURL:p=>'chrome-extension://fixture/'+p,onMessage:event()},tabs:{onActivated:event(),onUpdated:event(),onRemoved:event(),query:async()=>[{id:2,url:'https://unknown.test/',active:true}],sendMessage:async(id,data)=>{sent.push({id,data});if(data.type==='observation')return {ok:true,foregroundBrowser:true,sessionId:'study',current:{kind:'website',value:'https://unknown.test/',classification:'grey',eventId:'study:1',deadline:null}};if(data.type==='flow-notice'){notice=data.notice;return {ok:true};}return {ok:true};},update:async()=>{}},windows:{onFocusChanged:event()}};
 const extension=createFlowExtension({chrome});await extension.message({type:'start',token:'x'.repeat(43),rules:[]},f.sender);
 assert.equal(notice.classification,'grey');const sender={frameId:0,tab:{id:2},url:'https://unknown.test/'};
 await assert.rejects(extension.message({type:'notice-choice',choice:'allow',sessionId:'study',eventId:'old'},sender));
 await assert.rejects(extension.message({type:'notice-choice',choice:'allow',sessionId:'study',eventId:'study:1'},{...sender,url:'https://evil.test/'}));
 await extension.message({type:'notice-choice',choice:'allow',sessionId:'study',eventId:'study:1'},sender);
 const action=sent.find(x=>x.data.type==='external-choice');assert.equal(action.id,1);assert.equal(action.data.choice,'allow');assert.equal(action.data.eventId,'study:1');assert.equal(action.data.token,'x'.repeat(43));
});

test('expired extension pairing can be restored only by a fresh authenticated host handoff',async()=>{
 const f=fixture(),start={type:'start',token:'x'.repeat(43),rules:[]};
 await f.extension.message(start,f.sender);f.tick(60000);
 await assert.rejects(f.extension.message({type:'heartbeat'},f.sender),/invalid_session/);
 await f.extension.message(start,f.sender);
 assert.equal(f.sent.length,2);
 await f.extension.message({type:'heartbeat'},f.sender);assert.equal(f.sent.length,3);
});
