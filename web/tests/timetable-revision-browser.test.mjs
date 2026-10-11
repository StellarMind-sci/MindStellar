import test from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
import {PDFDocument} from 'pdf-lib';
import ExcelJS from 'exceljs';
import {writeFileSync} from 'node:fs';
const url=new URL('../知星MindStellar-v1.0.html',import.meta.url).href;
const seed={settings:{defaultPage:'timetable',homepageTabs:['timetable','report']},timetable:{selectedPlanId:'a',currentWeek:1,plans:[{id:'a',name:'正在查看',startDate:'2026-09-07',weekCount:8,timeline:[{startTime:'08:00',endTime:'08:45'},{startTime:'14:00',endTime:'14:45'},{startTime:'15:00',endTime:'15:01'},{startTime:'15:01',endTime:'15:02'}],cards:[{id:'c',type:'course',title:'课程原名',teacher:'王老师',note:'备注内容',category:'专业课',color:'#80ac99',startTime:'08:00',endTime:'08:45',weekdays:[1],weekRule:{mode:'all'},display:{location:true}}]},{id:'b',name:'导出另一张',startDate:'2026-09-07',weekCount:4,cards:[]}]}};
test('annotated timeline, back navigation and inline eye controls work on formal file page',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.setItem("studyCockpitData_v2",'+JSON.stringify(JSON.stringify(seed))+');localStorage.setItem("voiceEnabled","false");'});
 await b.call('Page.navigate',{url});await b.waitFor('!!document.querySelector("[data-v2-action=open-timeline]")');
 assert.ok(await b.run('document.querySelector("[data-v2-action=open-timeline]").getBoundingClientRect().width>=64'));
 assert.ok(await b.run('Array.from(document.querySelectorAll(".tt-slot-label")).every(el=>el.clientHeight>=32&&el.scrollHeight<=el.clientHeight+1)'));
 assert.ok(await b.run('document.querySelectorAll(".tt-gap-band").length>0'));
 await b.click('[data-v2-action=open-timeline]');await b.click('[data-v2-action=drawer-back]');
 assert.equal(await b.run('document.querySelector("#timetable-v2-drawer").open'),false);
 await b.click('[data-v2-action=title-manage]');
 assert.equal(await b.run('document.querySelector(".tt-drawer-body").textContent.includes("选择时间表后")'),false);
 await b.click('[data-timetable-settings-section=cards]');await b.click('.timetable-v2-card-tile');await b.click('[data-v2-action=edit-card]');
 await b.fill('[name=title]','眼睛切换后保留');await b.click('[data-display-field=teacher]');
 assert.equal(await b.run('document.querySelector("[name=title]").value'),'眼睛切换后保留');
 assert.equal(await b.run('document.querySelector("[data-display-field=teacher]").getAttribute("aria-pressed")'),'true');
 assert.equal(await b.run('document.querySelectorAll("[name^=display-]").length'),0);
 assert.equal(await b.run('document.querySelector(".tt-drawer-body").textContent.includes("时间卡正面显示")'),false);
 await b.click('[data-display-field=note]');await b.click('[data-v2-action=save-card]');
 assert.ok(await b.run('document.querySelector(".timetable-v2-card").textContent.includes("王老师")'));
 assert.ok(await b.run('document.querySelector(".timetable-v2-card").textContent.includes("备注内容")'));
 await b.click('[data-v2-action=title-manage]');await b.click('[data-v2-action=share-plan][data-plan-id=b]');
 assert.equal(await b.run('window.__mindstellarPageBridge.getState().timetable.selectedPlanId'),'a');
 assert.ok(await b.run('document.querySelector(".tt-drawer-body").textContent.includes("导出另一张")'));
 assert.deepEqual(await b.run('Array.from(document.querySelectorAll("[data-share-format]")).map(e=>e.dataset.shareFormat)'),['png','pdf','xlsx','json']);
 assert.equal(await b.run('document.querySelectorAll("[data-share-target]").length'),5);
 await b.waitFor('!!window.MindStellarTimetableExports');
 const rendered=await b.run('(async()=>{const p=window.__mindstellarPageBridge.getState().timetable.plans[0];const result=await window.MindStellarTimetableExports.buildTimetableFile(p,1,"pdf");return Array.from(new Uint8Array(await result.blob.arrayBuffer()));})()');
 const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
 const {createCanvas}=await import('@napi-rs/canvas');
 const pdfView=await getDocument({data:Uint8Array.from(rendered),isEvalSupported:false}).promise;
 const pdfPage=await pdfView.getPage(1),viewport=pdfPage.getViewport({scale:1.5});
 const canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
 await pdfPage.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
 assert.ok(canvas.width>1000);assert.ok(canvas.height>1000);
 if(process.env.FORMAL_SCREENSHOTS){writeFileSync(new URL('../../tmp/revision-export.pdf',import.meta.url),Uint8Array.from(rendered));writeFileSync(new URL('../../tmp/revision-pdf-render.png',import.meta.url),canvas.toBuffer('image/png'));}
 await pdfView.destroy();
 await b.run('window.showSaveFilePicker=async(options)=>({createWritable:async()=>({write:async(blob)=>{window.qaSaved={name:options.suggestedName,type:blob.type,bytes:Array.from(new Uint8Array(await blob.arrayBuffer()))};},close:async()=>{window.qaClosed=true;}})})');
 for(const format of ['png','pdf','xlsx','json']){
  await b.click('[data-share-format='+format+']');
  await b.waitFor('document.querySelector("[data-file-summary]")?.textContent.includes(".'+format+'")&&!document.querySelector("[data-v2-action=share-save]").disabled');
  await b.run('window.qaSaved=null;window.qaClosed=false');
  await b.click('[data-v2-action=share-save]');await b.waitFor('window.qaClosed===true');
  const saved=await b.run('window.qaSaved'),bytes=Uint8Array.from(saved.bytes);
  assert.ok(saved.name.includes('导出另一张'));
  if(format==='png')assert.deepEqual(Array.from(bytes.slice(0,8)),[137,80,78,71,13,10,26,10]);
  if(format==='pdf'){const pdf=await PDFDocument.load(bytes);assert.equal(pdf.getPageCount(),1);assert.equal(pdf.getTitle(),'导出另一张');}
  if(format==='xlsx'){const wb=new ExcelJS.Workbook();await wb.xlsx.load(bytes);assert.equal(wb.getWorksheet('时间卡').getCell('A1').value,'导出另一张');}
  if(format==='json')assert.equal(JSON.parse(new TextDecoder().decode(bytes)).id,'b');
 }
 await b.run('window.showSaveFilePicker=async()=>{throw new DOMException("Cancelled","AbortError")}');
 await b.click('[data-v2-action=share-save]');await b.waitFor('document.querySelector("[data-share-status]").textContent.includes("取消")');
 assert.equal(b.downloads.length,0);
 assert.equal(await b.run('window.__mindstellarPageBridge.getState().timetable.selectedPlanId'),'a');
 await b.click('[data-v2-action=drawer-back]');
 assert.ok(await b.run('!!document.querySelector(".tt-plan-list")'));
 assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});
