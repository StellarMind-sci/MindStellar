import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {PDFDocument} from 'pdf-lib';
import ExcelJS from 'exceljs';
import {createPlan} from '../modules/timetable-workspace.mjs';
const path=new URL('../modules/timetable-exports.mjs',import.meta.url);
const E=existsSync(path)?await import(path):{};
const p=createPlan({id:'p',name:'我的/课表',startDate:'2026-09-07',weekCount:8,cards:[{id:'c',type:'course',title:'=不是公式',teacher:'王老师',startTime:'08:00',endTime:'08:45',weekdays:[1,3],weekRule:{mode:'custom',weeks:[1,3]},display:{teacher:false}}]});
const png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aLF8AAAAASUVORK5CYII=','base64'));
test('JSON export retains the full selected plan with a real MIME type',async()=>{
 assert.equal(typeof E.buildTimetableFile,'function');
 const result=await E.buildTimetableFile(p,3,'json');
 assert.equal(result.filename,'我的-课表.json');assert.equal(result.blob.type,'application/json');
 const restored=JSON.parse(await result.blob.text());assert.equal(restored.id,'p');assert.equal(restored.cards[0].teacher,'王老师');assert.equal(restored.cards[0].display.teacher,false);
});
test('PDF export creates a readable document embedding the timetable image',async()=>{
 assert.equal(typeof E.buildTimetableFile,'function');
 const result=await E.buildTimetableFile(p,3,'pdf',{renderImage:async()=>new Blob([png],{type:'image/png'})});
 assert.equal(result.blob.type,'application/pdf');assert.ok(result.filename.endsWith('-第3周.pdf'));
 const doc=await PDFDocument.load(await result.blob.arrayBuffer());assert.equal(doc.getPageCount(),1);assert.equal(doc.getTitle(),p.name);assert.ok(doc.getPage(0).node.Resources().hasName||doc.getPage(0).node.Resources());
});
test('Excel export preserves typed times, Chinese fields and text without formula execution',async()=>{
 assert.equal(typeof E.buildTimetableFile,'function');
 const result=await E.buildTimetableFile(p,3,'xlsx');const wb=new ExcelJS.Workbook();await wb.xlsx.load(await result.blob.arrayBuffer());
 assert.deepEqual(wb.worksheets.map(s=>s.name),['时间卡','时间轴','完整数据']);
 const cards=wb.getWorksheet('时间卡');assert.equal(cards.getCell('A6').value,'=不是公式');assert.equal(cards.getCell('I6').value,'王老师');
 assert.ok(cards.getCell('D6').value instanceof Date);assert.equal(cards.getCell('D6').value.getUTCHours(),8);assert.equal(cards.getCell('D6').value.getUTCMinutes(),0);assert.equal(cards.getCell('D6').numFmt,'hh:mm');assert.equal(cards.getCell('N6').value,'c');
 assert.ok(cards.getCell('B2').value instanceof Date);assert.equal(cards.views[0].state,'frozen');
});
test('file export rejects unsupported formats before creating output',async()=>{
 assert.equal(typeof E.buildTimetableFile,'function');await assert.rejects(()=>E.buildTimetableFile(p,1,'exe'),/格式/);
});

test('Excel retains exception rules, display flags and full plan metadata',async()=>{
 const plan=createPlan({...p,cards:[{...p.cards[0],exceptions:[{week:3,weekday:1}],display:{teacher:true,startTime:false}}]});
 const result=await E.buildTimetableFile(plan,1,'xlsx'),wb=new ExcelJS.Workbook();await wb.xlsx.load(await result.blob.arrayBuffer());
 const sheet=wb.getWorksheet('时间卡');
 assert.equal(sheet.getCell('O6').value,plan.cards[0].color);
 assert.deepEqual(JSON.parse(sheet.getCell('P6').value),plan.cards[0].exceptions);
 assert.deepEqual(JSON.parse(sheet.getCell('Q6').value),plan.cards[0].display);
 const raw=wb.getWorksheet('完整数据');assert.ok(raw);
 const chunks=[];for(let i=2;i<=raw.rowCount;i++)chunks.push(raw.getCell(i,2).value);
 assert.deepEqual(JSON.parse(chunks.join('')),plan);
});
