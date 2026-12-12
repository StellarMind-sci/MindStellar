import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {startChrome} from './helpers/chrome-browser.mjs';
test('real Chrome picker accepts charset-bearing text export after MIME normalization',{timeout:45000},async t=>{
 const source=await readFile(new URL('../modules/timetable-file-save.mjs',import.meta.url),'utf8');
 const server=createServer((req,res)=>{res.setHeader('Content-Type',req.url==='/save.mjs'?'application/javascript':'text/html');res.end(req.url==='/save.mjs'?source:'<!doctype html><title>Isolated picker validation</title>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await b.waitFor('document.title==="Isolated picker validation"');
 const result=await b.run(`(async()=>{const {saveTimetableFile}=await import('/save.mjs');return saveTimetableFile({blob:new Blob(['隔离测试'],{type:'text/plain;charset=utf-8'}),filename:'隔离报告.txt'},{picker:window.showSaveFilePicker.bind(window)});})()`);
 assert.equal(result.status,'cancelled',JSON.stringify(result));
});
