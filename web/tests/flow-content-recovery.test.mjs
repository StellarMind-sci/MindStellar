import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

test('page content bridge re-pairs after an expired heartbeat using its original scoped credentials',async()=>{
 const source=await readFile(new URL('../browser-extension/flow-content.js',import.meta.url),'utf8');
 const listeners={},sent=[];let heartbeat,starts=0,valid=true;
 const win={};win.top=win;win.addEventListener=(name,cb)=>{listeners[name]=cb;};
 const location={protocol:'http:',hostname:'127.0.0.1',port:'18765',pathname:'/',origin:'http://127.0.0.1:18765'};
 const chrome={runtime:{id:'test',onMessage:{addListener(){}},sendMessage:async data=>{sent.push(data);if(data.type==='start'){starts++;valid=true;return {ok:true};}if(data.type==='heartbeat')return {ok:valid};return {ok:true};}}};
 const document={documentElement:{dataset:{}}};
 vm.runInNewContext(source,{window:win,document,location,chrome,setInterval:cb=>{heartbeat=cb;return 1;},clearInterval(){},fetch(){throw Error('unexpected');}});
 const fromHost=data=>listeners.message({source:win,origin:location.origin,stopImmediatePropagation(){},data:{source:'mindstellar-flow-page',...data}});
 await fromHost({type:'start',token:'x'.repeat(43),csrf:'test',rules:[]});
 valid=false;await heartbeat();await new Promise(r=>setImmediate(r));
 assert.equal(starts,2,'the host must restore the same scoped pairing after expiry');
 assert.equal(sent.at(-1).token,'x'.repeat(43));
 await fromHost({type:'stop'});
 valid=false;await heartbeat();assert.equal(starts,2,'stopped bridge never re-pairs');
});
