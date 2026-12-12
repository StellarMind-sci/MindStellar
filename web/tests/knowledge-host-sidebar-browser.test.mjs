import test from 'node:test';
import assert from 'node:assert/strict';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';

test('正文1 / 注释1: live knowledge sidebar replaces shell navigation, returns, saves and supports srcdoc and narrow focus',{timeout:120000},async t=>{
 const server=await startWebServer({port:0,knowledgeFilesystem:false,vault:{load:async()=>null,save:async()=>{}},auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});
 await b.call('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
 await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.navigation');
 // Use the built host for packaged integration; source fallback supports pre-build checks.
 await b.run(`(async()=>{window.packaged=!!MindStellarExperience.plugins;if(packaged){await MindStellarExperience.ready;await MindStellarExperience.plugins.install('knowledge-base');}else{const {initializeWorkspaceNavigation}=await import('/modules/workspace-navigation.mjs');MindStellarExperience.navigation.dispose();MindStellarExperience.navigation=initializeWorkspaceNavigation(__mindstellarExperienceApi);await MindStellarExperience.advisor.setPluginStatus('knowledge-base','installed');}})()`);
 await b.click('[data-nav-page=report]');await b.click('[data-nav-page=knowledge-base]');
 try{await b.waitFor('!!document.querySelector("#knowledge-workspace-frame").contentWindow.knowledgeWorkspace?.fileTree');}catch(error){throw new Error(error.message+' '+JSON.stringify({exceptions:b.exceptions,frame:await b.run(`(()=>{const f=document.querySelector('#knowledge-workspace-frame');return {src:f.src,srcdocLength:f.srcdoc.length,body:f.contentDocument.body?.innerText.slice(0,500),active:document.querySelector('.page.active')?.id}})()`)}));}
 assert.equal(await b.run('document.querySelectorAll("#workspace-sidebar").length'),1);
 const bind=()=>b.run(`window.frame=document.querySelector('#knowledge-workspace-frame');window.f=frame.contentWindow;window.d=f.document;window.w=f.knowledgeWorkspace;`);await bind();
 if(await b.run('packaged')){assert.ok(await b.run('frame.srcdoc.length>1000'));assert.equal(await b.run('d.querySelectorAll("script[src]").length'),0);}
 const click=s=>b.run(`d.querySelector(${JSON.stringify(s)}).click()`);
 const enter=s=>b.run(`(()=>{const input=d.querySelector('.kft-inline-input');input.value=${JSON.stringify(s)};input.dispatchEvent(new f.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()`);
 assert.deepEqual(await b.run(`(()=>{const r=frame.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()`),[0,0,1280,900]);
 assert.equal(await b.run('document.querySelector("#workspace-sidebar").getClientRects().length'),0);
 assert.equal(await b.run('document.querySelector(".workspace-mobile-bar").getClientRects().length'),0);
 assert.equal(await b.run('d.querySelector("#sidebar").getBoundingClientRect().x'),0);
 assert.ok(await b.run('d.querySelector(".main").getBoundingClientRect().x>=228'));
 await click('[data-action=new]');await enter('侧栏验收');await b.waitFor('w.fileTree.getMetadata().folders.some(x=>x.name==="侧栏验收")');
 await b.run(`window.folderId=w.fileTree.getMetadata().folders.find(x=>x.name==='侧栏验收').id;d.querySelector('[data-node-id="'+folderId+'"] [aria-label="在此新建文件"]').click()`);
 await enter('侧栏文档.md');await b.waitFor('w.docs.some(x=>x.name==="侧栏文档.md")&&w.state.edit');
 await b.run(String.raw`window.docId=w.state.current;d.querySelector('#editor').value='# 侧栏文档\n\n## 第一节\n保存证据\n\n## 第二节\n目录跳转证据';d.querySelector('#editor').dispatchEvent(new f.Event('input',{bubbles:true}));`);
 await click('[data-action=save]');await b.waitFor('!w.docs.find(x=>x.id===docId).dirty');
 assert.match(await b.run('w.library.read(docId).then(x=>x.text)'),/保存证据/);
 await click('[data-action=outline]');await click('[data-page="2"]');await b.waitFor('w.state.page===2&&!w.state.edit');
 assert.match(await b.run('d.querySelector("#page").textContent'),/目录跳转证据/);
 await click('[data-action=files]');await b.run(`d.querySelector('[data-node-id="'+docId+'"]').dispatchEvent(new f.KeyboardEvent('keydown',{key:'F2',bubbles:true}))`);await enter('侧栏已保存.md');await b.waitFor('w.docs.find(x=>x.id===docId).name==="侧栏已保存.md"');
 await b.screenshot(new URL('../../tmp/knowledge-host-sidebar-desktop.png',import.meta.url));
 // Return restores the preceding main page and entering again keeps the same editor instance/draft.
 await click('[data-action=edit]');await b.run(String.raw`d.querySelector('#editor').value+='\n返回保留草稿';d.querySelector('#editor').dispatchEvent(new f.Event('input',{bubbles:true}));window.originalWorkspace=w;`);
 if(await b.run('packaged')){
  await b.run(`(async()=>{window.draft=w.docs.find(x=>x.id===docId);draft.formatting={fontSize:22,fontFamily:'serif'};draft.paragraphFormats=[{quote:'草稿',bold:true}];draft.annotations=[{id:'draft-note',text:'未保存批注'}];window.richDraft=JSON.stringify({text:draft.text,formatting:draft.formatting,paragraphFormats:draft.paragraphFormats,annotations:draft.annotations});window.storedRevision=(await w.library.read(docId)).revision;})()`);
  // The UI guards before commit; restored/imported settings still reach lifecycle protection.
  await b.run('toggleKnowledgeBaseEnabled(false)');assert.equal(await b.run('__mindstellarExperienceApi.getState().settings.plugins["knowledge-base"].enabled'),true);
  for(const status of ['installed','not-installed']){
   await b.run(`(async()=>{await __mindstellarExperienceApi.commit(state=>{state.settings.plugins['knowledge-base'].status=${JSON.stringify(status)};state.settings.plugins['knowledge-base'].enabled=false;});await MindStellarExperience.plugins.start();})()`);
   await b.waitFor('__mindstellarExperienceApi.getState().settings.plugins["knowledge-base"].enabled===true');
   assert.equal(await b.run('__mindstellarExperienceApi.getState().settings.plugins["knowledge-base"].status'),'installed');
   assert.equal(await b.run('frame.contentWindow.knowledgeWorkspace===originalWorkspace'),true);
   assert.equal(await b.run('w.docs.find(x=>x.id===docId)===draft'),true);
   assert.equal(await b.run('JSON.stringify({text:draft.text,formatting:draft.formatting,paragraphFormats:draft.paragraphFormats,annotations:draft.annotations})===richDraft'),true);
   assert.equal(await b.run('(async()=>(await w.library.read(docId)).revision===storedRevision)()'),true);
   assert.equal(await b.run('MindStellarExperience.plugins.hasRuntime("knowledge-base")'),true);
  }
 }
 await click('[data-action=home]');await b.waitFor('document.querySelector("#page-report").classList.contains("active")');
 await b.click('[data-nav-page=knowledge-base]');assert.equal(await b.run('frame.contentWindow.knowledgeWorkspace===originalWorkspace'),true);assert.match(await b.run('d.querySelector("#editor").value'),/返回保留草稿/);
 await click('[data-action=save]');await b.waitFor('!w.docs.find(x=>x.id===docId).dirty');
 await click('[data-action=knowledge-settings]');await b.waitFor('document.querySelector("#workspace-sidebar").classList.contains("is-settings")');
 assert.equal(await b.run('document.querySelector("[data-settings-section=knowledge]").classList.contains("active")'),true);
 await b.click('.settings-back-button');await b.waitFor('document.body.classList.contains("workspace-knowledge-open")');
 // Same-origin installed packages use srcdoc. The frame element bridge remains valid.
 await b.run(`(async()=>{if(packaged){frame.srcdoc=frame.srcdoc;}else{const html=await (await fetch('/knowledge-base.html')).text();frame.srcdoc=html.replace('<head>','<head><base href="'+location.origin+'/">');}})()`);
 await b.waitFor('frame.contentWindow.knowledgeWorkspace&&frame.contentWindow.knowledgeWorkspace!==originalWorkspace');await bind();
 await b.waitFor('!!w.fileTree');await b.run('w.select(docId)');await b.waitFor('w.state.current===docId');assert.match(await b.run('w.docs.find(x=>x.id===docId).text'),/返回保留草稿/);
 await b.run(`localStorage.setItem('mindstellar.appearance.v1',JSON.stringify({mode:'dark',fontSize:20}));f.dispatchEvent(new f.StorageEvent('storage',{key:'mindstellar.appearance.v1'}));`);
 await b.screenshot(new URL('../../tmp/knowledge-host-sidebar-dark-large.png',import.meta.url));
 assert.equal(await b.run('d.body.classList.contains("dark")'),true);assert.equal(await b.run('getComputedStyle(d.body).fontSize'),'20px');
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await b.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await click('.document-bar [data-action=sidebar]');assert.equal(await b.run('d.querySelector("#sidebar").getAttribute("aria-modal")'),'true');assert.equal(await b.run('d.querySelector(".main").inert'),true);
 await b.run(`d.querySelector('#sidebar [data-action=home]').focus()`);await b.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',modifiers:8});await b.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab'});
 assert.equal(await b.run('d.activeElement.dataset.action'),'backup',await b.run('JSON.stringify({focus:d.activeElement.outerHTML.slice(0,400),parent:document.activeElement.outerHTML.slice(0,100),width:f.innerWidth})'));
 await b.screenshot(new URL('../../tmp/knowledge-host-sidebar-narrow.png',import.meta.url));
 assert.ok(await b.run('d.documentElement.scrollWidth<=f.innerWidth'));
 assert.ok(await b.run('d.querySelector("#sidebar").getBoundingClientRect().right<=f.innerWidth'));
 await b.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await b.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
 assert.equal(await b.run('d.querySelector(".main").inert'),false);assert.equal(await b.run('d.activeElement===d.querySelector(".document-bar [data-action=sidebar]")'),true);
 await click('.document-bar [data-action=sidebar]');await click('#files-tab');await b.run(`d.querySelector('[data-node-id="'+docId+'"]').click()`);await b.waitFor('!d.querySelector("#app").classList.contains("mobile-side")');
 await click('.document-bar [data-action=sidebar]');await click('[data-action=home]');await b.waitFor('document.querySelector("#page-report").classList.contains("active")');
 assert.equal(await b.run('document.body.classList.contains("workspace-knowledge-open")'),false);
 if(await b.run('packaged')){
  await b.run(`(async()=>{await __mindstellarExperienceApi.commit(state=>state.settings.plugins['knowledge-base'].enabled=false);await MindStellarExperience.plugins.start();})()`);
  assert.equal(await b.run('MindStellarExperience.plugins.hasRuntime("knowledge-base")'),false);assert.equal(await b.run('frame.srcdoc'),'');
  await b.run(`(async()=>{await __mindstellarExperienceApi.commit(state=>state.settings.plugins['knowledge-base'].enabled=true);await MindStellarExperience.plugins.open('knowledge-base');})()`);
  await b.waitFor('!!frame.contentWindow.knowledgeWorkspace?.fileTree');await bind();await b.run('w.select(docId)');await b.waitFor('w.state.current===docId');
  assert.match(await b.run('w.docs.find(x=>x.id===docId).text'),/返回保留草稿/);
  assert.equal(await b.run('w.docs.find(x=>x.id===docId).formatting.fontSize'),22);
 }
 assert.deepEqual(b.exceptions,[]);
});
