import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {readFile,mkdtemp,rm,realpath} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
test('system opener writes the full original and invokes the associated app with a path argument',async t=>{
 const {createLocalAttachmentOpener}=await import('../server/local-attachments.mjs');
 const root=await mkdtemp(path.join(os.tmpdir(),'mindstellar-open-test-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const chunks=[Buffer.from('%PDF-1.7\n'),Buffer.alloc(17*1024*1024,65),Buffer.from('\n%%EOF')];const bytes=Buffer.concat(chunks);let opened;
 const opener=createLocalAttachmentOpener({temporaryRoot:root,openFile:async filename=>{opened=filename;assert.deepEqual(await readFile(filename),bytes)}});
 const result=await opener(Readable.from(chunks),{name:'完整课表.pdf',size:bytes.length});assert.equal(result.opened,true);assert.equal(path.basename(opened),'完整课表.pdf');assert.ok(opened.startsWith(await realpath(root)+path.sep));
});
test('unsafe file types, path names and incomplete uploads never launch an application',async t=>{
 const {createLocalAttachmentOpener}=await import('../server/local-attachments.mjs');const root=await mkdtemp(path.join(os.tmpdir(),'mindstellar-open-test-'));t.after(()=>rm(root,{recursive:true,force:true}));let calls=0;const opener=createLocalAttachmentOpener({temporaryRoot:root,openFile:async()=>calls++});
 for(const name of ['../x.txt','x.exe','x.bat','x.lnk','x.com','a:evil.txt','CON.txt'])await assert.rejects(opener(Readable.from([Buffer.from('x')]),{name,size:1}));
 await assert.rejects(opener(Readable.from([Buffer.from('x')]),{name:'a.txt',size:2}));assert.equal(calls,0);
});
test('attachment open HTTP route requires session, same origin and CSRF before reading bytes',async t=>{
 const {createPersonalServer}=await import('../server/personal-server.mjs');const {fileURLToPath}=await import('node:url');const {get}=await import('node:http');let opened=0;
 const server=await createPersonalServer({webRoot:fileURLToPath(new URL('..',import.meta.url)),connection:{request:async()=>({})},openAttachment:async(stream,{name,size})=>{const chunks=[];for await(const c of stream)chunks.push(c);assert.equal(name,'中文.txt');assert.equal(Buffer.concat(chunks).toString(),'原文件内容');assert.equal(size,Buffer.byteLength('原文件内容'));opened++;return {opened:true};}});t.after(()=>server.close());
 const send=headers=>fetch(server.origin+'/api/attachments/open',{method:'POST',headers:{Origin:server.origin,'Content-Type':'application/octet-stream','X-MindStellar-Filename':encodeURIComponent('中文.txt'),'X-MindStellar-File-Size':String(Buffer.byteLength('原文件内容')),...headers},body:'原文件内容'});
 assert.equal((await send()).status,401);
 const cookie=await new Promise((resolve,reject)=>get(server.origin,res=>{res.resume();resolve(res.headers['set-cookie'][0].split(';')[0]);}).on('error',reject));
 assert.equal((await send({Cookie:cookie})).status,403);assert.equal(opened,0);
 const runtime=await(await fetch(server.origin+'/api/runtime',{headers:{Cookie:cookie}})).json();
 const response=await send({Cookie:cookie,'X-MindStellar-CSRF':runtime.csrfToken});assert.equal(response.status,200);assert.equal((await response.json()).data.opened,true);assert.equal(opened,1);
});
test('browser bridge sends original Blob bytes and offers a Chinese fallback outside local runtime',async()=>{
 const {openAdvisorAttachment}=await import('../modules/ai-attachment-opener.mjs');const blob=new Blob(['原文件内容']);let seen;
 const fetcher=async(url,options)=>{if(url==='/api/runtime')return Response.json({personalBackend:true,csrfToken:'fixture',capabilities:{openAttachment:true}});seen=options;return Response.json({ok:true,data:{opened:true}});};
 assert.equal((await openAdvisorAttachment({name:'原件.txt'},blob,{location:{protocol:'http:',hostname:'127.0.0.1'},fetch:fetcher})).opened,true);assert.equal(seen.body,blob);assert.equal(seen.headers['X-MindStellar-File-Size'],String(blob.size));
 const fallback=await openAdvisorAttachment({name:'原件.txt'},blob,{location:{protocol:'file:'}});assert.equal(fallback.opened,false);assert.match(fallback.reason,/下载完整原文件/);
});

test('source files launch a text editor and never execute the script',async()=>{
 const {EventEmitter}=await import('node:events');const {openWithDefaultApplication}=await import('../server/local-attachments.mjs');let args;
 await openWithDefaultApplication('C:/safe/example.py',{platform:'win32',spawnProcess:(...input)=>{args=input;const child=new EventEmitter();child.unref=()=>{};child.kill=()=>{};queueMicrotask(()=>child.emit('spawn'));return child;}});
 assert.equal(args[0],'notepad.exe');assert.deepEqual(args[1],['C:/safe/example.py']);assert.equal(args[2].shell,false);
});
