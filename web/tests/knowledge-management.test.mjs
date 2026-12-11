import test from 'node:test';
import assert from 'node:assert/strict';
import {createKnowledgeManagementService} from '../modules/knowledge-management-service.mjs';

function setup(documents,request=async()=>{throw Error('offline');},options={}){
 const records=new Map(documents.map(d=>[d.id,structuredClone(d)])),calls=[];
 const store={list:async()=>[...records.values()].map(d=>structuredClone(d)),get:async id=>structuredClone(records.get(id)),add:async d=>records.set(d.id,structuredClone(d)),modify:async(id,revision,change)=>{const d=records.get(id);if(!d||Number(d.revision||0)!==revision)throw Error('资料已变化，请刷新后重试。');const next={...await change(structuredClone(d)),revision:revision+1};records.set(id,next);return structuredClone(next);}};
 const service=createKnowledgeManagementService({...options,store,nativeRequest:async(action,payload)=>{calls.push({action,payload});return request(action,payload);}});
 return {service,records,calls};
}
const native={id:'one',name:'原文.md',type:'note',text:'内容',revision:3,nativeRoot:'C:/library',nativeLocation:{mountId:'root',relativePath:'原文.md'}};

test('classification changes metadata only; removal keeps disk source and can be restored',async()=>{
 const {service,records,calls}=setup([native]);
 await service.classify([{id:'one',revision:3}],'课程');assert.equal(records.get('one').group,'课程');assert.deepEqual(calls,[]);
 await service.remove([{id:'one',revision:4}]);assert.equal(records.get('one').managementRemoved,true);assert.equal(records.get('one').deleted,true);assert.deepEqual(calls,[]);
 await service.restore([{id:'one',revision:5}]);assert.equal(records.get('one').deleted,false);assert.equal(records.get('one').managementRemoved,false);
});

test('stale and dirty records stop before any disk mutation; partial failures remain explicit',async()=>{
 const {service,records,calls}=setup([native,{id:'draft',revision:1,name:'草稿.md',type:'note',text:'编辑中',dirty:true}]);
 await assert.rejects(service.rename({id:'one',revision:2},'新名.md'),/变化/);assert.equal(calls.length,0);
 const result=await service.remove([{id:'one',revision:3},{id:'draft',revision:1}]);
 assert.equal(result.succeeded.length,1);assert.equal(result.failed.length,1);assert.match(result.failed[0].message,/未保存/);assert.equal(records.get('draft').deleted,undefined);
});

test('native rename and move update the same stored document and preserve its category and content',async()=>{
 const {service,records,calls}=setup([{...native,group:'课程'}],async(action,payload)=>{
  if(action==='node/rename')return {locator:{mountId:'root',relativePath:payload.name}};
  if(action==='node/move')return {locator:{mountId:'root',relativePath:payload.target.relativePath+'/改名.md'}};
  if(action==='root/status')return {rootPath:'C:/library',mounts:[]};
  throw Error(action);
 });
 await service.rename({id:'one',revision:3},'改名.md');
 await service.move([{id:'one',revision:4}],{mountId:'root',relativePath:'新目录'});
 const record=records.get('one');assert.equal(record.nativeLocation.relativePath,'新目录/改名.md');assert.equal(record.name,'改名.md');assert.equal(record.text,'内容');assert.equal(record.group,'课程');
 assert.equal(calls.find(c=>c.action==='node/move').payload.expectedRoot,'C:/library');
});

test('disk deletion requires explicit confirmation and never removes a browser-only original',async()=>{
 const {service,records,calls}=setup([native,{id:'copy',revision:1,name:'副本.md',type:'note',text:'副本'}],async()=>({deleted:true}));
 await assert.rejects(service.deleteOriginal([{id:'one',revision:3}]),/确认/);assert.equal(calls.length,0);
 const result=await service.deleteOriginal([{id:'one',revision:3},{id:'copy',revision:1}],{confirmed:true});
 assert.deepEqual(result.succeeded,['one']);assert.equal(result.failed[0].id,'copy');assert.equal(records.get('one').originalDeleted,true);assert.equal(calls.length,1);assert.equal(calls[0].action,'node/delete');
});

test('refresh does not recreate removed native entries and registers new files without loading document engines',async()=>{
 const {service,records}=setup([{...native,deleted:true,managementRemoved:true}],async(action)=>{
  assert.equal(action,'tree/list');return {rootPath:'C:/library',mounts:[],entries:[{kind:'file',name:'原文.md',locator:native.nativeLocation},{kind:'file',name:'新文.pdf',locator:{mountId:'root',relativePath:'新文.pdf'},size:6,modified:2}]};
 });
 const state=await service.refresh();assert.deepEqual(state.documents.map(d=>d.name),['新文.pdf']);assert.equal(records.size,2);assert.equal(state.documents[0].nativeLoaded,false);
});

test('new native text is immediately available to library readers, including a replacement of a deleted original',async()=>{
 const {service,records}=setup([{...native,deleted:true,managementRemoved:true,originalDeleted:true}],async(action)=>{
  if(action==='tree/list')return {rootPath:'C:/library',mounts:[],entries:[{kind:'file',name:'原文.md',locator:native.nativeLocation,size:12,modified:3}]};
  if(action==='file/read')return {text:'新文件正文',fingerprint:'new-fingerprint'};
  throw Error(action);
 });
 const state=await service.refresh();assert.equal(state.documents.length,1);assert.equal(state.documents[0].text,'新文件正文');assert.equal(state.documents[0].nativeLoaded,true);assert.notEqual(state.documents[0].id,'one');assert.equal(records.size,2);
});

test('deleting an unopened binary retains a portable snapshot so later full backups remain valid',async()=>{
 const file=new File(['original pdf bytes'],'未预览.pdf',{type:'application/pdf'}),d={...native,name:file.name,type:'pdf',text:undefined,nativeLocation:{mountId:'root',relativePath:file.name}};
 const {service,records}=setup([d],async action=>{assert.equal(action,'node/delete');return {deleted:true};},{nativeFile:async()=>({file})});
 const result=await service.deleteOriginal([{id:'one',revision:3}],{confirmed:true});assert.equal(result.failed.length,0);assert.equal(await records.get('one').file.text(),'original pdf bytes');assert.equal(records.get('one').originalDeleted,true);
});
