import test from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
const url=new URL('../知星MindStellar-v1.0.html',import.meta.url).href;
const seed={version:1,events:[{id:'keep',title:'保留',date:'2026-10-06'}],timetable:{selectedPlanId:'a',plans:[{id:'a',name:'测试计划',startDate:'2026-09-07',weekCount:20,timeline:[{id:'1',startTime:'08:00',endTime:'08:45'},{id:'2',startTime:'09:00',endTime:'09:45'}],cards:[]}]}};
export const html='<table><tr><th>课程名称</th><th>星期</th><th>节次</th><th>周次</th></tr><tr><td>导入数学</td><td>周二</td><td>1-2</td><td>1-8</td></tr></table>';
test('six import sources fill visible plan, reject stale previews and persist on file URL',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.addScriptToEvaluateOnNewDocument',{source:'if(!sessionStorage.getItem("seeded")){localStorage.setItem("studyCockpitData_v2",'+JSON.stringify(JSON.stringify(seed))+');sessionStorage.setItem("seeded","1");}'});
 await b.call('Page.navigate',{url});await b.waitFor('!!document.querySelector("[data-v2-action=open-import-menu]")');await b.click('[data-v2-action=open-import-menu]');
 assert.equal(await b.run('document.querySelectorAll("[data-import-source]").length'),6);
 await b.click('[data-import-source=html]');await b.waitFor('!!document.querySelector("#timetable-html-input")');await b.fill('#timetable-html-input',html);await b.run('parseTimetableHtmlInput()');
 assert.ok(await b.run('document.querySelector("#timetable-import-preview").textContent.includes("导入数学")'));
 await b.screenshot(new URL('../../tmp/import-preview-desktop.png',import.meta.url));
 await b.run('confirmTimetableImport("append")');
 assert.equal(await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards[0].title'),'导入数学');
 await b.call('Page.reload');await b.waitFor('!!window.__mindstellarPageBridge && document.readyState==="complete"');
 assert.equal(await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards.length'),1);
 await b.run('openTimetableImportModal()');await b.fill('#timetable-html-input',html);await b.run('parseTimetableHtmlInput()');
 await b.fill('#timetable-html-input','bad');await b.run('parseTimetableHtmlInput()');await b.run('confirmTimetableImport("append")');
 assert.equal(await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards.length'),1);
 assert.equal(await b.run('window.__mindstellarPageBridge.getState().events[0].id'),'keep');
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 assert.equal(await b.run('document.documentElement.scrollWidth<=innerWidth'),true);
 await b.fill('#timetable-html-input',html);await b.run('parseTimetableHtmlInput()');await b.screenshot(new URL('../../tmp/import-preview-mobile.png',import.meta.url));
 assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});

import ExcelJS from 'exceljs';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, sep} from 'node:path';
import {pathToFileURL} from 'node:url';

async function temporaryFiles(t) {
 const directory = await mkdtemp(join(tmpdir(), 'mindstellar-import-'));
 t.after(() => rm(directory, {recursive:true, force:true}));
 return pathToFileURL(directory + sep);
}

async function createCoursePdf(browser, directory, table, title) {
 const markup = table
  ? '<table cellspacing="20" style="text-align:left"><colgroup><col style="width:150px"><col span="3" style="width:75px"></colgroup><tr><th>课程名称</th><th>星期</th><th>节次</th><th>周次</th></tr>' +
    '<tr><td>' + title + '</td><td>周三</td><td>3-4</td><td>2-8</td></tr></table>'
  : '<p>周三 第7节 ' + title + ' | 示例教师 | 实验室 | 第2-8周</p>';
 await browser.call('Page.enable');
 const {frameTree} = await browser.call('Page.getFrameTree');
 await browser.call('Page.setDocumentContent', {frameId:frameTree.frame.id, html:'<!doctype html><meta charset="utf-8"><style>body,th,td{font:16px "Microsoft YaHei","Noto Sans CJK SC",sans-serif}</style>' + markup});
 await browser.run('document.fonts.ready.then(() => true)');
 const {data} = await browser.call('Page.printToPDF', {displayHeaderFooter:false});
 const path = new URL('course.pdf', directory);
 await writeFile(path, Buffer.from(data, 'base64'));
 return path;
}

import {fileURLToPath} from 'node:url';
import {captureTables} from '../academic-bridge/capture.mjs';
async function upload(b,selector,path){const doc=await b.call('DOM.getDocument');const {nodeId}=await b.call('DOM.querySelector',{nodeId:doc.root.nodeId,selector});await b.call('DOM.setFileInputFiles',{nodeId,files:[fileURLToPath(path)]});}
async function setup(b){await b.call('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.setItem("studyCockpitData_v2",'+JSON.stringify(JSON.stringify(seed))+');'});await b.call('Page.navigate',{url});await b.waitFor('!!window.pdfjsLib && !!document.querySelector("[data-v2-action=open-import-menu]")');await b.run('openTimetableImportModal()');}
test('real XLSX with formatted time cells, AI and backup import reach persisted plan',{timeout:60000},async(t)=>{
 const dir = await temporaryFiles(t);
 const excelTitle = '课程' + crypto.randomUUID().slice(0,8);
 const backupTitle = '课程' + crypto.randomUUID().slice(0,8);
 const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('课程');sheet.addRow(['课程名称','星期','节次','周次','开始时间','结束时间']);const row=sheet.addRow([excelTitle,'周一','1-2','1-8双周',10/24,11.75/24]);row.getCell(5).numFmt='hh:mm';row.getCell(6).numFmt='hh:mm';const path=new URL('import-course.xlsx',dir);await writeFile(path,Buffer.from(await book.xlsx.writeBuffer()));
 const b=await startChrome();try{await setup(b);await b.run('selectTimetableImportSource("excel")');await upload(b,'#timetable-excel-file',path);await b.waitFor('!!document.querySelector("[data-map]")');await b.click('[data-import-action=excel-parse]');await b.waitFor('document.querySelector("#timetable-import-preview").textContent.includes('+JSON.stringify(excelTitle)+')');await b.run('confirmTimetableImport("append")');
 assert.equal(await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards[0].endTime'),'11:45');assert.deepEqual(await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards[0].weekRule.weeks'),[2,4,6,8]);
 await b.run('openTimetableImportModal();selectTimetableImportSource("ai")');await b.fill('#timetable-ai-input',JSON.stringify({schema:'mindstellar.timetable.v1',semester:{name:'AI'},courses:[{courseName:'AI课程',weekday:2,startPeriod:1,endPeriod:2,weeks:[1,3]}]}));await b.run('parseTimetableAiInput()');await b.run('window.qaOriginalSave=window.__mindstellarPageBridge.save;window.__mindstellarPageBridge.save=()=>{throw new Error("quota")};confirmTimetableImport("append")');assert.equal(await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards.length'),1);assert.ok(await b.run('document.querySelector("#timetable-import-status").textContent.includes("原数据已保留")'));await b.run('window.__mindstellarPageBridge.save=window.qaOriginalSave;confirmTimetableImport("append")');assert.equal(await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards.length'),2);
 const backup=new URL('import-plan.json',dir);await writeFile(backup,JSON.stringify({name:'示例学期',cards:[{title:backupTitle,weekdays:[1],startTime:'10:00',endTime:'11:00',weekRule:{mode:'all'}}]}));await b.run('openTimetableImportModal();selectTimetableImportSource("backup")');await upload(b,'#timetable-backup-file',backup);await b.click('[data-import-action=backup-parse]');await b.waitFor('!!document.querySelector("[data-backup-plan]")');await b.click('[data-import-action=backup-plans]');assert.equal(await b.run('window.__mindstellarPageBridge.getState().timetable.plans.length'),2);assert.equal(await b.run('window.__mindstellarPageBridge.getState().timetable.plans[1].cards[0].title'),backupTitle);assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});
test('real local text PDF parses offline, including a single period',{timeout:60000},async(t)=>{
 const dir = await temporaryFiles(t);
 const title = 'Course' + crypto.randomUUID().slice(0,8);
 const b=await startChrome();try{
 const pdf = await createCoursePdf(b,dir,false,title);
 await setup(b);await b.run('selectTimetableImportSource("pdf")');await upload(b,'#timetable-pdf-input',pdf);await b.run('parseTimetablePdfInput()');assert.ok(await b.run('document.querySelector("#timetable-import-preview").textContent.includes('+JSON.stringify(title)+')'),await b.run('document.querySelector("#timetable-import-status").textContent'));assert.deepEqual(b.exceptions,[]);}finally{await b.close();}});
test('academic capture strips controls and sends real table into preview',{timeout:60000},async()=>{const b=await startChrome();try{await setup(b);await b.run('selectTimetableImportSource("academic")');await b.run('window.qaTable=document.createElement("div");qaTable.innerHTML='+JSON.stringify(html.replace('导入数学</td>','导入数学<input value="secret"><script>noop</script></td>'))+';document.body.append(qaTable)');const captured=await b.run('('+captureTables.toString()+')()');captured.tables=captured.tables.filter(t=>t.preview.includes('导入数学'));assert.equal(captured.tables.length,1);assert.ok(!captured.tables[0].html.includes('secret'));assert.ok(!captured.tables[0].html.includes('<script'));await b.run('qaTable.remove();document.dispatchEvent(new CustomEvent("mindstellar-academic-result",{detail:'+JSON.stringify({schema:captured.schema,tables:captured.tables.map(t=>t.html)})+'}))');await b.waitFor('document.querySelector("#timetable-import-preview").textContent.includes("导入数学")');await b.run('confirmTimetableImport("append")');assert.equal(await b.run('window.__mindstellarPageBridge.getState().timetable.plans[0].cards[0].title'),'导入数学');assert.deepEqual(b.exceptions,[]);}finally{await b.close();}});

test('text PDF column table imports course rows',{timeout:60000},async(t)=>{
 const dir = await temporaryFiles(t);
 const title = 'Course' + crypto.randomUUID().slice(0,8);
 const b=await startChrome();try{
 const pdf = await createCoursePdf(b,dir,true,title);
 await setup(b);await b.run('selectTimetableImportSource("pdf")');await upload(b,'#timetable-pdf-input',pdf);await b.run('parseTimetablePdfInput()');assert.ok(await b.run('document.querySelector("#timetable-import-preview").textContent.includes('+JSON.stringify(title)+')'),await b.run('document.querySelector("#timetable-import-status").textContent'));}finally{await b.close();}});

test('full backup restoration saves recovery copy and malformed backup never overwrites',{timeout:60000},async(t)=>{
 const dir = await temporaryFiles(t);
 const b=await startChrome();try{await setup(b);const full=await b.run('JSON.stringify({...window.__mindstellarPageBridge.getDefaults(),events:[{id:"restored",title:"恢复的事务",date:"2026-10-06"}],tasks:[],sessions:[],timetable:{selectedPlanId:"r",plans:[{id:"r",name:"恢复计划",startDate:"2026-09-07",cards:[]}]}})');const path=new URL('full-backup.json',dir);await writeFile(path,full);await b.run('selectTimetableImportSource("backup")');await upload(b,'#timetable-backup-file',path);await b.click('[data-import-action=backup-parse]');await b.waitFor('!!document.querySelector("[data-import-action=backup-restore]")');await b.run('window.confirm=()=>true');await b.click('[data-import-action=backup-restore]');assert.equal(await b.run('window.__mindstellarPageBridge.getState().events[0].id'),'restored');assert.equal(await b.run('JSON.parse(localStorage.getItem("mindstellar-before-import")).events[0].id'),'keep');assert.equal(await b.run('JSON.parse(localStorage.getItem("studyCockpitData_v2")).events[0].id'),'restored');
 const bad=new URL('bad-backup.json',dir);await writeFile(bad,JSON.stringify({...JSON.parse(full),tasks:[null]}));await b.run('openTimetableImportModal();selectTimetableImportSource("backup")');await upload(b,'#timetable-backup-file',bad);await b.click('[data-import-action=backup-parse]');await b.waitFor('document.querySelector("#timetable-import-status").textContent.includes("格式无效")');assert.equal(await b.run('document.querySelector("#timetable-import-preview").textContent'),'');assert.equal(await b.run('window.__mindstellarPageBridge.getState().events[0].id'),'restored');assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});
