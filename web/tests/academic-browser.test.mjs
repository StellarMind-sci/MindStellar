import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {startChrome} from './helpers/chrome-browser.mjs';
const fixture=new URL(process.env.AHNU_LIVE?'../../.superpowers/academic-ahnu/live-capture.json':'./fixtures/academic-ahnu-sanitized.json',import.meta.url);
const capture=JSON.parse(await readFile(fixture));
const pageUrl=new URL('../知星MindStellar-v1.0.html',import.meta.url).href;
const seed={version:1,events:[{id:'keep',title:'保留',date:'2026-11-02'}],timetable:{selectedPlanId:'p',plans:[{id:'p',name:'测试计划',startDate:'',cards:[]}]}};
async function upload(b,path){await b.run('openTimetableImportModal();selectTimetableImportSource("academic")');const doc=await b.call('DOM.getDocument');const {nodeId}=await b.call('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#academic-file'});await b.call('DOM.setFileInputFiles',{nodeId,files:[fileURLToPath(path)]});await b.waitFor('document.querySelector("#timetable-import-preview").textContent.includes("预览 ·")');}
test('academic file path: correct, preview, save/reopen, repeat, update, protect, cancel and recover',{timeout:120000},async()=>{
 const b=await startChrome();
 try{
 await b.call('Page.addScriptToEvaluateOnNewDocument',{source:'if(!sessionStorage.getItem("seeded")){localStorage.setItem("studyCockpitData_v2",'+JSON.stringify(JSON.stringify(seed))+');sessionStorage.setItem("seeded","1");}'});
 await b.call('Page.navigate',{url:pageUrl});await b.waitFor('document.readyState==="complete" && !!window.openTimetableImportModal');await b.run('openTimetableImportModal()');await b.waitFor('!!window.pdfjsLib');
 await upload(b,fixture);
 assert.equal(await b.run('document.querySelector("#import-date").value'),'2026-08-31');
 assert.ok(await b.run('document.querySelector("#academic-diff").textContent.includes("新增")'));
 await b.fill('#import-date','2026-09-07');await b.fill('#import-name','已纠正学期');await b.fill('[data-period-start="0"]','07:50');await b.fill('[data-period-end="0"]','08:35');
 await b.click('[data-import-action="edit-0"]');
 await b.fill('[data-course-field="note"]','预览纠正记录');await b.click('[data-import-action="edit-save"]');
 assert.equal(await b.run('document.querySelector("#import-date").value'),'2026-09-07');assert.equal(await b.run('document.querySelector("#import-name").value'),'已纠正学期');assert.equal(await b.run('document.querySelector("[data-period-start]").value'),'07:50');
 await b.call('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
 await b.screenshot(new URL('../../tmp/academic-preview-desktop.png',import.meta.url));
 await b.run('if(document.querySelector("#import-ack"))document.querySelector("#import-ack").checked=true;confirmTimetableImport("append")');
 assert.equal(await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards.length'),29);
 await b.run('window.qaBeforeReload=true');await b.call('Page.reload');await b.waitFor('!window.qaBeforeReload && document.readyState==="complete" && !!window.openTimetableImportModal');await b.run('openTimetableImportModal()');await b.waitFor('!!window.pdfjsLib');
 assert.equal(await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards.length'),29);
 await upload(b,fixture);await b.run('if(document.querySelector("#import-ack"))document.querySelector("#import-ack").checked=true;confirmTimetableImport("append")');
 assert.equal(await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards.length'),29);
 // Persist a local edit before a source changes its location.
 await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards.find(c=>c.title==='+JSON.stringify(capture.activities[0].courseName)+').note="手动笔记";window.__mindstellarPageBridge.save()');
 const changed=structuredClone(capture);changed.activities[0].room='测试调课教室';changed.activities[1].room='另一个测试调课教室';
 const changedPath=new URL('../../tmp/academic-changed.json',import.meta.url);await mkdir(new URL('../../tmp/',import.meta.url),{recursive:true});await writeFile(changedPath,JSON.stringify(changed));
 await upload(b,changedPath);await b.run('document.querySelector("#import-ack").checked=true');
 assert.ok(await b.run('document.querySelector("#academic-diff").textContent.includes("保护")'));
 await b.run('window.qaOriginalSave=window.__mindstellarPageBridge.save;window.__mindstellarPageBridge.save=()=>{throw new Error("quota")};confirmTimetableImport("append")');
 assert.ok(await b.run('document.querySelector("#timetable-import-status").textContent.includes("原数据已保留")'));
 assert.ok(!await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards.some(c=>c.location==="另一个测试调课教室")'));
 await b.run('window.__mindstellarPageBridge.save=window.qaOriginalSave;confirmTimetableImport("append")');
 assert.ok(await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards.some(c=>c.note==="手动笔记")'));
 assert.ok(await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards.some(c=>c.location==="另一个测试调课教室")'));
 await upload(b,fixture);
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});
 await b.run('document.documentElement.setAttribute("data-theme","dark")');
 await b.run('document.querySelector("#timetable-import-preview").scrollIntoView({block:"start"})');
 await b.screenshot(new URL('../../tmp/academic-preview-narrow-dark.png',import.meta.url));
 await b.run('document.querySelector(".import-preview-actions").scrollIntoView({block:"end"})');
 await b.screenshot(new URL('../../tmp/academic-actions-narrow-dark.png',import.meta.url));
 assert.ok(await b.run('document.documentElement.scrollWidth<=innerWidth'));
 const before=await b.run('JSON.stringify(window.__mindstellarPageBridge.getState())');
 await b.click('[data-import-action=close]');
 assert.equal(await b.run('JSON.stringify(window.__mindstellarPageBridge.getState())'),before);
 assert.equal(await b.run('window.__mindstellarPageBridge.getState().events[0].id'),'keep');
 assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});
