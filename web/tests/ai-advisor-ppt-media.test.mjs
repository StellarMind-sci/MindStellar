import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {generateAdvisorFile,ADVISOR_FILE_TOOLS} from '../modules/ai-advisor-file-tools.mjs';
const png=new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9i8AAAAASUVORK5CYII=','base64')],{type:'image/png'});
const box={x:1,y:2,w:4,h:3};
const args=slide=>({filename:'media.pptx',format:'pptx',slides:[{title:'Evidence',body:'',...slide}]});
const options={references:[{id:'allowed',localId:'stored',mimeType:'image/png'}],resolveAttachmentBlob:async()=>png};
test('PPT schema exposes image references and native charts',()=>{const p=ADVISOR_FILE_TOOLS[0].function.parameters.properties.slides.items.properties;assert.ok(p.images);assert.ok(p.charts);assert.ok(p.tables);});
test('PPT contains actual image, native chart, embedded workbook and editable table',async()=>{
 const file=await generateAdvisorFile(args({images:[{attachmentId:'allowed',...box}],charts:[{type:'bar',...box,series:[{name:'Score',labels:['A','B'],values:[12,34]}]}],tables:[{...box,rows:[['Topic','Score'],['A',12]]}]}),options);
 const zip=await JSZip.loadAsync(await file.blob.arrayBuffer());
 assert.ok(Object.keys(zip.files).some(p=>/^ppt\/media\/.+\.png$/.test(p)));
 const chart=await zip.file('ppt/charts/chart1.xml').async('string');assert.match(chart,/<c:barChart>/);assert.match(chart,/>34</);
 const embedded=Object.keys(zip.files).find(p=>p.startsWith('ppt/embeddings/')&&p.endsWith('.xlsx'));assert.ok(embedded);
 const book=await JSZip.loadAsync(await zip.file(embedded).async('uint8array'));assert.match(await book.file('xl/worksheets/sheet1.xml').async('string'),/>34</);
 assert.match(await zip.file('ppt/slides/slide1.xml').async('string'),/<a:tbl>/);
});
test('image lookup requires allowlist before any resolver call',async()=>{let calls=0;await assert.rejects(generateAdvisorFile(args({images:[{attachmentId:'forbidden',...box}]}),{...options,resolveAttachmentBlob:async()=>{calls++;return png;}}),/授权/);assert.equal(calls,0);});
test('PPT rejects invalid chart data, geometry, image types and remote inputs',async()=>{
 for(const slide of [{charts:[{type:'bar',...box,series:[{name:'X',labels:['A'],values:[Infinity]}]}]},{charts:[{type:'line',...box,series:[{name:'X',labels:['A'],values:[1,2]}]}]},{images:[{attachmentId:'allowed',...box,w:-1}]},{images:[{attachmentId:'allowed',...box,url:'https://example.com/a.png'}]}])await assert.rejects(generateAdvisorFile(args(slide),options));
 await assert.rejects(generateAdvisorFile(args({images:[{attachmentId:'allowed',...box}]}),{...options,resolveAttachmentBlob:async()=>new Blob(['<svg/>'],{type:'image/svg+xml'})}),/图片/);
});
test('cancellation during image resolution stops generation',async()=>{const c=new AbortController();await assert.rejects(generateAdvisorFile(args({images:[{attachmentId:'allowed',...box}]}),{...options,signal:c.signal,resolveAttachmentBlob:async()=>{c.abort();return png;}}),/取消/);});

test('browser creates downloadable PPT with attachment image and native editable chart',async()=>{
 const {build}=await import('esbuild');const {fileURLToPath}=await import('node:url');const {createServer}=await import('node:http');const {startChrome}=await import('./helpers/chrome-browser.mjs');
 const bundle=await build({stdin:{contents:'import * as files from "./modules/ai-advisor-file-tools.mjs"; import * as attachments from "./modules/ai-advisor-attachments.mjs"; import JSZip from "jszip";globalThis.mediaAPI={...files,...attachments,JSZip};',resolveDir:fileURLToPath(new URL('../',import.meta.url))},bundle:true,format:'iife',platform:'browser',write:false});
 const server=createServer((req,res)=>{res.setHeader('Content-Type',req.url==='/bundle.js'?'text/javascript':'text/html');res.end(req.url==='/bundle.js'?bundle.outputFiles[0].contents:'<!doctype html><script src="/bundle.js"></script>');});let browser;
 try{await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await startChrome();await browser.call('Network.setBlockedURLs',{urls:[]});await browser.call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await browser.waitFor('!!globalThis.mediaAPI');
 const result=await browser.run(`(async()=>{const api=mediaAPI;const blob=new Blob([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9i8AAAAASUVORK5CYII='),c=>c.charCodeAt(0))],{type:'image/png'});const ref=await api.saveAdvisorFile(blob,{name:'source.png'});try{const out=await api.executeAdvisorFileTool('create_file',{filename:'browser-media.pptx',format:'pptx',slides:[{title:'Media',body:'',images:[{attachmentId:ref.id,x:1,y:2,w:3,h:3}],charts:[{type:'line',x:5,y:2,w:5,h:3,series:[{name:'Score',labels:['A','B'],values:[8,17]}]}]}]},{references:[ref]});const artifact=out.artifacts[0];try{const file=await api.getAttachmentBlob(artifact.id);const zip=await api.JSZip.loadAsync(await file.arrayBuffer());return {ok:out.ok,name:artifact.name,files:Object.keys(zip.files),chart:await zip.file('ppt/charts/chart1.xml').async('string')};}finally{await api.deleteAdvisorAttachment(artifact.id);}}finally{await api.deleteAdvisorAttachment(ref.id);}})()`);
 assert.equal(result.ok,true);assert.equal(result.name,'browser-media.pptx');assert.ok(result.files.some(p=>/^ppt\/media\/.+\.png$/.test(p)));assert.ok(result.files.some(p=>/^ppt\/embeddings\/.+\.xlsx$/.test(p)));assert.match(result.chart,/<c:lineChart>/);assert.match(result.chart,/>17</);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
