import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareKnowledgeFiles} from '../modules/share-knowledge.mjs';
import {saveTimetableFile} from '../modules/timetable-file-save.mjs';
test('selected unopened native note and binary hydrate before their files are composed',async()=>{
 const note={id:'note',name:'选中文本.md',type:'note',text:'',nativeLocation:{relativePath:'选中文本.md'}},binary={id:'bin',name:'选中图片.png',type:'image',nativeLocation:{relativePath:'选中图片.png'}};
 const loaded=[];const payload=await prepareKnowledgeFiles([note,binary],{load:async d=>{loaded.push(d.id);d.nativeLoaded=true;if(d.type==='note')d.text='真实文件内容';else d.file=new File(['binary-bytes'],d.name,{type:'image/png'});},serialize:async d=>d.text});
 assert.deepEqual(loaded,['note','bin']);assert.deepEqual(await Promise.all(payload.files.map(f=>f.text())),['真实文件内容','binary-bytes']);assert.equal(payload.files.length,2);
});
test('local draft and selected scope remain snapshots while native loading is pending',async()=>{
 const draft={id:'draft',name:'草稿.md',type:'note',text:'选中时草稿',dirty:true,nativeLocation:{relativePath:'草稿.md'}},selected=[draft];
 let resume;const gate=new Promise(r=>resume=r);const pending=prepareKnowledgeFiles(selected,{load:async d=>{await gate;d.text='外部版本';},serialize:async d=>d.text});
 selected.push({name:'未选中.md',type:'note',text:'未选中内容'});draft.text='后来编辑';resume();
 const payload=await pending;assert.equal(payload.files.length,1);assert.equal(await payload.files[0].text(),'选中时草稿');
});
test('picker accept strips MIME parameters while preserving original Blob bytes and type',async()=>{
 const blob=new Blob(['中文'],{type:'text/plain;charset=utf-8'});let written,options;
 const result=await saveTimetableFile({blob,filename:'报告.txt'},{picker:async value=>{options=value;return {createWritable:async()=>({write:async value=>{written=value;},close:async()=>{}})};}});
 assert.equal(result.status,'saved');assert.deepEqual(options.types[0].accept,{'text/plain':['.txt']});assert.equal(written,blob);assert.equal(written.type,'text/plain;charset=utf-8');
});
