import test from 'node:test';
import assert from 'node:assert/strict';
import {createKnowledgePluginRuntime} from '../modules/knowledge-plugin-runtime.mjs';

test('deactivation retains exact rich drafts and media until a clean save permits disposal',t=>{
 const originalDocument=globalThis.document;let pauses=0;
 const draft={id:'draft',text:'# 草稿\n{{media:clip}}',dirty:true,hasLocalEdits:true,formatting:{fontSize:22,fontFamily:'serif'},paragraphFormats:[{quote:'草稿',bold:true}],annotations:[{id:'annotation',text:'批注'}],file:new Blob(['原文件']),pendingFile:new Blob(['外部更新'])};
 const liveWorkspace={docs:[draft],pause:()=>pauses++};
 const frame={src:'',srcdoc:'',contentWindow:{knowledgeWorkspace:liveWorkspace},removeAttribute(name){this[name]='';}};
 globalThis.document={baseURI:'http://localhost/app.html',getElementById:()=>frame};
 t.after(()=>{if(originalDocument===undefined)delete globalThis.document;else globalThis.document=originalDocument;});
 const runtime=createKnowledgePluginRuntime({}, {files:{'knowledge.html':'<html><head></head><body>知识库</body></html>'}});
 runtime.open();const initialSource=frame.srcdoc,snapshot=structuredClone(draft);
 for(const reason of ['disabled','uninstall','replace','dispose']){
  assert.throws(()=>runtime.prepareDeactivate(reason),error=>error.code==='unsaved_document');
  assert.throws(()=>runtime.dispose(),error=>error.code==='unsaved_document');
  assert.equal(frame.srcdoc,initialSource);assert.equal(frame.contentWindow.knowledgeWorkspace,liveWorkspace);assert.equal(liveWorkspace.docs[0],draft);assert.deepEqual(draft,snapshot);assert.equal(pauses,0);
 }
 draft.dirty=false;assert.equal(runtime.hasDraft(),true);assert.throws(()=>runtime.prepareDeactivate('disabled'),{code:'unsaved_document'});
 draft.hasLocalEdits=false;assert.equal(runtime.hasDraft(),false);assert.doesNotThrow(()=>runtime.prepareDeactivate('disabled'));
 runtime.dispose();assert.equal(pauses,1);assert.equal(frame.srcdoc,'');assert.equal(frame.src,'about:blank');assert.equal(runtime.hasDraft(),false);
});
