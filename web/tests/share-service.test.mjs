import test from 'node:test';
import assert from 'node:assert/strict';
import {appShare, textShare, selectedFilesShare, systemShare, canSystemShare, nativeFileAdapter} from '../modules/share-service.mjs';
test('public URL is app only; content projections have no public link or source metadata',()=>{
 assert.equal(appShare().url,'https://mindstellar.pages.dev/');
 const request=textShare('report','报告','指定日期','选定内容');
 assert.equal(request.url,undefined);
 assert.equal(request.text,'选定内容');
 const selected=selectedFilesShare([new File(['chosen'],'E:\\private\\chosen.txt')]);
 assert.equal(selected.files[0].name,'chosen.txt');
 assert.equal(selected.files.length,1);
 assert.throws(()=>selectedFilesShare([]));
});
test('native bridge availability follows supported MIME types and single selected file',async()=>{
 let received;globalThis.window={__mindstellarNativeStorage:{shareTimetableFile:async value=>{received=value;}}};
 try{
  const markdown=selectedFilesShare([new File(['# test'],'test.md',{type:'text/markdown;charset=utf-8'})]);
  const adapter=nativeFileAdapter(markdown);assert.equal(typeof adapter,'function');await adapter({type:'text/markdown;charset=utf-8',name:'test.md',data:'YQ=='});assert.equal(received.type,'text/markdown');
  assert.equal(nativeFileAdapter(selectedFilesShare([new File(['a'],'test.bin',{type:'application/octet-stream'})])),null);
  assert.equal(nativeFileAdapter(selectedFilesShare([new File(['a'],'a.txt'),new File(['b'],'b.txt')])),null);
 }finally{delete globalThis.window;}
});
test('unsupported file sharing never silently degrades to text; cancellation and failure do not imply publication',async()=>{
 const payload=selectedFilesShare([new File(['a'],'a.txt')]);let calls=0;
 const nav={share:async()=>{calls++;},canShare:()=>false};
 assert.equal(canSystemShare(payload,nav),false);
 assert.equal((await systemShare(payload,{navigator:nav})).status,'unsupported');assert.equal(calls,0);
 nav.canShare=()=>true;nav.share=async()=>{throw new DOMException('cancel','AbortError');};
 assert.equal((await systemShare(payload,{navigator:nav})).status,'cancelled');
 nav.share=async()=>{throw Error('secret C:/private/token');};
 const failed=await systemShare(payload,{navigator:nav});assert.equal(failed.status,'failed');assert.doesNotMatch(failed.message,/secret|private|token/);
});
