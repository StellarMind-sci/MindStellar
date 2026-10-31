import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm,symlink,realpath} from 'node:fs/promises';
import {get} from 'node:http';
import {fileURLToPath} from 'node:url';
import os from 'node:os';
import path from 'node:path';
import {createKnowledgeFilesystem} from '../server/knowledge-filesystem.mjs';
import {createPersonalServer} from '../server/personal-server.mjs';
async function fixture(t){const dir=await mkdtemp(path.join(os.tmpdir(),'mindstellar-root-test-'));t.after(()=>rm(dir,{recursive:true,force:true}));let root=path.join(dir,'知识库');await mkdir(root);root=await realpath(root);let opened;const fs=createKnowledgeFilesystem({dataDir:path.join(dir,'settings'),chooseDirectory:async()=>root,openPath:async p=>{opened=p;}});return {fs,dir,root,opened:()=>opened};}
test('file session and operations do not wait for provider status, and binary upload round trips',async t=>{
 const f=await fixture(t);let calls=0;
 const server=await createPersonalServer({webRoot:fileURLToPath(new URL('..',import.meta.url)),connection:{request:async()=>{calls++;return new Promise(()=>{});}},knowledgeFilesystem:f.fs});
 t.after(()=>server.close());
 const cookie=await new Promise((resolve,reject)=>get(server.origin,res=>{res.resume();resolve(res.headers['set-cookie'][0].split(';')[0]);}).on('error',reject));
 const response=await fetch(server.origin+'/api/knowledge/session',{headers:{Cookie:cookie},signal:AbortSignal.timeout(2000)});
 assert.equal(response.status,200);const session=await response.json();assert.equal(calls,0);
 const headers={Cookie:cookie,Origin:server.origin,'X-MindStellar-CSRF':session.csrfToken};
 const bytes=Buffer.from([0,1,255,77]);
 const uploaded=await fetch(server.origin+'/api/knowledge/file/upload',{method:'POST',headers:{...headers,'Content-Type':'application/octet-stream','X-MindStellar-Filename':encodeURIComponent('binary.bin'),'X-MindStellar-File-Size':String(bytes.length)},body:bytes});
 assert.equal(uploaded.status,200);const {data}=await uploaded.json();
 const binary=await fetch(server.origin+'/api/knowledge/file/binary',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({locator:data.locator})});
 assert.equal(binary.status,200);assert.deepEqual(Buffer.from(await binary.arrayBuffer()),bytes);assert.equal(calls,0);
 await f.fs.request('folder/create',{relativePath:'外部课程'});
 const copy=await f.fs.request('folder/create',{relativePath:'外部课程',unique:true});
 assert.equal(copy.locator.relativePath,'外部课程 (1)');
});
test('explicit root selection persists; folders and original text save and reopen on disk',async t=>{
 const f=await fixture(t);assert.equal((await f.fs.request('root/status')).configured,true);await f.fs.request('root/choose');
 assert.equal((await createKnowledgeFilesystem({dataDir:path.join(f.dir,'settings')}).request('root/status')).rootPath,f.root);
 await f.fs.request('folder/create',{relativePath:'课程/程序'});await f.fs.request('folder/open',{relativePath:'课程/程序'});assert.equal(f.opened(),path.join(f.root,'课程','程序'));
 const saved=await f.fs.request('file/save',{relativePath:'课程/程序/a.txt',text:'完整原文🙂'});assert.equal(await readFile(path.join(f.root,'课程','程序','a.txt'),'utf8'),'完整原文🙂');
 await assert.rejects(f.fs.request('file/save',{relativePath:'课程/程序/a.txt',text:'覆盖'}),/同名/);
 await f.fs.request('file/save',{relativePath:'课程/程序/a.txt',text:'新内容',expectedFingerprint:saved.fingerprint});assert.equal(await readFile(path.join(f.root,'课程','程序','a.txt'),'utf8'),'新内容');
 await assert.rejects(f.fs.request('file/save',{relativePath:'课程/程序/a.txt',text:'旧覆盖',expectedFingerprint:saved.fingerprint}),/已更改/);
 await f.fs.request('file/open',{relativePath:'课程/程序/a.txt'});assert.equal(f.opened(),path.join(f.root,'课程','程序','a.txt'));
 const last=await f.fs.request('file/save',{relativePath:'课程/程序/code.py',text:'print(1)'});await f.fs.request('file/rename',{relativePath:'课程/程序/code.py',name:'code.java',expectedFingerprint:last.fingerprint});assert.equal(await readFile(path.join(f.root,'课程','程序','code.java'),'utf8'),'print(1)');
 await f.fs.request('folder/rename',{relativePath:'课程/程序',name:'代码'});await f.fs.request('folder/open',{relativePath:'课程/代码'});
});
test('traversal, Windows special names, executable saves and directory junctions are rejected',async t=>{
 const f=await fixture(t);await f.fs.request('root/choose');
 for(const relativePath of ['../escape','a/../escape','C:/escape','a\\escape','NUL','a.','a//b'])await assert.rejects(f.fs.request('folder/create',{relativePath}));
 await assert.rejects(f.fs.request('file/save',{relativePath:'run.exe',text:'x'}));
 const outside=path.join(f.dir,'outside');await mkdir(outside);await symlink(outside,path.join(f.root,'alias'),'junction');
 await assert.rejects(f.fs.request('folder/create',{relativePath:'alias/escape'}),/真实/);
});
test('directory HTTP bridge requires session, Origin and CSRF and returns safe errors',async t=>{
 const f=await fixture(t);const server=await createPersonalServer({webRoot:fileURLToPath(new URL('..',import.meta.url)),connection:{request:async()=>({})},knowledgeFilesystem:f.fs});t.after(()=>server.close());
 const send=(action,headers={},payload={})=>fetch(server.origin+'/api/knowledge/'+action,{method:'POST',headers:{Origin:server.origin,'Content-Type':'application/json',...headers},body:JSON.stringify(payload)});
 assert.equal((await send('root/choose')).status,401);
 const cookie=await new Promise((resolve,reject)=>get(server.origin,res=>{res.resume();resolve(res.headers['set-cookie'][0].split(';')[0]);}).on('error',reject));
 assert.equal((await send('root/choose',{Cookie:cookie})).status,403);
 const runtime=await(await fetch(server.origin+'/api/runtime',{headers:{Cookie:cookie}})).json();assert.equal(runtime.capabilities.knowledgeFilesystem,true);
 const headers={Cookie:cookie,'X-MindStellar-CSRF':runtime.csrfToken};assert.equal((await send('root/choose',headers)).status,200);
 assert.equal((await send('folder/create',headers,{relativePath:'../escape'})).status,400);
 assert.equal((await send('folder/create',{...headers,Origin:'http://evil.invalid'},{relativePath:'escape'})).status,403);
});


test('reading refreshed disk content returns a fingerprint usable for saving and rejects binary types',async t=>{
 const f=await fixture(t);await f.fs.request('root/choose');
 await f.fs.request('file/save',{relativePath:'笔记.md',text:'初始内容'});
 await writeFile(path.join(f.root,'笔记.md'),'外部更新🙂');
 const refreshed=await f.fs.request('file/read',{relativePath:'笔记.md'});
 assert.equal(refreshed.text,'外部更新🙂');assert.equal(refreshed.name,'笔记.md');
 await f.fs.request('file/save',{relativePath:'笔记.md',text:'继续编辑',expectedFingerprint:refreshed.fingerprint});
 assert.equal(await readFile(path.join(f.root,'笔记.md'),'utf8'),'继续编辑');
 await writeFile(path.join(f.root,'a.pdf'),'%PDF binary');
 await assert.rejects(f.fs.request('file/read',{relativePath:'a.pdf'}),/不支持/);
 await writeFile(path.join(f.root,'bad.txt'),Buffer.from([255,254]));await assert.rejects(f.fs.request('file/read',{relativePath:'bad.txt'}),/UTF-8/);
 await writeFile(path.join(f.root,'large.txt'),Buffer.alloc(16*1024*1024+1));await assert.rejects(f.fs.request('file/read',{relativePath:'large.txt'}),/超过 16 MiB/);
});

test('expected root identity blocks reading or writing a different root after another window switches it',async t=>{
 const f=await fixture(t);const original=await f.fs.request('root/choose');await f.fs.request('file/save',{relativePath:'same.txt',text:'original'});
 await assert.rejects(f.fs.request('file/read',{relativePath:'same.txt',expectedRoot:original.rootPath+'-different'}),/其他窗口/);
 await assert.rejects(f.fs.request('file/save',{relativePath:'same.txt',text:'wrong',expectedRoot:original.rootPath+'-different'}),/其他窗口/);
 assert.equal((await f.fs.request('file/read',{relativePath:'same.txt',expectedRoot:original.rootPath})).text,'original');
});

 test('physical default root and native import copy link move preserve real trees',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'mindstellar-native-'));t.after(()=>rm(dir,{recursive:true,force:true}));const source=path.join(dir,'source');await mkdir(path.join(source,'nested'),{recursive:true});await writeFile(path.join(source,'nested','binary.bin'),Buffer.from([0,255,2]));await writeFile(path.join(source,'note.txt'),'original');const options={dataDir:path.join(dir,'app'),chooseDirectory:async()=>source,chooseFiles:async()=>[path.join(source,'note.txt')]};const service=createKnowledgeFilesystem(options);const root=(await service.request('root/status')).rootPath;assert.equal(root,await realpath(path.join(dir,'app','knowledge')));
 let pick=await service.request('import/pick',{kind:'folder'});await service.request('import/commit',{selectionId:pick.selectionId,mode:'copy'});assert.deepEqual(await readFile(path.join(root,'source','nested','binary.bin')),Buffer.from([0,255,2]));assert.equal(await readFile(path.join(source,'note.txt'),'utf8'),'original');
 pick=await service.request('import/pick',{kind:'folder'});await service.request('import/commit',{selectionId:pick.selectionId,mode:'copy'});assert.equal(await readFile(path.join(root,'source (1)','note.txt'),'utf8'),'original');
 pick=await service.request('import/pick',{kind:'folder'});const linked=await service.request('import/commit',{selectionId:pick.selectionId,mode:'link'});const locator={mountId:linked.mounts[0].id,relativePath:'note.txt'};let read=await service.request('file/read',{locator});await service.request('file/save',{locator,text:'shared',expectedFingerprint:read.fingerprint});assert.equal(await readFile(path.join(source,'note.txt'),'utf8'),'shared');
 assert.equal((await createKnowledgeFilesystem(options).request('file/read',{locator})).text,'shared');await service.request('import/from-node',{locator,mode:'copy'});assert.equal(await readFile(path.join(root,'note.txt'),'utf8'),'shared');
 pick=await service.request('import/pick',{kind:'file'});await assert.rejects(service.request('import/commit',{selectionId:pick.selectionId,mode:'invalid'}));assert.equal(await readFile(path.join(source,'note.txt'),'utf8'),'shared');await service.request('import/commit',{selectionId:pick.selectionId,mode:'move'});await assert.rejects(readFile(path.join(source,'note.txt')),{code:'ENOENT'});assert.equal(await readFile(path.join(root,'note (1).txt'),'utf8'),'shared');await assert.rejects(service.request('import/commit',{selectionId:pick.selectionId,mode:'move'}));
 const tree=await service.request('tree/list');assert.ok(tree.entries.some(e=>e.name==='binary.bin'));assert.ok(tree.entries.some(e=>e.linked));await service.request('node/delete',{locator:{mountId:locator.mountId,relativePath:''}});assert.deepEqual(await readFile(path.join(source,'nested','binary.bin')),Buffer.from([0,255,2]));
 });
 test('picker does not block status; upload and soft deletion preserve bytes; junction imports fail',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'mindstellar-native-safe-'));t.after(()=>rm(dir,{recursive:true,force:true}));let resolvePick;const service=createKnowledgeFilesystem({dataDir:path.join(dir,'app'),chooseDirectory:()=>new Promise(r=>{resolvePick=r;})});const pending=service.request('root/choose');const status=await service.request('root/status');resolvePick(null);assert.equal((await pending).cancelled,true);
 const upload=await service.importUpload({name:'a.bin',bytes:Buffer.from([0,255])});assert.deepEqual((await service.readBinary(upload.locator)).bytes,Buffer.from([0,255]));await service.request('node/delete',{locator:upload.locator});await assert.rejects(service.readBinary(upload.locator));
 const source=path.join(dir,'unsafe');await mkdir(source);await symlink(status.rootPath,path.join(source,'escape'),'junction');const unsafe=createKnowledgeFilesystem({dataDir:path.join(dir,'other'),chooseDirectory:async()=>source});const pick=await unsafe.request('import/pick',{kind:'folder'});await assert.rejects(unsafe.request('import/commit',{selectionId:pick.selectionId,mode:'copy'}),/链接/);await assert.rejects(unsafe.importUpload({name:'../escape',bytes:Buffer.from('x')}));
 });
 test('link-parent mounts complete parent and linked folder CRUD updates original; traversal and unavailable mounts report safely',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'mindstellar-parent-link-'));t.after(()=>rm(dir,{recursive:true,force:true}));const parent=path.join(dir,'original');await mkdir(parent);await writeFile(path.join(parent,'a.txt'),'a');await writeFile(path.join(parent,'b.txt'),'b');const service=createKnowledgeFilesystem({dataDir:path.join(dir,'app'),chooseFiles:async()=>[path.join(parent,'a.txt')]});const selected=await service.request('import/pick',{kind:'file'});const linked=await service.request('import/commit',{selectionId:selected.selectionId,mode:'link-parent'});const mountId=linked.mounts[0].id;assert.equal((await service.request('file/read',{locator:{mountId,relativePath:'b.txt'}})).text,'b');await service.request('folder/create',{locator:{mountId,relativePath:'nested/deep'}});await service.request('node/rename',{locator:{mountId,relativePath:'b.txt'},name:'renamed.txt'});assert.equal(await readFile(path.join(parent,'renamed.txt'),'utf8'),'b');await service.request('node/move',{locator:{mountId,relativePath:'renamed.txt'},target:{mountId,relativePath:'nested/deep'}});assert.equal(await readFile(path.join(parent,'nested','deep','renamed.txt'),'utf8'),'b');await assert.rejects(service.request('file/read',{locator:{mountId,relativePath:'../escape'}}));await rm(parent,{recursive:true,force:true});const tree=await service.request('tree/list');assert.equal(tree.errors[0].mountId,mountId);
 });

test('binary reads and uploads reject stale root identity and legacy null root recovers',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'mindstellar-root-guard-'));t.after(()=>rm(dir,{recursive:true,force:true}));await writeFile(path.join(dir,'knowledge-root.json'),JSON.stringify({rootPath:null}));const service=createKnowledgeFilesystem({dataDir:dir});const status=await service.request('root/status');assert.ok(status.rootPath);const file=await service.importUpload({name:'a.bin',bytes:Buffer.from([1]),expectedRoot:status.rootPath});await assert.rejects(service.readBinary(file.locator,{expectedRoot:status.rootPath+'-old'}),/其他窗口/);await assert.rejects(service.importUpload({name:'bad.bin',bytes:Buffer.from([2]),expectedRoot:status.rootPath+'-old'}),/其他窗口/);assert.deepEqual((await service.readBinary(file.locator,{expectedRoot:status.rootPath})).bytes,Buffer.from([1]));await assert.rejects(readFile(path.join(status.rootPath,'bad.bin')),{code:'ENOENT'});
});
