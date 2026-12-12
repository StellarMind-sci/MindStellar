import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,mkdir,writeFile} from 'node:fs/promises';
import {createServer, get as httpGet} from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {connectNativeInspector} from './helpers/native-inspector.mjs';

test('actual Windows window loads isolated native IPC and calls the provider without pairing',{timeout:120000},async t=>{
 const root=fileURLToPath(new URL('../../',import.meta.url)),packaged=process.env.MINDSTELLAR_PACKAGED_QA==='1',bundle=process.env.MINDSTELLAR_PACKAGED_DIR||path.join(root,'desktop/dist/personal/MindStellar-win32-x64'),profileRoot=packaged?path.join(bundle,'qa-profiles'):path.join(root,'tmp');await mkdir(profileRoot,{recursive:true});const profile=await mkdtemp(path.join(profileRoot,'desktop-qa-'));
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const portProbe=createServer();await new Promise(resolve=>portProbe.listen(0,'127.0.0.1',resolve));const port=portProbe.address().port;await new Promise(resolve=>portProbe.close(resolve));
 let inspectorPort;if(packaged||process.env.MINDSTELLAR_VISUAL_QA==='1'){const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));inspectorPort=probe.address().port;await new Promise(resolve=>probe.close(resolve));assert.notEqual(inspectorPort,port);}
 let stderr='',exitCode;const executable=packaged?path.join(bundle,'MindStellar.exe'):path.join(root,'desktop/node_modules/electron/dist/electron.exe');const child=spawn(executable,[...(packaged?[]:[path.join(root,'desktop')]),...(inspectorPort?['--inspect=127.0.0.1:'+inspectorPort]:[]),'--mindstellar-qa-profile='+profile,'--user-data-dir='+profile,'--remote-debugging-port='+port,'--remote-debugging-address=127.0.0.1','--enable-logging=stderr','--disable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows'],{windowsHide:true,env,stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',chunk=>{stderr+=chunk.toString();});child.stderr.on('data',chunk=>{stderr+=chunk.toString();});child.on('exit',code=>{exitCode=code;});child.on('error',error=>{stderr+=error.message;});t.after(()=>child.kill());
 let tabs;for(let i=0;i<250&&!tabs;i++){try{const candidates=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();if(candidates.some(tab=>tab.type==='page'))tabs=candidates;}catch{}if(!tabs&&exitCode!==undefined)break;if(!tabs)await new Promise(resolve=>setTimeout(resolve,100));}
 assert.ok(tabs,'Desktop did not start (exit '+exitCode+'): '+stderr.slice(-3000));
 const page=tabs.find(tab=>tab.type==='page');assert.ok(page);
 const socket=new WebSocket(page.webSocketDebuggerUrl);t.after(()=>socket.close());await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
 let sequence=0;const pending=new Map(),exceptions=[];
 socket.onmessage=({data})=>{const message=JSON.parse(data);if(message.method==='Runtime.exceptionThrown')exceptions.push(message.params.exceptionDetails);if(message.id){const operation=pending.get(message.id);if(!operation)return;pending.delete(message.id);clearTimeout(operation.timeout);message.error?operation.reject(new Error(JSON.stringify(message.error))):operation.resolve(message.result);}};
 socket.onclose=()=>{for(const operation of pending.values()){clearTimeout(operation.timeout);operation.reject(new Error('main window closed: '+stderr.slice(-3500)));}pending.clear();};
 const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence,timeout=setTimeout(()=>{pending.delete(id);reject(new Error('native_cdp_timeout:'+method+':'+id));},20000);pending.set(id,{resolve,reject,timeout});socket.send(JSON.stringify({id,method,params}));});
 const run=async expression=>{const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});assert.equal(result.exceptionDetails,undefined,JSON.stringify(result.exceptionDetails));return result.result.value;};
 await call('Runtime.enable');await call('Network.enable');await call('Network.setBlockedURLs',{urls:['https://*','http://*']});
 console.log('native_checkpoint: domains enabled');
 let ready=false;for(let i=0;i<200&&!ready;i++){ready=await run('!!window.MindStellarExperience?.plugins&&!!window.__mindstellarDesktopIpc');if(!ready)await new Promise(resolve=>setTimeout(resolve,50));}assert.ok(ready,JSON.stringify({stderr:stderr.slice(-3500),exceptions,page:await run('({url:location.href,ready:document.readyState,native:!!window.__mindstellarAdvisorNative,experience:!!window.MindStellarExperience,scripts:[...document.scripts].filter(script=>script.src).map(script=>script.src)})')}));
 await run('(async()=>{await MindStellarExperience.ready;await MindStellarExperience.plugins.install("ai-advisor");await MindStellarExperience.plugins.install("knowledge-base");})()');
 const flowCheck=await run(`(async()=>{
  const plugins=MindStellarExperience.plugins;
  await plugins.install('flow-focus');
  const permission=await __mindstellarFlow.request({action:'permission'});
  const blocked=await __mindstellarFlow.request({action:'start',payload:{sessionId:'before-consent'}});
  await plugins.uninstall('flow-focus');
  return {installedPermission:permission?.data?.enabled,startedWithoutConsent:blocked.ok,removed:!(await plugins.store.get('flow-focus'))};
 })()`);
 assert.deepEqual(flowCheck,{installedPermission:false,startedWithoutConsent:false,removed:true});
 assert.deepEqual(await run('({node:typeof require,native:window.__mindstellarAdvisorNative.platform})'),{node:'undefined',native:'windows'});
 assert.deepEqual(await run('({open:typeof __mindstellarAcademic.open,install:typeof __mindstellarAcademic.install,read:typeof __mindstellarAcademic.read})'),{open:'function',install:'function',read:'function'});
 await run("switchPage('settings');selectSettingsSection('permissions')");
 assert.equal(await run("__mindstellarPermissions.platform"),'windows');
 assert.equal(await run("__mindstellarPermissions.status().then(r=>r.state)"),'managed');
 assert.equal(await run("!!document.querySelector('[data-permission-center]')"),true);
 assert.equal((await run('__mindstellarAcademic.open({url:"",browser:"chrome"})')).code,'empty_url');
 assert.equal((await run('__mindstellarAcademic.open({url:"file:///C:/Windows",browser:"edge"})')).code,'invalid_url');
 if(packaged){
  const releaseView=await connectNativeInspector(inspectorPort,child.pid);t.after(()=>releaseView.close());
  await run('state.tasks.push({id:"desktop-release-persistence",title:"桌面持久化验证",subject:"测试",completed:false,createdAt:new Date().toISOString()});saveData();window.__releaseReload=true');
  await call('Page.reload');
  let restored=false;for(let i=0;i<200&&!restored;i++){restored=await run('!window.__releaseReload&&!!window.MindStellarExperience?.plugins');if(!restored)await new Promise(resolve=>setTimeout(resolve,50));}assert.ok(restored);
  await run('MindStellarExperience.ready');
  assert.equal(await run('state.tasks.some(task=>task.id==="desktop-release-persistence")'),true);
  await run('switchPage("learning-clock")');
  for(const [width,height] of [[1280,800],[620,720]]){
   await releaseView.resize(width,height);
   await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
   assert.equal(await run('document.documentElement.scrollWidth>innerWidth'),false);
   await releaseView.capture();await writeFile(path.join(root,'tmp','windows-release-'+width+'.png'),await releaseView.capture());
  }
  await call('Emulation.clearDeviceMetricsOverride');
 }
 console.log('native_checkpoint: bridge ready');
 await run('__mindstellarExperienceApi.commit(s=>{s.aiAdvisor=MindStellarExperience.advisor.getData();s.aiAdvisor.config.capabilities=["information_read"];s.aiAdvisor.config.permissions.plugins=true;delete s.aiAdvisor.config.libraryPermissionsVersion;})');
 assert.deepEqual(await run('MindStellarExperience.advisor.getData().config.capabilities'),['information_read']);
 assert.equal(await run('MindStellarExperience.advisor.listKnowledgeFiles().then(()=>false,()=>true)'),true,'packaged app must deny library access absent an explicit saved grant');
 console.log('native_checkpoint: saved library denial verified');

 const csp=await call('Runtime.evaluate',{expression:'(()=>{try{eval("1");return false;}catch(error){return error.name==="EvalError";}})()',returnByValue:true,allowUnsafeEvalBlockedByCSP:false});
 assert.equal(csp.result.value,true,'native page must block dynamic code evaluation');
 await run('window.MindStellarExperience.advisor.setPluginStatus("ai-advisor","installed")');
 const initial=await run('window.MindStellarExperience.advisor.status()');assert.equal(initial.runtime,'desktop');assert.equal(initial.connected,false);assert.equal(initial.supportsSubscription,true);
 assert.deepEqual((await run('window.MindStellarExperience.advisor.authStatus()')).accounts,[]);
 assert.match(initial.webEntryUrl??'',/^http:\/\/127\.0\.0\.1:\d+\/$/,'native app must expose its own authenticated local web entry');
 let nativeView;
 if(process.env.MINDSTELLAR_VISUAL_QA==='1'){
  nativeView=await connectNativeInspector(inspectorPort,child.pid);t.after(()=>nativeView.close());await nativeView.resize(907,676);
  await call('Emulation.setDeviceMetricsOverride',{width:907,height:676,deviceScaleFactor:1,mobile:false});
  await run('openSettings();selectSettingsSection("advisor");document.querySelector("[data-as-tab=connection]").click()');
  console.log('native_checkpoint: settings open');
  let logosReady=false;for(let i=0;i<100&&!logosReady;i++){logosReady=await run('[...document.querySelectorAll("[data-as-provider]")].slice(0,5).every(button=>button.querySelector("img")?.naturalWidth>0)');if(!logosReady)await new Promise(resolve=>setTimeout(resolve,50));}assert.ok(logosReady,'five bundled official logos must decode in the packaged page');
  await run('Promise.all(document.querySelector("#page-settings").getAnimations({subtree:true}).filter(animation=>Number.isFinite(animation.effect.getComputedTiming().iterations)).map(animation=>animation.finished.catch(()=>{})))');
  console.log('native_checkpoint: animations finished');
  const directory=path.join(root,'web/demos');await mkdir(directory,{recursive:true});
  const screenshot=async name=>{console.log('native_checkpoint: screenshot start '+name);await nativeView.capture();console.log('native_checkpoint: warm capture finished '+name);await run('new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error("qa_hidden_raf_suspended")),5000);requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(timer);resolve();}));})');console.log('native_checkpoint: frames advanced '+name);await writeFile(path.join(directory,name),await nativeView.capture());};
  const scrollTo=async selector=>run('(()=>{const anchor=document.querySelector('+JSON.stringify(selector)+'),header=document.querySelector("header");window.scrollBy(0,anchor.getBoundingClientRect().top-(header?.getBoundingClientRect().bottom||0)-16);})()');
  await scrollTo('[data-as-action=apply]');
  console.log('native_checkpoint: connection scrolled');
  const applyLayout=async()=>run('(()=>{const button=document.querySelector("[data-as-action=apply]"),r=button.getBoundingClientRect(),l=document.querySelector("#ai-advisor-launcher").getBoundingClientRect();return {clear:r.right<=l.x||r.x>=l.right||r.bottom<=l.y||r.y>=l.bottom,hit:button.contains(document.elementFromPoint(r.right-8,r.y+r.height/2)),inside:r.x>=0&&r.y>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth};})()');
  assert.deepEqual(await applyLayout(),{clear:true,hit:true,inside:true,overflow:false},await run('JSON.stringify({rect:document.querySelector("[data-as-action=apply]").getBoundingClientRect().toJSON(),viewport:{width:innerWidth,height:innerHeight},animations:document.querySelector("#page-settings").getAnimations({subtree:true}).map(animation=>({name:animation.animationName,state:animation.playState}))})'));await screenshot('ai-native-models-907.png');
  await run('document.querySelector("[data-as-provider=openai]").click();const mode=document.querySelector("[name=authMode]");mode.value="chatgpt";mode.dispatchEvent(new Event("change",{bubbles:true}));');
  await scrollTo('[data-as-auth]');await screenshot('ai-native-login-907.png');
  await nativeView.resize(390,844);await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await run('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');await run('document.querySelector("[data-as-action=apply]").scrollIntoView({block:"center"})');assert.deepEqual(await applyLayout(),{clear:true,hit:true,inside:true,overflow:false},await run('JSON.stringify({apply:document.querySelector("[data-as-action=apply]").getBoundingClientRect(),launcher:document.querySelector("#ai-advisor-launcher").getBoundingClientRect(),viewport:[innerWidth,innerHeight],scrollY,scrollHeight:document.documentElement.scrollHeight})'));await scrollTo('[data-as-auth]');await screenshot('ai-native-login-390.png');
  console.log('native_checkpoint: restoring wide window');await nativeView.resize(907,676);await call('Emulation.setDeviceMetricsOverride',{width:907,height:676,deviceScaleFactor:1,mobile:false});console.log('native_checkpoint: visual finished');
 }
 const requests=[];let failing=false;
 const server=createServer(async(req,res)=>{console.log('native_checkpoint: fixture received '+req.url);let body='';for await(const chunk of req)body+=chunk;requests.push({url:req.url,authorization:req.headers.authorization,body});res.setHeader('Content-Type','application/json');if(failing){res.writeHead(401);res.end(JSON.stringify({error:{message:'fixture-desktop-secret'}}));return;}res.end(JSON.stringify(req.url.endsWith('/models')?{data:[{id:'fixture-model'}]}:{choices:[{message:{content:'OK'}}],usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}}));});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
 const config={providerId:'custom-openai',baseUrl:'http://127.0.0.1:'+server.address().port+'/v1',authMode:'apiKey',model:'fixture-model'};
 console.log('native_checkpoint: provider configure');await run('window.MindStellarExperience.advisor.configure('+JSON.stringify(config)+',"fixture-desktop-secret")');assert.equal((await run('window.MindStellarExperience.advisor.status()')).connected,false);console.log('native_checkpoint: provider configured');
 assert.equal((await run('window.MindStellarExperience.advisor.listModels()')).models[0].id,'fixture-model');
 await run('window.MindStellarExperience.advisor.testConnection()');assert.equal((await run('window.MindStellarExperience.advisor.status()')).connected,true);
 console.log('native_checkpoint: provider verified');
 assert.ok(requests.every(request=>request.url.startsWith('/v1/')));assert.equal(requests[0].authorization,'Bearer fixture-desktop-secret');
 assert.equal(await run('JSON.stringify(state).includes("fixture-desktop-secret")'),false);
 const firstId=(await run('window.MindStellarExperience.advisor.status()')).config.connectionId;
 await run('window.MindStellarExperience.advisor.configure('+JSON.stringify({...config,baseUrl:config.baseUrl.replace('/v1','/alternate/v1')})+',"fixture-second-secret")');
 const secondId=(await run('window.MindStellarExperience.advisor.status()')).config.connectionId;
 assert.equal((await run('window.MindStellarExperience.advisor.connections()')).connections.length,2);
 const entryResponse=await new Promise((resolve,reject)=>httpGet(initial.webEntryUrl,res=>{res.resume();resolve(res);}).on('error',reject));assert.equal(entryResponse.statusCode,200);const cookie=entryResponse.headers['set-cookie'][0].split(';')[0];
 const runtime=await(await fetch(initial.webEntryUrl+'api/runtime',{headers:{cookie}})).json();assert.equal(runtime.personalBackend,true);
 const backend=async(action,payload={})=>{const response=await fetch(initial.webEntryUrl+'api/advisor',{method:'POST',headers:{cookie,Origin:new URL(initial.webEntryUrl).origin,'Content-Type':'application/json','X-MindStellar-CSRF':runtime.csrfToken},body:JSON.stringify({action,payload})});const envelope=await response.json();assert.equal(envelope.ok,true,JSON.stringify(envelope));return envelope.data;};
 await backend('selectConnection',{connectionId:firstId,model:'fixture-model'});await backend('testConnection');assert.equal(requests.at(-1).authorization,'Bearer fixture-desktop-secret');
 await backend('selectConnection',{connectionId:secondId,model:'fixture-model'});await backend('testConnection');assert.equal(requests.at(-1).authorization,'Bearer fixture-second-secret');assert.equal(requests.at(-1).url,'/alternate/v1/chat/completions');
 assert.equal((await run('window.MindStellarExperience.advisor.status()')).config.connectionId,secondId,'desktop and local web must share one active registry');
 failing=true;assert.equal(await run('window.MindStellarExperience.advisor.testConnection().then(()=>false,e=>e.code==="provider_credentials_rejected")'),true);assert.equal((await run('window.MindStellarExperience.advisor.status()')).connected,false);
 const encrypted=await readFile(path.join(profile,'advisor','advisor.dpapi'));assert.equal(encrypted.includes(Buffer.from('fixture-desktop-secret')),false);
 assert.equal(encrypted.includes(Buffer.from('fixture-second-secret')),false);
 await run('window.MindStellarExperience.advisor.disconnect()');assert.equal((await run('window.MindStellarExperience.advisor.status()')).configured,true);assert.equal((await backend('connections')).connections.length,1);
 await run('window.MindStellarExperience.advisor.disconnect()');assert.equal((await run('window.MindStellarExperience.advisor.status()')).configured,false);
 console.log('native_checkpoint: provider disconnected');
 await run('window.open("knowledge-base.html","knowledge_base_window")');
 let knowledge;for(let i=0;i<40&&!knowledge;i++){const current=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();knowledge=current.find(tab=>tab.type==='page'&&tab.url.endsWith('/knowledge-base.html'));if(!knowledge)await new Promise(resolve=>setTimeout(resolve,50));}
 assert.ok(knowledge,'installed knowledge-base entry must remain usable in the Windows application');
 console.log('native_checkpoint: knowledge opened');
 const childSocket=new WebSocket(knowledge.webSocketDebuggerUrl);t.after(()=>childSocket.close());await new Promise((resolve,reject)=>{childSocket.onopen=resolve;childSocket.onerror=reject;});let childSequence=0;const childPending=new Map();
 childSocket.onmessage=({data})=>{const message=JSON.parse(data);if(message.id){const operation=childPending.get(message.id);childPending.delete(message.id);message.error?operation.reject(new Error(JSON.stringify(message.error))):operation.resolve(message.result);}};
 childSocket.onclose=()=>{for(const operation of childPending.values())operation.reject(new Error('child window closed: '+stderr.slice(-3000)));childPending.clear();};
 const childCall=(method,params={})=>new Promise((resolve,reject)=>{const id=++childSequence;childPending.set(id,{resolve,reject});childSocket.send(JSON.stringify({id,method,params}));});
 await childCall('Network.enable');await childCall('Network.setBlockedURLs',{urls:['https://*','http://*']});await childCall('Page.reload');
 let childReady=false;for(let i=0;i<100&&!childReady;i++){childReady=(await childCall('Runtime.evaluate',{expression:'!!window.knowledgeWorkspace',returnByValue:true})).result.value;if(!childReady)await new Promise(resolve=>setTimeout(resolve,50));}assert.ok(childReady);
 const childBoundary=await childCall('Runtime.evaluate',{expression:'({node:typeof require,ipc:typeof window.__mindstellarDesktopIpc,opener:window.opener===null})',returnByValue:true});
 assert.deepEqual(childBoundary.result.value,{node:'undefined',ipc:'undefined',opener:true});
 await childCall('Runtime.evaluate',{expression:'setTimeout(()=>document.querySelector("[data-action=home]").click(),0);true',returnByValue:true}).catch(()=>{});
 let returned=false;for(let i=0;i<50&&!returned;i++){returned=!(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).some(tab=>tab.id===knowledge.id);if(!returned)await new Promise(resolve=>setTimeout(resolve,50));}assert.ok(returned,'knowledge-base return must focus the original app instead of navigating to a missing legacy file');
 assert.deepEqual(exceptions,[]);
});
