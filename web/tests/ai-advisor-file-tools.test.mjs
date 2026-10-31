import test from 'node:test';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import * as attachments from '../modules/ai-advisor-attachments.mjs';
const blobs=new Map();
attachments.configureAttachmentStore({put:async(id,b)=>blobs.set(id,b),get:async id=>blobs.get(id),delete:async id=>blobs.delete(id)});
test('source code attachments are readable',async()=>{
 const ref=await attachments.readAdvisorAttachment(new File(['const 星 = 1;'],'sample.ts'));
 assert.equal((await attachments.readAttachmentText(ref.id)).text,'const 星 = 1;');
});
test('legacy Office binaries explain conversion',async()=>{
 await assert.rejects(attachments.readAdvisorAttachment(new File(['binary'],'old.doc')),/docx/i);
});
for(const format of ['docx','xlsx','pptx','pdf']) test(`generated ${format} has actual file bytes and readable content`,async()=>{
 const module=await import('../modules/ai-advisor-file-tools.mjs').catch(()=>null);
 assert.ok(module,'file generation API exists');
 const result=await module.executeAdvisorFileTool('create_file',{filename:'lesson.'+format,format,title:'Lesson',content:'Hello world',sheets:[{name:'Study',rows:[['Hello world',42]]}],slides:[{title:'Lesson',body:'Hello world'}]});
 assert.equal(result.ok,true);
 const file=await attachments.getAttachmentBlob(result.artifacts[0].id);
 const bytes=new Uint8Array(await file.arrayBuffer());
 assert.equal(String.fromCharCode(...bytes.slice(0,format==='pdf'?4:2)),format==='pdf'?'%PDF':'PK');
 const ref=await attachments.readAdvisorAttachment(new File([file],'lesson.'+format,{type:file.type}));
 assert.match((await attachments.readAttachmentText(ref.id)).text,/Hello world/);
 assert.equal(await attachments.getAttachmentBlob(ref.id) instanceof Blob,true);
});
test('generated files can be paged directly, including Chinese PDF',async()=>{
 const {executeAdvisorFileTool}=await import('../modules/ai-advisor-file-tools.mjs');
 const result=await executeAdvisorFileTool('create_file',{filename:'中文.pdf',format:'pdf',content:'中文学习计划 Hello world'});
 const ref=result.artifacts[0];
 assert.match((await attachments.readAttachmentText(ref.id)).text,/中文学习计划/);
});
test('scanned PDFs and corrupt Office files report actionable errors',async()=>{
 const {PDFDocument}=await import('pdf-lib');const pdf=await PDFDocument.create();pdf.addPage();
 await assert.rejects(attachments.readAdvisorAttachment(new File([await pdf.save()],'scan.pdf')),/OCR/);
 await assert.rejects(attachments.readAdvisorAttachment(new File(['corrupt'],'broken.docx')),/无法解析/);
});
test('general text artifact keeps code filename and never treats spreadsheet strings as formulas',async()=>{
 const {executeAdvisorFileTool}=await import('../modules/ai-advisor-file-tools.mjs');
 const code=await executeAdvisorFileTool('create_file',{filename:'example.py',format:'text',content:'print("中文")'});
 assert.equal((await attachments.getAttachmentBlob(code.artifacts[0].id)).type,'text/plain');
 assert.equal((await attachments.readAttachmentText(code.artifacts[0].id)).text,'print("中文")');
 const sheet=await executeAdvisorFileTool('create_file',{filename:'safe.xlsx',format:'xlsx',sheets:[{name:'Sheet1',rows:[['=1+1']]}]});
 const {default:ExcelJS}=await import('exceljs');const book=new ExcelJS.Workbook();await book.xlsx.load(await (await attachments.getAttachmentBlob(sheet.artifacts[0].id)).arrayBuffer());
 assert.equal(book.worksheets[0].getCell('A1').value,'=1+1');
});
test('browser bundle generates and reads actual Office and Chinese PDF files',async()=>{
 const {build}=await import('esbuild');const {createServer}=await import('node:http');const {startChrome}=await import('./helpers/chrome-browser.mjs');
 const bundle=await build({stdin:{contents:'import * as files from "./modules/ai-advisor-file-tools.mjs"; import * as attachments from "./modules/ai-advisor-attachments.mjs";globalThis.fileAPI={...files,...attachments};',resolveDir:fileURLToPath(new URL('../',import.meta.url))},bundle:true,format:'iife',platform:'browser',write:false});
 const server=createServer((req,res)=>{res.setHeader('Content-Type',req.url==='/bundle.js'?'text/javascript':'text/html');res.end(req.url==='/bundle.js'?bundle.outputFiles[0].contents:'<!doctype html><script src="/bundle.js"></script>');});
 let browser;
 try{await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await startChrome();await browser.call('Network.setBlockedURLs',{urls:[]});await browser.call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await browser.waitFor('!!globalThis.fileAPI');
  const result=await browser.run(`(async()=>{const rows=[];for(const format of ['docx','xlsx','pptx','pdf']){const result=await fileAPI.executeAdvisorFileTool('create_file',{filename:'browser.'+format,format,content:'中文学习 Hello',sheets:[{name:'学习',rows:[['中文学习 Hello']]}],slides:[{title:'学习',body:'中文学习 Hello'}]});const ref=result.artifacts[0];rows.push({format,text:(await fileAPI.readAttachmentText(ref.id)).text,size:(await fileAPI.getAttachmentBlob(ref.id)).size});await fileAPI.deleteAdvisorAttachment(ref.id);}return rows;})()`);
  assert.equal(result.length,4);for(const row of result){assert.match(row.text,/中文学习 Hello/);assert.ok(row.size>100);}
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
test('cancelled document generation does not persist an artifact',async()=>{
 const {executeAdvisorFileTool}=await import('../modules/ai-advisor-file-tools.mjs');const before=blobs.size;
 const controller=new AbortController();controller.abort();
 await assert.rejects(executeAdvisorFileTool('create_file',{filename:'stop.txt',format:'txt',content:'stop'},{signal:controller.signal}),/abort|取消/i);
 assert.equal(blobs.size,before);
 const during=new AbortController();const pending=executeAdvisorFileTool('create_file',{filename:'stop.docx',format:'docx',content:'stop'},{signal:during.signal});during.abort();
 await assert.rejects(pending,/abort|取消/i);assert.equal(blobs.size,before);
});
test('Excel date cells remain readable alongside numbers and cached formulas',async()=>{
 const {default:ExcelJS}=await import('exceljs');const workbook=new ExcelJS.Workbook();const sheet=workbook.addWorksheet('Dates');sheet.addRow([new Date('2026-10-12T00:00:00Z'),42,{formula:'B1+1',result:43}]);
 const ref=await attachments.readAdvisorAttachment(new File([await workbook.xlsx.writeBuffer()],'dates.xlsx'));
 assert.match(ref.text,/2026-10-12/);assert.match(ref.text,/42\t43/);
});
