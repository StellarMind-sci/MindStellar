import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createFlowMonitor} from '../server/flow-monitor.mjs';
import {createPersonalServer} from '../server/personal-server.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';

async function targetConnection(browser,targetId){
 const port=(await readFile(path.join(browser.profile,'DevToolsActivePort'),'utf8')).split('\n')[0];
 const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 const socket=new WebSocket(targets.find(t=>t.id===targetId).webSocketDebuggerUrl),pending=new Map();let seq=0;
 socket.onmessage=event=>{const value=JSON.parse(event.data),item=pending.get(value.id);if(item){pending.delete(value.id);value.error?item.reject(Error(JSON.stringify(value.error))):item.resolve(value.result);}};
 await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
 return {close:()=>socket.close(),call(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});}};
}
const eventually=async check=>{for(let i=0;i<100;i++){if(await check())return;await new Promise(resolve=>setTimeout(resolve,100));}assert.fail('condition did not become true');};
function descendants(node){return [node,...[...(node.children??[]),...(node.shadowRoots??[])].flatMap(descendants)];}

test('isolated Edge extension shows website overlay and all three actions reach the real server',{skip:process.env.MINDSTELLAR_FLOW_EXTENSION_SMOKE!=='1',timeout:60000},async t=>{
 const fixture=createServer((_req,res)=>{res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end('<!doctype html><meta charset="utf-8"><title>隔离心流网页</title><h1>隔离网页通知验证</h1><p>此页面不包含用户数据。</p>');});
 await new Promise(resolve=>fixture.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{fixture.closeAllConnections();fixture.close(resolve);}));
 let server;const application=/msedge\.exe$/i.test(process.env.CHROME_PATH??'')?'msedge.exe':'chrome.exe';
 const monitor=createFlowMonitor({appOrigin:()=>server?.origin,nativeFactory:async emit=>{const timer=setInterval(()=>emit({type:'sample',application,locked:false}),250);return {stop(){clearInterval(timer);}};}});
 server=await createPersonalServer({connection:{request:async()=>({})},webRoot:fileURLToPath(new URL('../',import.meta.url)),flowMonitor:monitor});t.after(()=>server.close());
 const directory=fileURLToPath(new URL('../flow-extension/',import.meta.url));
 const browser=await startChrome({spawn:(exe,args,options)=>spawn(exe,[...args.slice(0,-1),'--no-proxy-server','--host-resolver-rules=MAP flow-fixture.test 127.0.0.1:'+fixture.address().port,'--disable-extensions-except='+directory,'--load-extension='+directory,args.at(-1)],options)});t.after(()=>browser.close());
 await browser.call('Network.setBlockedURLs',{urls:['https://*']});await browser.call('Page.navigate',{url:server.entryUrl});await browser.waitFor('document.readyState === "complete"');
 await browser.run(`(async()=>{const {createFlowMonitorClient}=await import('/modules/flow-monitor-client.mjs');window.__overlayClient=createFlowMonitorClient({onStatus:s=>window.__overlayStatus=s});await __overlayClient.start({sessionId:'overlay-smoke',rules:[]});})()`);
 await browser.waitFor('__overlayStatus?.ready===true');
 for(const choice of ['allow','block','return']){
  const url='http://flow-fixture.test/'+choice;
  const {targetId}=await browser.call('Target.createTarget',{url});const page=await targetConnection(browser,targetId);t.after(()=>page.close());
  let buttons=[];
  await eventually(async()=>{const tree=await page.call('DOM.getDocument',{depth:-1,pierce:true});buttons=descendants(tree.root).filter(x=>x.nodeName==='BUTTON');return buttons.length===3;});
  const label={allow:'允许学习',block:'列入禁止',return:'返回学习'}[choice];
  const button=buttons.find(node=>descendants(node).some(n=>n.nodeValue===label));assert.ok(button,'real extension button '+label);
  if(choice==='allow'){
   await page.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});const shot=await page.call('Page.captureScreenshot',{format:'png'});await mkdir(new URL('../test-results/',import.meta.url),{recursive:true});await writeFile(new URL('../test-results/flow-extension-real-grey.png',import.meta.url),Buffer.from(shot.data,'base64'));
  }
  const {object}=await page.call('DOM.resolveNode',{nodeId:button.nodeId});await page.call('Runtime.callFunctionOn',{objectId:object.objectId,functionDeclaration:'function(){this.click();}'});
  if(choice==='return')await eventually(()=>monitor.status().current.value.startsWith(server.origin));
  else await eventually(()=>monitor.status().current.value===url&&monitor.status().current.classification===choice);
  assert.ok(monitor.status().events.some(event=>event.type===(choice==='return'?'return':'choice')&&(choice==='return'||event.rule.classification===choice)));
  if(choice==='block'){
   let nodes;await eventually(async()=>{nodes=descendants((await page.call('DOM.getDocument',{depth:-1,pierce:true})).root);return nodes.some(n=>n.nodeValue?.includes('秒内返回学习'));});
   await page.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});const shot=await page.call('Page.captureScreenshot',{format:'png'});await writeFile(new URL('../test-results/flow-extension-real-block.png',import.meta.url),Buffer.from(shot.data,'base64'));
  }
  page.close();await browser.call('Target.closeTarget',{targetId});
 }
 await browser.run('__overlayClient.stop()');assert.equal(monitor.status().active,false);
});

// Explicit opt-in: a disposable browser profile and simulated foreground source.
// This proves browser transport only, never Windows foreground/lock/sleep accuracy.
test('isolated Chromium browser authenticates extension heartbeat and redirects a blocked tab',{skip:process.env.MINDSTELLAR_FLOW_EXTENSION_SMOKE!=='1',timeout:45000},async t=>{
 const application=/msedge\.exe$/i.test(process.env.CHROME_PATH??'')?'msedge.exe':'chrome.exe';
 let server;const monitor=createFlowMonitor({appOrigin:()=>server?.origin,nativeFactory:async emit=>{const timer=setInterval(()=>emit({type:'sample',application,locked:false}),500);return {stop(){clearInterval(timer);}};}});
 server=await createPersonalServer({connection:{request:async()=>({})},webRoot:fileURLToPath(new URL('../',import.meta.url)),flowMonitor:monitor});t.after(()=>server.close());
 const directory=fileURLToPath(new URL('../flow-extension/',import.meta.url));
 const browser=await startChrome({spawn:(exe,args,options)=>spawn(exe,[...args.slice(0,-1),'--enable-unsafe-extension-debugging','--disable-extensions-except='+directory,'--load-extension='+directory,args.at(-1)],options)});t.after(()=>browser.close());
 try{const loaded=await browser.call('Extensions.loadUnpacked',{path:directory});t.diagnostic('DevTools extension loader: '+JSON.stringify(loaded));}catch(error){t.diagnostic('DevTools extension loader unavailable: '+error.message);}
 await browser.call('Network.setBlockedURLs',{urls:['https://*']});await browser.call('Page.navigate',{url:server.entryUrl});await browser.waitFor('document.readyState === "complete"');
 await browser.run(`(async()=>{const {createFlowMonitorClient}=await import('/modules/flow-monitor-client.mjs');window.__flowTestClient=createFlowMonitorClient({onStatus:s=>window.__flowTestStatus=s});await __flowTestClient.start({sessionId:'browser-smoke',rules:[{kind:'website',value:'blocked.test',classification:'block'}]});})()`);
 try{await browser.waitFor('window.__flowTestStatus?.ready === true','actual extension heartbeat (Chrome may forbid command-line extension loading)');}catch(error){t.diagnostic('Monitor: '+JSON.stringify(await browser.run('__flowTestStatus')));t.diagnostic('Targets: '+JSON.stringify((await browser.call('Target.getTargets')).targetInfos.map(target=>({type:target.type,url:target.url}))));throw error;}
 assert.equal(await browser.run('__flowTestStatus.extension.connected'),true);
 const blockedTab=await browser.call('Target.createTarget',{url:'https://blocked.test/path?private=1'});let redirected=false;
 for(let i=0;i<60;i++){const target=(await browser.call('Target.getTargets')).targetInfos.find(target=>target.targetId===blockedTab.targetId);if(target?.url.startsWith('chrome-extension://')&&target.url.endsWith('/blocked.html')){redirected=true;break;}await new Promise(resolve=>setTimeout(resolve,100));}
 assert.equal(redirected,true,'actual independent extension redirects reserved test domain');
 await browser.run('__flowTestClient.poll()');assert.equal(await browser.run('__flowTestStatus.current.classification'),'block');assert.equal(await browser.run('__flowTestStatus.current.value'),'https://blocked.test/path');
 await browser.call('Target.closeTarget',{targetId:blockedTab.targetId});
 await browser.run('__flowTestClient.stop()');assert.equal(await browser.run('__flowTestClient.status().active'),false);
});
