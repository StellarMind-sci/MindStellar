import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {startChrome} from './helpers/chrome-browser.mjs';

test('complete chat UI applies a chosen action, renders Markdown and exposes a real file',{timeout:120000},async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));
 const formal=await readFile(new URL('../知星MindStellar-v1.0.html',import.meta.url),'utf8');
 const css=[...formal.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m=>m[1]).join('\n');
 const entry=`import {createAdvisorService} from './modules/ai-advisor-service.mjs';
 import {createAdvisorDefaults} from './modules/ai-advisor-domain.mjs';
 import {initializeAdvisorWindow} from './modules/ai-advisor-window.mjs';
 window.state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},tasks:[],sessions:[],aiAdvisor:createAdvisorDefaults()};state.aiAdvisor.config.model='验收模型';state.aiAdvisor.window={x:100,y:24,width:700,height:720,launcher:{x:820,y:690}};
 let round=0;const transport={chat:async()=>{round++;if(round===1)return {toolCalls:[{id:'card',name:'present_card',arguments:{title:'复习安排',summary:'**建议重点**\\n\\n| 科目 | 时长 |\\n| --- | --- |\\n| 数学 | 25 分钟 |',items:[{label:'说明',value:'先复习 **图论**，再做两道练习。'}],fields:[{id:'subject',label:'选择科目',type:'choice',options:['数学','英语'],value:'数学'}]}},{id:'file',name:'create_file',arguments:{filename:'学习计划.md',format:'md',content:'# 学习计划\\n复习图论 25 分钟'}}]};if(round===3)return {toolCalls:[{id:'task',name:'task_create',arguments:{title:'复习图论',subject:'数学'}}]};return {text:round>=5?'**已创建任务**：复习图论。':'已整理 **学习建议**，请选择科目并确认。'};}};
 window.service=createAdvisorService({getState:()=>state,commit:async fn=>{const draft=structuredClone(state);fn(draft);state=draft;}},{transport,autoSync:false});
 window.ui=initializeAdvisorWindow({...service,speak:async()=>{},onError:e=>{window.uiError=e.message;}});service.subscribe(()=>ui.render());ui.setInstalled(true);ui.open();`;
 const bundle=await build({stdin:{contents:entry,resolveDir:root},bundle:true,write:false,format:'iife',platform:'browser'});
 const server=createServer((req,res)=>{res.setHeader('Content-Type',req.url==='/bundle.js'?'text/javascript':'text/html; charset=utf-8');res.end(req.url==='/bundle.js'?bundle.outputFiles[0].contents:'<!doctype html><html lang="zh"><meta charset="utf-8"><style>'+css+'</style><body><script src="/bundle.js"></script></body></html>');});
 let b;
 try{await new Promise(r=>server.listen(0,'127.0.0.1',r));b=await startChrome();await b.call('Network.setBlockedURLs',{urls:[]});await b.call('Emulation.setDeviceMetricsOverride',{width:920,height:800,deviceScaleFactor:1,mobile:false});await b.call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await b.waitFor('!!window.service');
 await b.fill('#ai-advisor-input','请给我学习建议，生成学习计划文件。');await b.click('#ai-advisor-send');await b.waitFor('state.aiAdvisor.messages.some(m=>m.role==="assistant")');
 assert.equal(await b.run('document.querySelectorAll("[data-message-role=assistant] .ai-advisor-card").length'),1);
 assert.equal(await b.run('document.querySelectorAll(".ai-advisor-card table").length'),1);
 assert.ok(await b.run('!!document.querySelector(".ai-advisor-card strong")'));
 assert.equal(await b.run('document.querySelectorAll("[data-message-artifact]").length'),1);
 await b.run('document.querySelector(".ai-advisor-card").scrollIntoView({block:"center"})');
 await mkdir(new URL('../../tmp/',import.meta.url),{recursive:true});await b.screenshot(fileURLToPath(new URL('../../tmp/advisor-completion-920.png',import.meta.url)));
 await b.click('[data-proposal-action=approve]');await b.waitFor('state.aiAdvisor.proposals.some(p=>p.tool==="task_create")');
 assert.equal(await b.run('state.tasks.length'),0);
 await b.click('[data-proposal-id] [data-proposal-action=approve]:not(:disabled)');await b.waitFor('state.tasks.length===1&&state.aiAdvisor.messages.some(m=>m.text?.includes("已创建任务"))');
 assert.equal(await b.run('state.tasks[0].title'),'复习图论');assert.equal(await b.run('window.uiError||null'),null);assert.equal(await b.run(`document.querySelector('#ai-advisor-messages').textContent.includes('proposalId')`),false);
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await b.run('window.dispatchEvent(new Event("resize"));document.querySelector("#ai-advisor-messages").scrollTop=0');await b.screenshot(fileURLToPath(new URL('../../tmp/advisor-completion-390.png',import.meta.url)));
 assert.equal(await b.run('document.documentElement.scrollWidth<=innerWidth'),true);assert.deepEqual(b.exceptions,[]);
 }finally{await b?.run('service.dispose();ui.dispose()').catch(()=>{});await b?.close();await new Promise(r=>server.close(r));}
});
