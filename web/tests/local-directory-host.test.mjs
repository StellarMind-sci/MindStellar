import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createLocalDirectoryHost,createLocalDirectoryIpcHandler} from '../server/local-directory-host.mjs';
import {remoteDirectory,browserDirectory} from '../modules/local-directory-adapters.mjs';
import {createLocalDirectoryService,readDirectoryHistory} from '../modules/local-directory-service.mjs';
import {previewDataBackup} from '../modules/data-management.mjs';
const state=sp=>({version:2,tasks:[],sessions:[],events:[],goals:{dailyHours:4,dailyTasks:3},timetable:{plans:[],semesters:[],courses:[]},sp});
test('real filesystem: picker capability, durable configuration, reload and recovery, traversal refusal',async t=>{
 const temp=await mkdtemp(path.join(os.tmpdir(),'mindstellar-directory-'));t.after(()=>rm(temp,{recursive:true,force:true}));const selected=path.join(temp,'user-data');await mkdir(selected);const dataDir=path.join(temp,'config');
 const host=createLocalDirectoryHost({dataDir,picker:async()=>selected});assert.equal(await host.request({action:'status'}),null);
 const reference=await host.request({action:'choose'}),adapter=remoteDirectory(reference,m=>host.request(m));let current=state(2);
 const service=createLocalDirectoryService({getState:()=>current,validate:previewDataBackup,persist:a=>host.request({action:'use',payload:{id:a.id}})});
 await service.switchDirectory(adapter);current=state(19);await service.flush();
 const reloaded=createLocalDirectoryHost({dataDir,picker:async()=>{throw Error('should not pick');}}),restored=await reloaded.request({action:'status'});
 assert.equal(restored.id,reference.id);const history=await readDirectoryHistory(remoteDirectory(restored,m=>reloaded.request(m)),previewDataBackup);assert.equal(JSON.parse(history[0].text).sp,19);assert.equal(history.length,2);
 for(const name of ['../escape.json','C:\\escape.json','mindstellar-index-../x.json'])await assert.rejects(host.request({action:'read',payload:{id:reference.id,name}}));
 await assert.rejects(host.request({action:'write',payload:{id:'invented-id',name:'mindstellar-revision-safe.json',text:'{}'}}));
 await adapter.write('mindstellar-revision-protected.json','original');
 await assert.rejects(adapter.write('mindstellar-revision-protected.json','changed'));
 assert.equal(await readFile(path.join(selected,history[0].revision),'utf8'),history[0].storedText);
});
test('real filesystem: failed configuration publish retains the original selection',async t=>{
 const temp=await mkdtemp(path.join(os.tmpdir(),'mindstellar-directory-'));t.after(()=>rm(temp,{recursive:true,force:true}));const dataDir=path.join(temp,'config');let pick=path.join(temp,'first');await mkdir(pick);const host=createLocalDirectoryHost({dataDir,picker:async()=>pick});const first=await host.request({action:'choose'});await host.request({action:'use',payload:{id:first.id}});pick=path.join(temp,'second');await mkdir(pick);const second=await host.request({action:'choose'});
 await rm(path.join(dataDir,'local-directory.json'));await mkdir(path.join(dataDir,'local-directory.json'));await assert.rejects(host.request({action:'use',payload:{id:second.id}}));assert.equal((await host.request({action:'status'})).id,first.id);
});
test('Electron boundary refuses a child frame or another page before invoking filesystem',async()=>{let calls=0;const mainFrame={url:'file:///app.html'},webContents={mainFrame};const handler=createLocalDirectoryIpcHandler({host:{request:()=>{calls++;return null;}},webContents,entryUrl:'file:///app.html'});await assert.rejects(handler({sender:webContents,senderFrame:{url:'file:///app.html'}},{action:'status'}));await assert.rejects(handler({sender:{},senderFrame:mainFrame},{action:'status'}));assert.equal(calls,0);await handler({sender:webContents,senderFrame:mainFrame},{action:'status'});assert.equal(calls,1);});
test('browser handle adapter respects revoked permissions, readback and immutable creation',async()=>{
 let allowed=true;const files=new Map();const handle={name:'browser-folder',queryPermission:async()=>allowed?'granted':'denied',requestPermission:async()=>{allowed=true;return 'granted';},async *entries(){for(const name of files.keys())yield [name,{kind:'file'}];},async getFileHandle(name,{create=false}={}){if(!files.has(name)){if(!create)throw Object.assign(Error(),{name:'NotFoundError'});files.set(name,'');}return {getFile:async()=>new Blob([files.get(name)]),createWritable:async()=>({write:async text=>files.set(name,text),close:async()=>{},abort:async()=>{}})};},removeEntry:async name=>files.delete(name)};
 const adapter=browserDirectory(handle);await adapter.write('mindstellar-revision-test.json','saved');assert.equal(await adapter.read('mindstellar-revision-test.json'),'saved');await assert.rejects(adapter.write('mindstellar-revision-test.json','replaced'));allowed=false;await assert.rejects(adapter.read('mindstellar-revision-test.json'),{name:'NotAllowedError'});await adapter.authorize();assert.deepEqual(await adapter.list(),['mindstellar-revision-test.json']);
});

test('real filesystem rolling saves have bounded fixed names and readable Chinese metadata',async t=>{
 const temp=await mkdtemp(path.join(os.tmpdir(),'mindstellar-rolling-'));
 t.after(()=>rm(temp,{recursive:true,force:true}));
 const selected=path.join(temp,'user-data');
 await mkdir(selected);
 const host=createLocalDirectoryHost({dataDir:path.join(temp,'config'),picker:async()=>selected});
 const reference=await host.request({action:'choose'}), adapter=remoteDirectory(reference,m=>host.request(m));
 let current=state(1);
 const service=createLocalDirectoryService({getState:()=>current,validate:previewDataBackup});
 await service.switchDirectory(adapter);
 for(let sp=2;sp<=7;sp++){current=state(sp);await service.flush();}
 assert.deepEqual((await adapter.list()).sort(),['知星数据.json','知星数据（上一版）.json'].sort());
 const raw=await readFile(path.join(selected,'知星数据.json'),'utf8');
 assert.equal(JSON.parse(raw).数据.sp,7);
 assert.equal(previewDataBackup(raw).data.sp,7);
 assert.equal(JSON.parse(await adapter.read('知星数据（上一版）.json')).数据.sp,6);
});

test('real filesystem fixed-slot fallback preserves a valid snapshot at every interrupted write',async t=>{
 const temp=await mkdtemp(path.join(os.tmpdir(),'mindstellar-interrupted-'));
 t.after(()=>rm(temp,{recursive:true,force:true}));
 for(const name of ['知星数据（暂存）.json','知星数据（上一版）.json','知星数据.json']){
   const selected=path.join(temp,String(Math.random()));await mkdir(selected);
   const host=createLocalDirectoryHost({dataDir:path.join(temp,'config'),picker:async()=>selected});
   const reference=await host.request({action:'choose'});
   const base=remoteDirectory(reference,m=>host.request(m));
   let current=state(10),interrupt=false;
   const adapter={...base,promote:undefined,async write(filename,text){
     if(interrupt&&filename===name){await base.write(filename,text.slice(0,10));throw Error('torn write');}
     await base.write(filename,text);
   }};
   const service=createLocalDirectoryService({getState:()=>current,validate:previewDataBackup});
   await service.switchDirectory(adapter);current=state(11);await service.flush();
   interrupt=true;current=state(12);await assert.rejects(service.flush());
   const surviving=await readDirectoryHistory(base,previewDataBackup);
   assert.equal(JSON.parse(surviving[0].text).sp,11,name);
   interrupt=false;
   const retry=createLocalDirectoryService({getState:()=>current,validate:previewDataBackup});
   await retry.connect(adapter);assert.equal(retry.status().phase,'different');
   await retry.flush({resolveConflict:true});
   assert.deepEqual((await retry.history()).map(item=>JSON.parse(item.text).sp),[12,11]);
   assert.equal((await base.list()).length,2);
 }
});

test('real filesystem legacy migration preserves two latest states and only removes confirmed verified names',async t=>{
 const temp=await mkdtemp(path.join(os.tmpdir(),'mindstellar-legacy-'));
 t.after(()=>rm(temp,{recursive:true,force:true}));
 const selected=path.join(temp,'chosen');await mkdir(selected);
 const host=createLocalDirectoryHost({dataDir:path.join(temp,'config'),picker:async()=>selected});
 const reference=await host.request({action:'choose'}),adapter=remoteDirectory(reference,m=>host.request(m));
 for(const sp of [4,5]){
   const revision='mindstellar-revision-'+sp+'.json',text=JSON.stringify(state(sp));
   const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
   await adapter.write(revision,text);
   await adapter.write('mindstellar-index-'+sp+'.json',JSON.stringify({schema:'mindstellar.directory.v1',revision,hash:Buffer.from(hash).toString('hex'),createdAt:'2026-11-0'+sp+'T00:00:00.000Z'}));
 }
 const manual=path.join(selected,'手动备份.json');await writeFile(manual,'manual');
 await adapter.write('mindstellar-index-invalid.json','{}');
 const service=createLocalDirectoryService({getState:()=>state(5),validate:previewDataBackup});
 await service.connect(adapter);
 assert.equal(service.status().phase,'updated');
 assert.deepEqual((await service.history()).filter(item=>!item.legacy).map(item=>JSON.parse(item.text).sp),[5,4]);
 const preview=await service.legacyPreview();assert.equal(preview.items.length,2);
 assert.equal((await adapter.list()).length,7);
 await service.cleanLegacy(preview);
 assert.deepEqual((await adapter.list()).sort(),['mindstellar-index-invalid.json','知星数据.json','知星数据（上一版）.json'].sort());
 assert.equal(await readFile(manual,'utf8'),'manual');
});
