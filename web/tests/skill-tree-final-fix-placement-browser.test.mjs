import test from 'node:test';
import assert from 'node:assert/strict';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';

test('web partial placement preserves selected document across reload',{timeout:60000},async t=>{
 const server=await startWebServer({knowledgeFilesystem:false,port:0,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},provider:{},vault:{load:async()=>null,save:async()=>{},clear:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.skillTree');
 await b.run(`(async()=>{window.host=__mindstellarExperienceApi;await MindStellarExperience.skillTree.ready;await host.commit(d=>d.settings.plugins['knowledge-base']={status:'installed',enabled:true});const m=await import('./modules/skill-tree-knowledge.mjs');window.ws=await m.getSkillKnowledgeWorkspace();ws.fileTree.placeFile=()=>{throw Error('placement failed')};window.result=ws.createSkillDocument().catch(e=>{window.partialId=e.documentId;return e.message;});})()`);
 await b.waitFor('!!document.querySelector(".skill-knowledge-dialog")');await b.fill('.skill-knowledge-dialog [aria-label=文件名]','partial.md');await b.click('.skill-knowledge-dialog [aria-label=新建]');assert.match(await b.run('result'),/placement/);const id=await b.run('partialId');
 const reload=b.call('Page.reload');await new Promise(r=>setTimeout(r,300));await b.call('Page.handleJavaScriptDialog',{accept:true}).catch(()=>{});await reload;
 await b.waitFor('!!window.MindStellarExperience?.skillTree');await b.run(`(async()=>{await MindStellarExperience.skillTree.ready;const m=await import('./modules/skill-tree-knowledge.mjs');window.ws=await m.getSkillKnowledgeWorkspace();window.pick=ws.chooseSkillDocument();})()`);
 await b.waitFor('!!document.querySelector(".skill-knowledge-dialog")');
 const rows=await b.run('Array.from(document.querySelector(".skill-knowledge-dialog [aria-label=资料]").options).map(x=>({id:x.value,name:x.textContent}))');
 assert.equal(rows.filter(x=>x.name==='partial.md').length,1);assert.equal(rows.find(x=>x.name==='partial.md').id,id);
 await b.run(`document.querySelector('.skill-knowledge-dialog [aria-label=资料]').value=${JSON.stringify(id)};document.querySelector('.skill-knowledge-dialog [aria-label=关联]').click()`);assert.equal(await b.run('pick'),id);await b.run(`ws.ensureSkillDocument(${JSON.stringify(id)})`);
});
test('web storage failure reports current-page recovery and retries same retained document',{timeout:60000},async t=>{
 const server=await startWebServer({knowledgeFilesystem:false,port:0,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},provider:{},vault:{load:async()=>null,save:async()=>{},clear:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.skillTree');
 await b.run(`(async()=>{window.host=__mindstellarExperienceApi;window.st=MindStellarExperience.skillTree;await st.ready;await host.commit(d=>{for(const id of ['skill-tree','knowledge-base'])d.settings.plugins[id]={status:'installed',enabled:true};});await st.service.dispatch({type:'node.create',data:{id:'storage-fail'}});const m=await import('./modules/skill-tree-knowledge.mjs');window.ws=await m.getSkillKnowledgeWorkspace();window.k=m.createSkillTreeKnowledgeAdapter({source:host,skillTree:st});window.kbWindow=document.getElementById('knowledge-workspace-frame').contentWindow;window.originalCreate=ws.createSkillDocument;window.createCount=0;ws.createSkillDocument=(...args)=>{createCount++;return originalCreate(...args)};window.originalPut=kbWindow.IDBObjectStore.prototype.put;kbWindow.IDBObjectStore.prototype.put=function(...args){if(this.name==='documents')throw Error('controlled quota');return originalPut.apply(this,args)};window.failure=k.createAndLink({nodeId:'storage-fail'}).catch(e=>{window.failedId=e.documentId;return e.message});})()`);
 await b.waitFor('!!document.querySelector(".skill-knowledge-dialog")');await b.fill('.skill-knowledge-dialog [aria-label=文件名]','storage-retry.md');await b.click('.skill-knowledge-dialog [aria-label=新建]');assert.match(await b.run('failure'),/保持此页面打开/);
 const id=await b.run('failedId');assert.ok(id);
 for(let attempt=0;attempt<2;attempt++){
  const message=await b.run(`k.createAndLink({nodeId:'storage-fail'}).then(()=>'',error=>error.message)`);
  assert.match(message,/保持此页面打开/);assert.doesNotMatch(message,/资料已保留|选择已有资料/);
 }
 assert.equal(await b.run('createCount'),1);
 await b.run(`kbWindow.IDBObjectStore.prototype.put=originalPut;window.originalAtomic=st.service.atomicCommand;st.service.atomicCommand=async()=>{throw Error('controlled link failure')};`);
 const retained=await b.run(`k.createAndLink({nodeId:'storage-fail'}).then(()=>'',error=>error.message)`);
 assert.match(retained,/选择已有资料/);assert.doesNotMatch(retained,/保持此页面打开/);
 assert.equal(await b.run(`(async()=>!!await ws.library.get(failedId))()`),true);
 await b.run('st.service.atomicCommand=originalAtomic');
 await b.run(`(async()=>{kbWindow.IDBObjectStore.prototype.put=originalPut;await k.createAndLink({nodeId:'storage-fail'});})()`);
 assert.equal(await b.run('host.getState().skillTree.nodes.find(n=>n.id==="storage-fail").references[0].documentId'),id);assert.equal(await b.run('ws.docs.filter(d=>d.name==="storage-retry.md").length'),1);assert.equal(await b.run('createCount'),1);
});
