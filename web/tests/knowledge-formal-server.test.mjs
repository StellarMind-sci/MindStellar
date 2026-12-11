import test from 'node:test';
import {PDFDocument} from 'pdf-lib';
import assert from 'node:assert/strict';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';

test('official local server serves workspace styles, legacy route and sends using the shared configured provider',{timeout:90000},async t=>{
 let saved=null;const calls=[];
 const provider={chat:async(config,credential,input)=>{calls.push({config,credential,input});return {text:'正式服务已收到当前引用',toolCalls:[],usage:{totalTokens:3}};},listModels:async()=>({models:[]}),testConnection:async()=>({ok:true}),usage:async()=>({status:'unsupported'})};
 const auth={status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}};
 const server=await startWebServer({knowledgeFilesystem:false,port:0,provider,auth,vault:{load:async()=>structuredClone(saved),save:async x=>saved=structuredClone(x),clear:async()=>saved=null}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.advisor');
 await b.run(`(async()=>{const ai=MindStellarExperience.advisor;await ai.setPluginStatus('ai-advisor','installed');await ai.setPluginStatus('knowledge-base','installed');await ai.configure({providerId:'openai',model:'fixture-model'},'fixture-key')})()`);
 await b.call('Page.navigate',{url:server.entryUrl+'knowledge-base.html'});await b.waitFor('!!window.knowledgeWorkspace');
 assert.equal(await b.run('getComputedStyle(document.querySelector(".app")).display'),'grid','approved layout is styled through the real server allowlist');
 assert.equal(await b.run('fetch("knowledge-base-legacy.html").then(r=>r.status)'),200,'legacy route remains reachable through the real server');
 await b.run('knowledgeWorkspace.createNote()');await b.fill('#editor','# 文档\n\n## 当前节\nOFFICIAL_SOURCE');await b.click('#ai-toggle');await b.fill('#ai-advisor-input','解释当前节');await b.click('#ai-advisor-send');await b.waitFor('document.querySelector("[data-message-role=assistant]")?.textContent.includes("正式服务")');
 assert.equal(calls.length,1);assert.ok(!await b.run('JSON.stringify(localStorage).includes("fixture-key")'));
 await b.screenshot(new URL('../test-results/task-6-2026-10-17-knowledge-ai-desktop.png',import.meta.url));
 const pdf=await PDFDocument.create();pdf.addPage().drawText('PDF through official CSP');const encoded=Buffer.from(await pdf.save()).toString('base64');await b.run(`knowledgeWorkspace.addFiles([{file:new File([Uint8Array.from(atob('${encoded}'),x=>x.charCodeAt(0))],'official.pdf',{type:'application/pdf'})}])`);await b.waitFor('!!document.querySelector(".pdf-canvas")');
 assert.deepEqual(b.exceptions,[]);
});
