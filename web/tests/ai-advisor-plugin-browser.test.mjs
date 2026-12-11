import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {startChrome} from './helpers/chrome-browser.mjs';

test('plugin task composer renders, generates, persists and restores across desktop and narrow dark views',async()=>{
 const server=createServer(async(req,res)=>{
  if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="--bg-card:#fff;--text:#222;--text-muted:#666;--border:#ddd;--accent:#4c8458"></body></html>');return;}
  if(!/^\/[a-zA-Z0-9_-]+\.mjs$/.test(req.url)){res.writeHead(404).end();return;}
  try{res.setHeader('Content-Type','text/javascript');res.end(await readFile(new URL('../modules'+req.url,import.meta.url)));}catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
 try{
  browser=await startChrome();await browser.call('Network.setBlockedURLs',{urls:[]});await browser.call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await browser.waitFor('document.readyState === "complete"');
  await browser.run(`(async()=>{
   const {createAdvisorService}=await import('/ai-advisor-service.mjs');const {createAdvisorDefaults}=await import('/ai-advisor-domain.mjs');
   const {initializeAdvisorWindow}=await import('/ai-advisor-window.mjs');const {startAdvisorPluginCreation}=await import('/ai-advisor-plugin-task.mjs');
   window.state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:createAdvisorDefaults()};state.aiAdvisor.config.model='browser-test-model';
   window.imports=[];window.requests=[];window.errors=[];
   const pkg={manifest:{schemaVersion:1,id:'generated-cards',name:'生成卡片',version:'1.0.0',description:'复习',tags:['学习'],kind:'sandbox',entry:'index.html'},files:{'index.html':'<button>下一张</button>'}};
   window.service=createAdvisorService({getState:()=>state,commit:async fn=>{const next=structuredClone(state);fn(next);state=next;},importGeneratedPlugin:async(value,{guard})=>{guard();imports.push(value);}},{transport:{chat:async request=>{requests.push(request);return {text:JSON.stringify(pkg),toolCalls:[]};},syncBackground:async()=>({})},knowledgeLibrary:null});
   window.ui=initializeAdvisorWindow({...service,onError:error=>errors.push(error.message)});service.subscribe(()=>ui.render());ui.setInstalled(true);
   await startAdvisorPluginCreation(service,args=>ui.open(args));window.taskId=service.getData().activeConversationId;
  })()`);
  assert.match(await browser.run('document.querySelector("#ai-advisor-input").value'),/插件名称/);
  assert.equal(await browser.run('requests.length'),0);
  assert.equal(await browser.run('document.querySelector("#ai-advisor-mode").disabled'),true);
  assert.equal(await browser.run('document.querySelector("#ai-advisor-attach").disabled'),true);
  await browser.run('document.querySelector("#ai-advisor-input").value="创建一个复习卡片插件"');await browser.click('#ai-advisor-send');
  await browser.waitFor('imports.length === 1 && document.querySelector("#ai-advisor-messages").textContent.includes("个人区")');
  assert.deepEqual(await browser.run('errors'),[]);assert.equal(await browser.run('requests[0].config.model'),'browser-test-model');
  await browser.run('ui.close();ui.open()');assert.match(await browser.run('document.querySelector("#ai-advisor-messages").textContent'),/生成卡片/);
  await browser.run('service.selectConversation("default")');assert.equal(await browser.run('document.querySelector("#ai-advisor-mode").disabled'),false);
  await browser.run('service.selectConversation(taskId)');
  for(const [width,height,dark] of [[1280,900,false],[390,844,true]]){
   await browser.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
   await browser.run(`Object.assign(document.body.style,{background:'${dark?'#151a17':'#fff'}',color:'${dark?'#eee':'#222'}',colorScheme:'${dark?'dark':'light'}'});for(const [key,value]of Object.entries({'--bg-card':'${dark?'#202421':'#fff'}','--soft-surface':'${dark?'#191e1b':'#fffdf8'}','--soft-line':'${dark?'#3c483f':'#e2ded2'}','--accent-ink':'${dark?'#a3d2ab':'#246b2a'}','--text':'${dark?'#eee':'#222'}','--text-muted':'${dark?'#a0a7a2':'#666'}'}))document.body.style.setProperty(key,value);ui.open();ui.render()`);
   const bounds=await browser.run('(()=>{const r=document.querySelector("#ai-advisor-window").getBoundingClientRect();return {left:r.left,right:r.right,bottom:r.bottom,width:innerWidth,height:innerHeight}})()');
   assert.ok(bounds.left>=0&&bounds.right<=bounds.width+1&&bounds.bottom<=bounds.height+1,JSON.stringify(bounds));
   await mkdir(new URL('../test-results/',import.meta.url),{recursive:true});
   await browser.screenshot(new URL('../test-results/plugin-ai-'+width+'.png',import.meta.url));
  }
  await browser.run('ui.dispose();service.dispose()');
  await browser.run(`(async()=>{
   const {initializeAdvisorRuntime}=await import('/ai-advisor-runtime.mjs');
   window.runtime=initializeAdvisorRuntime({getState:()=>state,commit:async fn=>{const next=structuredClone(state);fn(next);state=next;},toast:message=>errors.push(message)});
   await runtime.selectConversation('default');await runtime.updateData(d=>{d.messages.push({id:'retained-message',conversationId:'default',role:'user',text:'保留原会话内容',contextCategories:[],createdAt:new Date().toISOString(),status:'sent'});});runtime.open();
   document.querySelector('#ai-advisor-input').value='保留原会话草稿';
  })()`);
  await browser.click('#ai-advisor-mode');
  assert.equal(await browser.run('document.querySelector("[data-advisor-plugin-task]").textContent'),'任务模式 · 制作插件');
  await browser.click('[data-advisor-plugin-task]');await browser.waitFor('document.querySelector("#ai-advisor-input").value.includes("插件名称")');
  assert.equal(await browser.run('runtime.getData().conversations.find(c=>c.id===runtime.getData().activeConversationId).task'),'plugin-create');
  assert.equal(await browser.run('runtime.getEmbeddedApi().startPluginCreation === runtime.startPluginCreation'),true);
  assert.equal(await browser.run('runtime.getData().messages.some(m=>m.id==="retained-message")'),true);
  assert.equal(await browser.run('runtime.getData().messages.filter(m=>m.conversationId===runtime.getData().activeConversationId).length'),0);
  await browser.run('runtime.selectConversation("default")');
  assert.equal(await browser.run('document.querySelector("#ai-advisor-input").value'),'保留原会话草稿');
  assert.match(await browser.run('document.querySelector("#ai-advisor-messages").textContent'),/保留原会话内容/);
  await browser.run('runtime.dispose()');
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
},{timeout:60000});
