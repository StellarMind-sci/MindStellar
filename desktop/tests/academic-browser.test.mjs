import test from 'node:test';
import assert from 'node:assert/strict';
import {createAcademicBrowser,createAcademicReceiver,browserExecutable} from '../modules/academic-browser.mjs';
import {BROWSER_EXTENSION_ORIGIN} from '../../web/modules/browser-release.mjs';

test('desktop school selection uses the chosen browser and only accepts captures from the packaged extension',async()=>{
 let starts=0;
 const capture={schema:'mindstellar.academic.capture.v1',tables:['<table></table>']};
 const host=createAcademicBrowser({find:browser=>browser==='edge'?'edge.exe':null,launch:async(exe,[url])=>{
  assert.equal(exe,'edge.exe');starts++;
  if(starts===1)return;
  const target=new URL(url),params=new URLSearchParams(target.hash.slice(1)),receiver=params.get('receiver');
  assert.equal(target.href.split('#')[0],BROWSER_EXTENSION_ORIGIN+'/desktop-academic.html');
  assert.equal(params.get('origin'),'https://school.example');
  const send=(origin,payload)=>fetch(receiver,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({requestId:'test',payload})});
  assert.equal((await send(new URL(receiver).origin,{type:'capture',capture})).status,403);
  assert.equal((await send(BROWSER_EXTENSION_ORIGIN,{type:'connected'})).status,200);
  assert.deepEqual(await (await send(BROWSER_EXTENSION_ORIGIN,{type:'capture',capture})).json(),{ok:true});
 }});
 assert.equal((await host.open({browser:'edge',url:'https://school.example/login'})).ok,true);
 assert.deepEqual(await host.read({browser:'edge'}),{ok:true,payload:capture});host.close();
});

test('desktop browser validates URLs before opening and separates unavailable and failed launch',async()=>{
 let calls=0,closed=0,args;
 const host=createAcademicBrowser({find:()=>'/chrome.exe',receiver:async()=>({url:'http://127.0.0.1/receiver',close(){closed++;}}),launch:async(executable,urls)=>{calls++;args=urls;}});
 assert.equal((await host.open({url:' '})).code,'empty_url');
 assert.equal((await host.open({url:'javascript:alert(1)'})).code,'invalid_url');
 assert.equal(calls,0);
 assert.equal((await host.open({url:'jw.example.edu.cn',browser:'chrome'})).ok,true);
 assert.deepEqual(args,['https://jw.example.edu.cn/']);host.close();assert.equal(closed,0);
 assert.equal((await createAcademicBrowser({find:()=>null}).open({url:'https://jw.example.edu.cn'})).code,'browser_unavailable');
 const failure=createAcademicBrowser({find:()=>'/edge.exe',receiver:async()=>({url:'x',close(){closed++;}}),launch:async()=>{throw Error('spawn');}});
 assert.equal((await failure.open({url:'https://jw.example.edu.cn'})).code,'launch_failed');assert.equal(closed,0);
 assert.equal(browserExecutable('cmd',{},()=>true),null);
});
test('receiver requires own origin and token, and relays client preview acknowledgement',async()=>{
 const captured=[];const receiver=await createAcademicReceiver(async input=>{captured.push(input);return {ok:input.payload.accepted,error:'请打开客户端导入预览'};});
 try{const origin=new URL(receiver.url).origin;
 assert.equal((await fetch(origin+'/')).status,404);
 const page=await (await fetch(receiver.url)).text();assert.match(page,/data-mindstellar-academic-receiver/);
 const send=(payload,source=origin)=>fetch(receiver.url,{method:'POST',headers:{Origin:source,'Content-Type':'application/json'},body:JSON.stringify({requestId:'a',payload})});
 assert.equal((await send({},'https://evil.example')).status,403);assert.equal(captured.length,0);
 assert.deepEqual(await (await send({accepted:false})).json(),{ok:false,error:'请打开客户端导入预览'});
 assert.deepEqual(await (await send({accepted:true})).json(),{ok:true});assert.equal(captured.length,2);
 }finally{receiver.close();}
});
