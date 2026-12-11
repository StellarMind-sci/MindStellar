import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {PDFDocument} from 'pdf-lib';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {startChrome} from './helpers/chrome-browser.mjs';
test('formal workspace saves notes and media across reload, preserves legacy data and fits small screens',{timeout:120000},async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));const server=createServer(async(req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!path.startsWith(root))throw Error();res.setHeader('Content-Type',({'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css'})[extname(path)]||'application/octet-stream');res.end(await readFile(path));}catch{res.statusCode=404;res.end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await startChrome();
 try{
 await b.call('Network.setBlockedURLs',{urls:['https://*']});
 await b.call('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/knowledge-base.html`});
 await b.waitFor('document.readyState==="complete"');
 assert.ok(await b.run('!document.querySelector(".rail")'),'redundant rail is removed');
 await b.waitFor('!!window.knowledgeWorkspace');
 assert.equal(await b.run('knowledgeWorkspace.docs.filter(d=>d.demo).length'),0);
 await b.run('localStorage.setItem("knowledgeBaseData_v1",JSON.stringify({cards:[{id:"keep"}]}))');
 await b.run('knowledgeWorkspace.createNote()');await b.fill('#editor','# 我的笔记\n\n## 第一节\nhello\n### 细节\n内容\n\n## 第二节\nworld');await b.click('[data-action=save]');
 await b.waitFor('document.querySelector("#save-state").textContent==="已保存到工作区"');
 await b.run('window.knowledgeWorkspace=undefined');await b.call('Page.reload');await b.waitFor('!!window.knowledgeWorkspace && knowledgeWorkspace.docs.some(d=>d.text?.includes("world"))');
 await b.run('knowledgeWorkspace.select(knowledgeWorkspace.docs.find(d=>d.text?.includes("world")).id)');await b.click('[data-action=outline]');
 assert.equal(await b.run('document.querySelectorAll(".outline-item").length'),3);
 await b.click('[data-page="2"]');assert.ok(await b.run('document.querySelector("#page").textContent.includes("world")'));
 assert.equal(await b.run('JSON.parse(localStorage.getItem("knowledgeBaseData_v1")).cards[0].id'),'keep');
 assert.ok(await b.run('document.querySelector("#ai-toggle").hidden'));
 await b.run('knowledgeWorkspace.acceptMedia(new File([new Uint8Array([137,80,78,71])],"test.png",{type:"image/png"}))');await b.click('[data-action=save]');await b.waitFor('document.querySelector("#save-state").textContent==="已保存到工作区"');
 await b.run('window.knowledgeWorkspace=undefined');await b.call('Page.reload');await b.waitFor('!!window.knowledgeWorkspace');await b.run('knowledgeWorkspace.select(knowledgeWorkspace.docs.find(d=>d.text?.includes("{{media:")).id)');await b.click('[data-page="2"]');assert.ok(await b.run('!!document.querySelector(".media-card img")'));
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await b.run('localStorage.setItem("mindstellar.appearance.v1",JSON.stringify({mode:"dark",fontSize:18}));dispatchEvent(new StorageEvent("storage",{key:"mindstellar.appearance.v1"}))');assert.ok(await b.run('document.body.classList.contains("dark")'));assert.ok(await b.run('document.documentElement.scrollWidth<=innerWidth'));
 await b.click('[data-action=files]');assert.ok(await b.run('!document.querySelector("#scrim").hidden'));await b.click('#scrim');assert.ok(await b.run('document.querySelector("#scrim").hidden'));
 assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/knowledge-base-legacy.html`)).status,200);
 const pdf=await PDFDocument.create();pdf.addPage().drawText('Page one');pdf.addPage().drawText('Page two');const encoded=Buffer.from(await pdf.save()).toString('base64');
 await b.run(`knowledgeWorkspace.addFiles([{file:new File([Uint8Array.from(atob('${encoded}'),c=>c.charCodeAt(0))],'book-one.pdf',{type:'application/pdf'})},{file:new File([Uint8Array.from(atob('${encoded}'),c=>c.charCodeAt(0))],'book-two.pdf',{type:'application/pdf'})}])`);await b.waitFor('!!document.querySelector(".pdf-canvas")');await b.click('[data-action=next]');await b.waitFor('document.querySelector(".pdf-canvas")?.getAttribute("aria-label").includes("第 2 页")');
 assert.equal(await b.run('knowledgeWorkspace.docs.filter(d=>d.pdf).length'),2);
 await b.run(`knowledgeWorkspace.addFiles([{file:new File(['broken'],'bad.pdf',{type:'application/pdf'})}])`);assert.ok(await b.run('document.querySelector("#dialog").open'));await b.click('[data-action=close-dialog]');assert.ok(await b.run('knowledgeWorkspace.state.current===knowledgeWorkspace.docs.find(d=>d.name==="book-one.pdf").id'));
 await b.call('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
 await b.run(`(async()=>{window.nativeSource=await (await navigator.storage.getDirectory()).getFileHandle('source.md',{create:true});window.changeSource=async text=>{const w=await nativeSource.createWritable();await w.write(text);await w.close()};window.readSource=async()=>await (await nativeSource.getFile()).text();await changeSource('abc');await knowledgeWorkspace.addFiles([{handle:nativeSource}]);})()`);
 await b.click('[data-action=edit]');await b.fill('#editor','draft');await b.run('(async()=>{await changeSource("xyz");await knowledgeWorkspace.checkSources()})()');assert.ok(await b.run('!document.querySelector("#conflict").hidden'));assert.equal(await b.run('document.querySelector("#editor").value'),'draft');
 await b.click('[data-action=save]');await b.waitFor('!document.querySelector("#conflict").hidden');assert.equal(await b.run('readSource()'),'xyz');
 await b.click('[data-action=compare-source]');await b.waitFor('!!document.querySelector("#accept-source")');await b.click('#accept-source');await b.waitFor('document.querySelector("#editor").value==="xyz"');
 await b.click('[data-action=edit]');await b.fill('#editor','saved');await b.click('[data-action=save]');await b.waitFor('(async()=>await readSource()==="saved")()');await b.waitFor('document.querySelector("#save-state").textContent==="已保存到文件"');
 await b.fill('#editor','recover');await b.run('nativeSource.createWritable=async()=>{throw Error("disk full")}');await b.click('[data-action=save]');await b.waitFor('document.querySelector("#toast").textContent.includes("保存失败")');assert.equal(await b.run('document.querySelector("#editor").value'),'recover');
 await b.run(`(async()=>{delete nativeSource.createWritable;await changeSource('base');await knowledgeWorkspace.addFiles([{handle:nativeSource}]);window.sourceId=knowledgeWorkspace.state.current;window.originalGet=nativeSource.getFile.bind(nativeSource);window.readStarted=false;window.readGate=new Promise(r=>window.releaseRead=r);nativeSource.getFile=async()=>{const f=await originalGet();const read=f.text.bind(f);f.text=async()=>{readStarted=true;await readGate;return read()};return f};await changeSource('outside');window.refreshing=knowledgeWorkspace.checkSources();})()`);
 await b.waitFor('readStarted');await b.click('[data-action=edit]');await b.fill('#editor','typed during read');await b.run('releaseRead();refreshing');assert.equal(await b.run('knowledgeWorkspace.docs.find(d=>d.id===sourceId).text'),'typed during read');assert.ok(await b.run('!document.querySelector("#conflict").hidden'));
 await b.run('delete nativeSource.getFile');await b.click('[data-action=compare-source]');await b.waitFor('!!document.querySelector("#accept-source")');await b.click('#accept-source');await b.waitFor('knowledgeWorkspace.docs.find(d=>d.id===sourceId).text==="outside"');
 await b.run('delete nativeSource.getFile');
 await b.run(`window.txDescriptor=Object.getOwnPropertyDescriptor(IDBTransaction.prototype,'oncomplete');Object.defineProperty(IDBTransaction.prototype,'oncomplete',{configurable:true,get:txDescriptor.get,set(fn){txDescriptor.set.call(this,e=>setTimeout(()=>fn.call(this,e),250))}});true`);
 await b.run('knowledgeWorkspace.createNote()');await b.fill('#editor','snapshot');await b.click('[data-action=save]');await b.fill('#editor','newer typing');await b.run('new Promise(r=>setTimeout(r,500))');assert.equal(await b.run('knowledgeWorkspace.docs.find(d=>d.text==="newer typing").dirty'),true,'save completion must not clear edits made while persistence waits');
 await b.run(`window.mediaTarget=knowledgeWorkspace.state.current;window.insertion=knowledgeWorkspace.acceptMedia(new File(['bytes'],'another.png',{type:'image/png'}));knowledgeWorkspace.select(knowledgeWorkspace.docs[0].id);`);await b.run('insertion');assert.ok(await b.run('knowledgeWorkspace.docs.find(d=>d.id===mediaTarget).text.includes("{{media:")'),'media stays with originating document');
 await b.run("Object.defineProperty(IDBTransaction.prototype,'oncomplete',txDescriptor);true");
 await b.run('knowledgeWorkspace.createNote()');await b.fill('#editor','# 数据结构学习笔记\n\n## 顺序表与链表\n根据访问方式选择存储结构。\n\n### 随机访问\n顺序表可以直接通过下标访问元素。\n\n## 复习计划\n完成一道链表练习。');await b.click('[data-action=read]');await b.click('[data-action=outline]');await b.run('localStorage.setItem("mindstellar.appearance.v1",JSON.stringify({mode:"light",fontSize:16}));dispatchEvent(new StorageEvent("storage",{key:"mindstellar.appearance.v1"}))');
 await b.screenshot(new URL('../test-results/task-6-2026-10-17-knowledge-desktop.png',import.meta.url));
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await b.run('localStorage.setItem("mindstellar.appearance.v1",JSON.stringify({mode:"dark",fontSize:18}));dispatchEvent(new StorageEvent("storage",{key:"mindstellar.appearance.v1"}))');await b.screenshot(new URL('../test-results/task-6-2026-10-17-knowledge-mobile.png',import.meta.url));
 assert.deepEqual(b.exceptions,[]);
 }catch(error){console.error(b.exceptions);throw error;}finally{try{await b.close();}finally{await new Promise(r=>server.close(r));}}
});



