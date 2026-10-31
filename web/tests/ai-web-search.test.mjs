import test from 'node:test';
import assert from 'node:assert/strict';
import {createWebSearch} from '../server/web-search.mjs';
import {createAdvisorTransport} from '../modules/ai-advisor-transport.mjs';
const html='<html><ol id="b_results"><li class="b_algo"><h2><a href="https://example.org/page?a=1&amp;b=2">A &amp; B</a></h2><div class="b_caption"><p>Public <strong>text</strong></p></div></li><li class="b_algo"><h2><a href="javascript:alert(1)">Bad</a></h2></li></ol></html>';
test('search returns bounded source results and only fetches fixed provider query',async()=>{
 const calls=[],search=createWebSearch({fetch:async(url,init)=>{calls.push({url:String(url),init});return new Response(html);}});
 const result=await search({query:'  JavaScript MDN  ',maxResults:1});
 assert.equal(result.query,'JavaScript MDN');assert.equal(result.provider,'bing');assert.equal(result.untrusted,true);
 assert.deepEqual(result.results,[{title:'A & B',url:'https://example.org/page?a=1&b=2',snippet:'Public text'}]);
 assert.equal(new URL(calls[0].url).hostname,'www.bing.com');assert.equal(new URL(calls[0].url).searchParams.get('q'),'JavaScript MDN');assert.equal(calls[0].init.redirect,'error');
});
test('regional redirect uses a new fixed query, never supplied location',async()=>{
 const calls=[],search=createWebSearch({fetch:async url=>{calls.push(String(url));return calls.length===1?new Response('',{status:302,headers:{Location:'http://127.0.0.1/private'}}):new Response(html);}});
 await search({query:'test'});assert.equal(calls.length,2);assert.equal(new URL(calls[1]).hostname,'cn.bing.com');
});
test('query and result limits reject before network, abort is preserved',async()=>{
 let count=0;const search=createWebSearch({fetch:async()=>{count++;return new Response(html);}});
 for(const input of [{query:''},{query:'a'.repeat(501)},{query:'ok',maxResults:11},{query:'ok',maxResults:1.2},{query:42}])await assert.rejects(search(input),e=>e.code==='web_search_input_invalid');
 const signal=AbortSignal.abort();await assert.rejects(search({query:'ok',signal}),e=>e.name==='AbortError');assert.equal(count,0);
});
test('blocked, oversized and unrecognized responses fail honestly',async()=>{
 for(const response of [new Response('captcha',{status:403}),new Response('<html>captcha</html>'),new Response('x'.repeat(1100000))]){
  await assert.rejects(createWebSearch({fetch:async()=>response})({query:'ok'}),e=>['web_search_unavailable','web_search_response_invalid'].includes(e.code));
 }
});
test('transport exposes search and propagates abort signal without serializing it',async()=>{
 let seen;const signal=new AbortController().signal,api=createAdvisorTransport({native:null,backend:true,fetch:async(url,init)=>{seen=init;return Response.json({ok:true,data:{results:[]}});}});
 assert.deepEqual(await api.searchWeb({query:'hello',maxResults:3,signal}),{results:[]});assert.equal(seen.signal,signal);assert.deepEqual(JSON.parse(seen.body),{action:'searchWeb',payload:{query:'hello',maxResults:3}});
});

test('HTTP search requires session and CSRF and rejects arbitrary endpoint fields',async t=>{
 const {createPersonalServer}=await import('../server/personal-server.mjs');
 const {fileURLToPath}=await import('node:url');let searches=0;
 const server=await createPersonalServer({webRoot:fileURLToPath(new URL('..',import.meta.url)),connection:{request:async()=>({})},searchWeb:async input=>{searches++;assert.ok(input.signal instanceof AbortSignal);return {query:input.query,results:[{title:'Source',url:'https://example.org/',snippet:'Content'}],untrusted:true};}});
 t.after(()=>server.close());
 const request=(headers={},payload={query:'test'})=>fetch(server.origin+'/api/advisor',{method:'POST',headers:{'Content-Type':'application/json',Origin:server.origin,...headers},body:JSON.stringify({action:'searchWeb',payload})});
 assert.equal((await request()).status,401);
 const {get}=await import('node:http');
 const cookie=await new Promise((resolve,reject)=>{get(server.origin,res=>{res.resume();resolve(res.headers['set-cookie']?.[0]?.split(';')[0]);}).on('error',reject);});assert.ok(cookie);
 const runtime=await (await fetch(server.origin+'/api/runtime',{headers:{Cookie:cookie}})).json();
 assert.ok(runtime.capabilities.actions.includes('searchWeb'));
 assert.equal((await request({Cookie:cookie})).status,403);
 const headers={Cookie:cookie,'X-MindStellar-CSRF':runtime.csrfToken};
 assert.equal((await request(headers,{query:'test',url:'http://127.0.0.1/'})).status,400);
 const result=await (await request(headers)).json();assert.equal(result.ok,true);assert.equal(result.data.untrusted,true);assert.equal(searches,1);
});
test('active cancellation and provider deadline interrupt fetch',async()=>{
 const fetch=async(url,{signal})=>new Promise((resolve,reject)=>{signal.addEventListener('abort',()=>reject(signal.reason),{once:true});});
 const controller=new AbortController(),pending=createWebSearch({fetch})({query:'test',signal:controller.signal});controller.abort();await assert.rejects(pending,e=>e.name==='AbortError');
 const keepAlive=setTimeout(()=>{},100);try{await assert.rejects(createWebSearch({fetch,timeoutMs:5})({query:'test'}),e=>e.code==='request_timeout');}finally{clearTimeout(keepAlive);}
});
test('direct browser mode cannot silently claim web search support',async()=>{
 await assert.rejects(createAdvisorTransport({native:null,backend:false}).searchWeb({query:'test'}),e=>e.code==='web_search_backend_required');
});

test('search excludes truncated, credentialed, local and duplicate source URLs',async()=>{
 const urls=['https://docs.example.org/Guide...','https://user:pass@example.org/','http://127.0.0.1/private','https://example.org/page','https://example.org/page'];
 const body=urls.map(url=>'<li class="b_algo"><h2><a href="'+url+'">Source</a></h2></li>').join('');
 const result=await createWebSearch({fetch:async()=>new Response(body)})({query:'source'});
 assert.equal(result.results.length,1);assert.equal(result.results[0].url,'https://example.org/page');
});
