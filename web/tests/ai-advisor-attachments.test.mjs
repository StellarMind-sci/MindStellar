import test from 'node:test';
import assert from 'node:assert/strict';

const module = await import('../modules/ai-advisor-attachments.mjs').catch(() => null);
test('attachment API exists', () => assert.ok(module, 'attachment module must be implemented'));
if (module) {
  const { ATTACHMENT_LIMITS: limits, configureAttachmentStore, readAdvisorAttachment, validateAttachmentBatch, getAttachmentBlob, readAttachmentText, deleteAdvisorAttachment } = module;
  const blobs = new Map();
  configureAttachmentStore({ put: async (id, blob) => blobs.set(id, blob), get: async id => blobs.get(id), delete: async id => blobs.delete(id) });
  test('enforces count, individual and combined size limits', () => {
    assert.equal(validateAttachmentBatch(Array.from({length:10}, () => ({size:1}))), true);
    assert.throws(() => validateAttachmentBatch(Array.from({length:11}, () => ({size:1}))), /10/);
    assert.throws(() => validateAttachmentBatch([{size:limits.maxFileBytes+1}]), /500/);
    assert.equal(validateAttachmentBatch(Array.from({length:10}, () => ({size:limits.maxFileBytes}))), true);
    assert.throws(() => validateAttachmentBatch([{size:NaN}]), /大小/);
  });
  test('stores original text separately while returning JSON-safe excerpt', async () => {
    const file = new File(['中文 hello'], 'notes.md', {type:'text/markdown'});
    const ref = await readAdvisorAttachment(file);
    assert.equal(ref.mediaType, 'text');
    assert.equal(ref.text, '中文 hello');
    assert.equal(ref.truncated, false);
    assert.equal(JSON.parse(JSON.stringify(ref)).size, file.size);
    assert.equal(await getAttachmentBlob(ref.id), file);
    assert.equal((await readAttachmentText(ref.id)).text, '中文 hello');
    await deleteAdvisorAttachment(ref.id);
    assert.equal(await getAttachmentBlob(ref.id), null);
  });
  test('large text reads bounded slices and marks excerpt honestly', async () => {
    const original = new File(['中文'.repeat(40000)], 'large.txt', {type:'text/plain'});
    let largestSlice=0;
    const file = { name:original.name, size:original.size, type:original.type, slice(start,end) { largestSlice=Math.max(largestSlice,end-start); return original.slice(start,end); }, text() { throw Error('must not read all text'); } };
    const ref = await readAdvisorAttachment(file);
    assert.ok(largestSlice <= limits.maxTextChars * 4 + 4);
    assert.ok(ref.text.length <= limits.maxTextChars);
    assert.match(ref.text, /截断/);
    assert.equal(ref.truncated,true);
    const page = await readAttachmentText(ref.id, {offset:0,limit:12});
    assert.equal(page.text,'中文中文');
    assert.equal(page.nextOffset,12);
    assert.equal(page.truncated,true);
  });
  test('rejects unsupported files before storage', async () => {
    const count = blobs.size;
    await assert.rejects(readAdvisorAttachment(new File(['binary'], 'program.exe')), /不支持/);
    await assert.rejects(readAdvisorAttachment(new File(['html'], 'unsafe.svg', {type:'image/svg+xml'})), /不支持/);
    assert.equal(blobs.size,count);
  });
  test('storage failure reports local persistence failure without returning reference', async () => {
    configureAttachmentStore({put:async()=>{throw Error('quota');},get:async()=>null,delete:async()=>{}});
    await assert.rejects(readAdvisorAttachment(new File(['hello'],'quota.txt')), /本地保存失败/);
    configureAttachmentStore({ put: async (id, blob) => blobs.set(id, blob), get: async id => blobs.get(id), delete: async id => blobs.delete(id) });
  });
}


test('UTF-8 paging makes progress even when the requested byte limit splits a character', async () => {
  if(!module) return;
  const blobs=new Map();
  module.configureAttachmentStore({put:async(id,blob)=>blobs.set(id,blob),get:async id=>blobs.get(id),delete:async id=>blobs.delete(id)});
  const ref=await module.readAdvisorAttachment(new File(['中文'],'unicode.txt'));
  const first=await module.readAttachmentText(ref.id,{limit:1});
  assert.equal(first.text,'中');
  assert.equal(first.nextOffset,3);
  const next=await module.readAttachmentText(ref.id,{offset:first.nextOffset,limit:3});
  assert.equal(next.text,'文');
  assert.equal(next.truncated,false);
});
test('500 MB text is accepted with a warning while inspecting only its initial bounded slice', async () => {
  if(!module) return;
  const blobs=new Map();
  module.configureAttachmentStore({put:async(id,blob)=>blobs.set(id,blob),get:async id=>blobs.get(id),delete:async id=>blobs.delete(id)});
  let inspected=0;
  const file={name:'large.csv',size:500*1024*1024,type:'text/csv',slice(start,end){inspected=end-start;return new Blob(['a,b\n'.repeat(21000)]).slice(start,end);}};
  const ref=await module.readAdvisorAttachment(file);
  assert.match(ref.warning,/100 MB/);
  assert.equal(ref.size,500*1024*1024);
  assert.ok(inspected<=80004);
  assert.equal(ref.truncated,true);
  assert.match(ref.text,/未读取全文/);
});

test('browser compresses image and persists original Blob across page reload', async () => {
  const {createServer}=await import('node:http');
  const {readFile}=await import('node:fs/promises');
  const {startChrome}=await import('./helpers/chrome-browser.mjs');
  const server=createServer(async(req,res)=>{
    if(req.url==='/'){res.end('<!doctype html><meta charset="utf-8">');return;}
    if(req.url!=='/attachments.mjs'){res.writeHead(404).end();return;}
    res.setHeader('Content-Type','text/javascript');
    res.end(await readFile(new URL('../modules/ai-advisor-attachments.mjs',import.meta.url)));
  });
  let browser;
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const origin='http://127.0.0.1:'+server.address().port;
    browser=await startChrome();
    await browser.call('Network.setBlockedURLs',{urls:[]});
    await browser.call('Page.navigate',{url:origin});
    await browser.waitFor('document.readyState==="complete"');
    const result=await browser.run(`(async()=>{
      const api=await import('/attachments.mjs');
      const canvas=document.createElement('canvas');canvas.width=2400;canvas.height=1200;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#2468ad';ctx.fillRect(0,0,2400,1200);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      const ref=await api.readAdvisorAttachment(new File([blob],'test.png',{type:'image/png'}));
      const image=await createImageBitmap(await (await fetch(ref.imageDataUrl)).blob());
      return {id:ref.id,mediaType:ref.mediaType,width:image.width,height:image.height,previewBytes:(await (await fetch(ref.imageDataUrl)).blob()).size,originalBytes:blob.size,hasBlobField:Object.values(ref).some(value=>value instanceof Blob),storageBytes:localStorage.length};
    })()`);
    assert.equal(result.mediaType,'image');
    assert.equal(result.width,1600);assert.equal(result.height,800);
    assert.ok(result.previewBytes<=512*1024);
    assert.equal(result.hasBlobField,false);assert.equal(result.storageBytes,0);
    await browser.call('Page.navigate',{url:origin});
    await browser.waitFor('document.readyState==="complete"');
    const restored=await browser.run(`(async()=>{const api=await import('/attachments.mjs');const blob=await api.getAttachmentBlob(${JSON.stringify(result.id)});const preview=await api.getAttachmentPreview(${JSON.stringify(result.id)});const again=await api.getAttachmentPreview(${JSON.stringify(result.id)},{name:"test.png"});const count=await new Promise((resolve,reject)=>{const request=indexedDB.open("mindstellar-advisor-attachments",1);request.onsuccess=()=>{const db=request.result;const countRequest=db.transaction("blobs").objectStore("blobs").count();countRequest.onsuccess=()=>{resolve(countRequest.result);db.close();};countRequest.onerror=()=>reject(countRequest.error);};});const data={size:blob.size,type:blob.type,preview:preview.imageDataUrl,again:again.imageDataUrl,count,previewId:preview.id};await api.deleteAdvisorAttachment(${JSON.stringify(result.id)});return {...data,deleted:await api.getAttachmentBlob(${JSON.stringify(result.id)})===null};})()`);
    assert.equal(restored.count,1);assert.equal(restored.previewId,result.id);assert.match(restored.preview,/^data:image\/jpeg;base64,/);assert.equal(restored.preview,restored.again);assert.equal(restored.size,result.originalBytes);assert.equal(restored.type,'image/png');assert.equal(restored.deleted,true);
  } finally { await browser?.close(); await new Promise(resolve=>server.close(resolve)); }
});


