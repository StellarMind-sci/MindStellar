import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {secureProviderFetch} from '../modules/network.mjs';

test('provider SSE headers and terminal event are available before upstream EOF',async t=>{
 const server=createServer((req,res)=>{res.setHeader('Content-Type','text/event-stream');res.flushHeaders();res.write('data: {"type":"response.completed"}\n\n');});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
 const controller=new AbortController();t.after(()=>controller.abort());
 const response=await Promise.race([secureProviderFetch('http://127.0.0.1:'+server.address().port,{signal:controller.signal}),new Promise(resolve=>setTimeout(()=>resolve(null),400))]);
 assert.ok(response,'headers must not wait for the provider to close its stream');
 const reader=response.body.getReader();const chunk=await reader.read();assert.match(new TextDecoder().decode(chunk.value),/response.completed/);await reader.cancel();
});

test('streaming transport aborts pending reads and bounds provider response bytes',{timeout:3000},async t=>{
 const server=createServer((req,res)=>{res.flushHeaders();if(req.url==='/large')res.end(Buffer.alloc(2*1024*1024+1));else res.write('first');});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));const base='http://127.0.0.1:'+server.address().port;
 const controller=new AbortController();const response=await secureProviderFetch(base,{signal:controller.signal});const reader=response.body.getReader();await reader.read();controller.abort();await assert.rejects(reader.read());
 const large=await secureProviderFetch(base+'/large');await assert.rejects(large.arrayBuffer(),/provider_response_too_large/);
});
