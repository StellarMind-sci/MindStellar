import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {startChrome} from '../../web/tests/helpers/chrome-browser.mjs';

test('built Android UI has phone navigation, persistent editing, plugins, themes and touch layout',{timeout:180000},async t=>{
 const root=fileURLToPath(new URL('../www/',import.meta.url));
 const server=createServer(async(req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(path.resolve(root)+path.sep))throw Error();res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.mindplugin':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const b=await startChrome();t.after(()=>b.close());
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.call('Network.setBlockedURLs',{urls:['https://*']});
 await b.call('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/`});
 await b.waitFor('!!window.MindStellarExperience?.navigation');
 const tap=async selector=>{const p=await b.run(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);await b.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await b.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});};
 const shot=async name=>b.screenshot(fileURLToPath(new URL('../../tmp/android-'+name+'.png',import.meta.url)));
 assert.equal(await b.run('document.querySelectorAll(".mobile-bottom-nav button").length'),4);
 await tap('[data-mobile-tab="learning-clock"]');
 await b.waitFor('document.querySelector(".page.active").id==="page-learning-clock"');
 assert.equal(await b.run('document.querySelector(".page.active").id'),'page-learning-clock');
 await b.click('[data-mobile-tab="mobile-functions"]');
 assert.ok(await b.run('!!document.querySelector("#page-mobile-functions [data-mobile-page=report]")'));
 await b.click('[data-mobile-page="report"]');
 assert.equal(await b.run('document.querySelector(".page.active").id'),'page-report');
 await b.run('MindStellarExperience.navigation.handleBack()');
 assert.equal(await b.run('document.querySelector(".page.active").id'),'page-mobile-functions');
 await b.click('[data-mobile-tab="mobile-settings"]');
 await b.click('[data-mobile-setting="data"]');
 assert.equal(await b.run('document.querySelector(".page.active").id'),'page-settings');
 await b.run('MindStellarExperience.navigation.handleBack()');
 assert.equal(await b.run('document.querySelector(".page.active").id'),'page-mobile-settings');
 await shot('settings-390');
 await tap('[data-mobile-tab="timetable"]');
 await b.waitFor('document.querySelector(".page.active").id==="page-timetable"');
 await b.click('[data-v2-action="open-create-menu"]');await b.click('[data-v2-action="new-plan"]');
 await b.fill('[name="plan-name"]','手机适配验收');await b.fill('[name="plan-startDate"]','2026-11-09');await b.click('[data-v2-action="save-plan"]');
 await b.click('[data-v2-action="close-control-surface"]');
 await b.click('[data-v2-action="open-create-menu"]');await b.click('[data-v2-action="new-course-card"]');
 await b.fill('[name="title"]','手机端课程');await b.fill('[name="location"]','教学楼 101');
 await b.fill('[name="startTime"]','11:00');await b.fill('[name="endTime"]','10:45');await b.click('[data-v2-action="save-card"]');
 assert.ok((await b.run('document.querySelector("[data-v2-error]").textContent')).length>0,'invalid time remains editable');
 await b.fill('[name="startTime"]','10:00');await b.fill('[name="endTime"]','10:45');
 await b.click('[data-v2-action="save-card"]');await b.click('[data-v2-action="close-control-surface"]');
 await b.click('[data-v2-action="mobile-day"][data-day="1"]');
 assert.ok((await b.run('document.querySelector(".mobile-agenda-list").textContent')).includes('手机端课程'));
 await tap('.mobile-agenda-card');await b.waitFor('!!document.querySelector("dialog[open]")');
 await b.click('[data-v2-action="edit-card"]');await b.fill('[name="title"]','手机端课程 · 已修改');
 await shot('editor-390');await b.click('[data-v2-action="save-card"]');await b.click('[data-v2-action="close-control-surface"]');
 await shot('timetable-390');
 await b.click('[data-v2-action="mobile-view"][data-view="week"]');assert.ok(await b.run('!!document.querySelector(".timetable-v2-grid")'));
 await b.click('[data-v2-action="mobile-view"][data-view="agenda"]');
 await b.call('Page.reload');await b.waitFor('!!window.MindStellarExperience?.navigation');
 await b.click('[data-mobile-tab="timetable"]');await b.click('[data-v2-action="mobile-day"][data-day="1"]');
 assert.ok((await b.run('document.querySelector(".mobile-agenda-list").textContent')).includes('手机端课程 · 已修改'));
 await b.run('window.previewStorage=window.__mindstellarNativeStorage;window.__mindstellarNativeStorage={mode:"sqlite",shareTimetableFile:async payload=>{window.nativeExport=payload;}}');
 await b.click('[data-v2-action="open-timetable-settings"]');await b.click('[data-timetable-settings-section="share"]');await b.click('[data-share-format="json"]');
 await b.waitFor('document.querySelector("[data-v2-action=share-system]")?.disabled===false');await b.click('[data-v2-action="share-system"]');await b.waitFor('!!window.nativeExport');
 assert.equal(await b.run('nativeExport.type'),'application/json');assert.ok((await b.run('new TextDecoder().decode(Uint8Array.from(atob(nativeExport.data),c=>c.charCodeAt(0)))')).includes('手机端课程 · 已修改'));
 await b.run('window.__mindstellarNativeStorage.shareTimetableFile=async()=>{throw Error("cache full")}');await b.click('[data-v2-action="share-system"]');
 await b.waitFor('document.querySelector("[data-share-status]").textContent.includes("重试")');
 await b.click('[data-v2-action="close-control-surface"]');await b.run('window.__mindstellarNativeStorage=window.previewStorage');
 await b.run('MindStellarExperience.ready');
 await b.run('MindStellarExperience.plugins.install("knowledge-base")');
 await b.run('MindStellarExperience.plugins.install("ai-advisor")');
 await b.click('[data-mobile-tab="mobile-functions"]');await shot('functions-390');
 await b.click('[data-mobile-page="knowledge-base"]');
 await b.waitFor('!!document.querySelector("#knowledge-workspace-frame").contentWindow?.knowledgeWorkspace');
 await shot('knowledge-390');
 await b.run('window.previewStorage=window.__mindstellarNativeStorage;window.nativeExport=null;window.__mindstellarNativeStorage={mode:"sqlite",shareTimetableFile:async payload=>{window.nativeExport=payload;}}');
 await b.run('document.querySelector("#knowledge-workspace-frame").contentDocument.querySelector("[data-action=export]").click()');await b.waitFor('!!window.nativeExport');
 assert.equal(await b.run('nativeExport.type'),'text/markdown');
 await b.run('window.__mindstellarNativeStorage=window.previewStorage');
 await b.run('document.querySelector("#knowledge-workspace-frame").contentWindow.knowledgeWorkspace.hostSidebar.open()');
 assert.equal(await b.run('MindStellarExperience.navigation.dismissTransient()'),true);
 assert.equal(await b.run('document.querySelector(".page.active").id'),'page-knowledge-base');
 await b.run('MindStellarExperience.navigation.handleBack()');
 await b.click('[data-mobile-page="ai-advisor"]');
 await b.waitFor('!!document.querySelector("#ai-advisor-window[data-advisor-page]")');
 await shot('advisor-390');
 assert.equal(await b.run('document.querySelector("#ai-advisor-launcher").checkVisibility()'),false);
 await b.run('document.querySelector("#ai-advisor-window textarea").focus()');
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:520,deviceScaleFactor:1,mobile:true});
 await b.waitFor('document.body.classList.contains("mobile-keyboard-open")');
 assert.equal(await b.run('document.querySelector(".mobile-bottom-nav").checkVisibility()'),false);
 await shot('advisor-keyboard');
 await b.run('MindStellarExperience.navigation.dismissTransient()');
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.run('MindStellarExperience.navigation.handleBack()');
 for(const page of ['report','health','events','reminders']){
  await b.click('[data-mobile-tab="mobile-functions"]');await b.click(`[data-mobile-page="${page}"]`);
  assert.equal(await b.run('document.documentElement.scrollWidth>innerWidth'),false,page+' overflow');await shot(page+'-390');
 }
 for(const setting of ['pages','data','plugins','appearance','other','advisor','knowledge']){
  await b.click('[data-mobile-tab="mobile-settings"]');await b.click(`[data-mobile-setting="${setting}"]`);
  assert.equal(await b.run('document.documentElement.scrollWidth>innerWidth'),false,setting+' setting overflow');
 }
 for(const width of [360,390,600,840]){
  await b.call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});
  for(const tab of ['learning-clock','timetable','mobile-functions','mobile-settings']){
   await b.click(`[data-mobile-tab="${tab}"]`);
   assert.equal(await b.run('document.documentElement.scrollWidth>innerWidth'),false,`${tab} overflow at ${width}`);
  }
  assert.ok(await b.run('[...document.querySelectorAll(".mobile-bottom-nav button")].every(b=>b.getBoundingClientRect().height>=48)'));
 }
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.click('[data-mobile-tab="learning-clock"]');
 await mkdir(fileURLToPath(new URL('../../tmp',import.meta.url)),{recursive:true});
 await b.screenshot(fileURLToPath(new URL('../../tmp/android-learning-390.png',import.meta.url)));
 await b.run('localStorage.setItem("mindstellar.appearance.v1",JSON.stringify({mode:"dark",fontSize:20}));');
 await b.call('Page.reload');await b.waitFor('!!window.MindStellarExperience?.navigation');
 for(const tab of ['learning-clock','timetable','mobile-functions','mobile-settings']){
  await b.click(`[data-mobile-tab="${tab}"]`);assert.equal(await b.run('document.documentElement.scrollWidth>innerWidth'),false,tab+' large dark overflow');await shot(tab+'-dark-20');
 }
 assert.deepEqual(b.exceptions,[]);
});
