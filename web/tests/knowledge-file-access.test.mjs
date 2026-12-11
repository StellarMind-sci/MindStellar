import test from 'node:test';
import assert from 'node:assert/strict';
const api = await import('../modules/knowledge-file-access.mjs').catch(()=>({}));
function source(text='before') {
 let content=text, fail=false;
 const file=()=>new File([content],'note.md',{lastModified:100});
 return {getFile:async()=>file(),queryPermission:async()=> 'granted',createWritable:async()=>({write:async value=>{if(fail)throw Error('full');content=value;},close:async()=>{},abort:async()=>{}}),change:v=>content=v,fail:()=>fail=true,read:()=>content};
}
test('saves text and verifies written bytes',async()=>{assert.equal(typeof api.saveText,'function');const h=source();const version=await api.fingerprint(await h.getFile());const result=await api.saveText(h,'after',version);assert.equal(h.read(),'after');assert.equal(await result.file.text(),'after');});
test('same length and timestamp external edits reject overwrite',async()=>{assert.equal(typeof api.saveText,'function');const h=source('abc');const version=await api.fingerprint(await h.getFile());h.change('xyz');await assert.rejects(()=>api.saveText(h,'draft',version),{code:'conflict'});assert.equal(h.read(),'xyz');});
test('write failure rejects without reporting saved',async()=>{assert.equal(typeof api.saveText,'function');const h=source();const version=await api.fingerprint(await h.getFile());h.fail();await assert.rejects(()=>api.saveText(h,'draft',version),{code:'write'});assert.equal(h.read(),'before');});
test('denied permission cannot open writable stream',async()=>{assert.equal(typeof api.saveText,'function');const h=source();h.queryPermission=async()=> 'denied';h.requestPermission=async()=> 'denied';await assert.rejects(()=>api.saveText(h,'draft',null),{code:'permission'});assert.equal(h.read(),'before');});
