import test from 'node:test';
import assert from 'node:assert/strict';
import {createKnowledgeBackup,readKnowledgeBackup,prepareKnowledgeRestore,BACKUP_MAX_BYTES} from '../modules/knowledge-backup.mjs';
const fixture=()=>({documents:[{id:'doc',type:'note',name:'笔记.md',group:'我的笔记',text:'# Draft\n{{media:media}}',dirty:true,hasLocalEdits:true,handle:{secret:'not portable'},pdf:{},url:'blob:private',file:new File(['original'],'笔记.md',{type:'text/markdown',lastModified:123})}],media:[{id:'media',kind:'audio',name:'录音.wav',file:new File([new Uint8Array([0,255,2,3])],'录音.wav',{type:'audio/wav'})}],evidence:[{id:'e',docId:'doc',text:'old immutable text',name:'笔记.md',location:'第 1 节',page:1,version:'old',createdAt:'2026-10-17T00:00:00Z'}],turns:[{id:'t',docId:'doc',evidenceId:'e',question:'q',answer:'a',status:'complete',createdAt:'2026-10-17T00:00:00Z'}]});
const parsed=async()=>JSON.parse(await (await createKnowledgeBackup(fixture())).text());
test('archive roundtrip preserves binary, unsaved drafts and immutable evidence without capabilities',async()=>{
 const blob=await createKnowledgeBackup(fixture());const serialized=await blob.text();assert.ok(!serialized.includes('not portable'));assert.ok(!serialized.includes('blob:private'));
 const a=await readKnowledgeBackup(blob),r=prepareKnowledgeRestore(a);
 assert.equal(r.documents[0].dirty,true);assert.equal(r.documents[0].text,'# Draft\n{{media:'+r.media[0].id+'}}');assert.equal(await r.documents[0].file.text(),'original');assert.equal(r.documents[0].file.lastModified,123);
 assert.deepEqual([...new Uint8Array(await r.media[0].file.arrayBuffer())],[0,255,2,3]);assert.equal(r.documents[0].handle,undefined);assert.equal(r.evidence[0].text,'old immutable text');assert.equal(r.evidence[0].docId,r.documents[0].id);assert.equal(r.turns[0].evidenceId,r.evidence[0].id);
 const second=prepareKnowledgeRestore(a);assert.notEqual(second.documents[0].id,r.documents[0].id);
});
test('tampered binary rejects before restore',async()=>{const a=await parsed();a.media[0].file.data='AAAAAA==';await assert.rejects(readKnowledgeBackup(new Blob([JSON.stringify(a)])),/损坏|校验/);});
test('unknown version, duplicate IDs and missing cross references reject',async()=>{
 for(const change of [a=>a.version=99,a=>a.documents.push(a.documents[0]),a=>a.media=[],a=>a.turns[0].docId='missing',a=>a.turns[0].evidenceId='missing',a=>a.evidence[0].docId='missing',a=>a.documents[0].type='evil']){
  const a=await parsed();change(a);await assert.rejects(readKnowledgeBackup(new Blob([JSON.stringify(a)])));
 }
});
test('size cap and invalid JSON give actionable error',async()=>{await assert.rejects(readKnowledgeBackup({size:BACKUP_MAX_BYTES+1}),/100 MiB/);await assert.rejects(readKnowledgeBackup(new Blob(['not JSON'])),/备份/);});
test('in progress turn becomes interrupted and restored records do not gain fields',async()=>{
 const s=fixture();s.turns[0].status='pending';const a=JSON.parse(await(await createKnowledgeBackup(s)).text());a.documents[0].handle={kind:'file'};a.turns[0].credentials='secret';const r=prepareKnowledgeRestore(await readKnowledgeBackup(new Blob([JSON.stringify(a)])));assert.equal(r.turns[0].status,'failed');assert.match(r.turns[0].error,/中断/);assert.equal(r.documents[0].handle,undefined);assert.equal(r.turns[0].credentials,undefined);
});
test('export rejects missing binary and unresolved media instead of creating partial archive',async()=>{
 const s=fixture();s.media[0].file=null;await assert.rejects(createKnowledgeBackup(s));const d=fixture();d.documents[0].text+='{{media:lost}}';await assert.rejects(createKnowledgeBackup(d));
});
test('multi-megabyte media survives parsing without regex stack overflow',async()=>{const s=fixture();s.media[0].file=new File([new Uint8Array(4*1024*1024)],'large.wav',{type:'audio/wav'});const restored=await readKnowledgeBackup(await createKnowledgeBackup(s));assert.equal(restored.media[0].file.size,4*1024*1024);});

test('agent annotations, formatting, history and multi-file citations survive backup',async()=>{const s=fixture();Object.assign(s.documents[0],{revision:4,annotations:[{id:'ann',quote:'Draft',comment:'批注',page:1,author:'顾问'}],formatting:{fontFamily:'serif',fontSize:20},paragraphFormats:[{quote:'Draft',bold:true}],history:[{name:'笔记.md',text:'old {{media:media}}',at:'today'}],sourceUrl:'https://example.org/book',deleted:true});s.evidence[0].sources=[{docId:'doc',name:'笔记.md',text:'immutable',page:1}];s.turns[0].actions=[{tool:'library_update',status:'complete',result:{id:'doc',revision:4}}];const r=prepareKnowledgeRestore(await readKnowledgeBackup(await createKnowledgeBackup(s)));assert.equal(r.documents[0].annotations[0].comment,'批注');assert.equal(r.documents[0].formatting.fontSize,20);assert.equal(r.documents[0].deleted,true);assert.equal(r.documents[0].revision,4);assert.equal(r.evidence[0].sources[0].docId,r.documents[0].id);assert.equal(r.evidence[0].sources[0].text,'immutable');assert.ok(r.documents[0].history[0].text.includes(r.media[0].id));assert.equal(r.turns[0].actions[0].result.id,r.documents[0].id);});
