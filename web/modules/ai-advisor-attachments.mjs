// Originals live in IndexedDB; references may safely be persisted with advisor state.
export const ATTACHMENT_LIMITS = Object.freeze({maxFiles:10,maxFileBytes:500*1024*1024,maxTotalBytes:5000*1024*1024,maxTextChars:20000,warningBytes:100*1024*1024,maxImageBytes:512*1024,maxImageDimension:1600});
let injectedStore;
let databasePromise;
export function configureAttachmentStore(store) { injectedStore = store; }
async function database() {
  if (!globalThis.indexedDB) throw new Error('浏览器不支持附件本地存储');
  if (!databasePromise) databasePromise = new Promise((resolve,reject) => {
    const request = indexedDB.open('mindstellar-advisor-attachments',1);
    request.onupgradeneeded = () => request.result.createObjectStore('blobs');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { databasePromise=undefined; reject(request.error); };
    request.onblocked = () => { databasePromise=undefined; reject(new Error('附件数据库被其他页面占用')); };
  });
  return databasePromise;
}
async function storeOperation(action,id,blob) {
  if (injectedStore) return injectedStore[action](id,blob);
  const db=await database();
  return new Promise((resolve,reject) => {
    const transaction=db.transaction('blobs',action==='get'?'readonly':'readwrite');
    const store=transaction.objectStore('blobs');
    const request=action==='put'?store.put(blob,id):store[action](id);
    let result;
    request.onsuccess=()=>{result=request.result;};
    transaction.oncomplete=()=>resolve(result);
    transaction.onerror=()=>reject(transaction.error || request.error);
    transaction.onabort=()=>reject(transaction.error || new Error('附件存储事务中断'));
  });
}
export function validateAttachmentBatch(refs) {
  if (!Array.isArray(refs)) throw new Error('附件列表无效');
  if(refs.length>ATTACHMENT_LIMITS.maxFiles) throw new Error('最多添加 10 个附件');
  let total=0;
  for(const ref of refs) {
    if(!Number.isFinite(ref.size)||ref.size<0) throw new Error('附件大小无效');
    if(ref.size>ATTACHMENT_LIMITS.maxFileBytes) throw new Error('单个附件不能超过 500 MB');
    total+=ref.size;
  }
  if(total>ATTACHMENT_LIMITS.maxTotalBytes) throw new Error('附件总大小不能超过 5000 MB');
  return true;
}
export function getAttachmentFormat(file) {
  const extension=String(file.name||'').split('.').pop().toLowerCase();
  if(['txt','md','markdown','json','jsonl','csv','tsv','log','xml','html','htm','css','scss','js','mjs','cjs','jsx','ts','tsx','py','java','c','h','cpp','hpp','cs','go','rs','rb','php','swift','kt','kts','sql','sh','bash','ps1','bat','cmd','yaml','yml','toml','ini','cfg','conf','tex','rst','r','vue','svelte','ipynb'].includes(extension)) return 'text';
  if(['docx','xlsx','pptx','pdf'].includes(extension)) return extension;
  if(['doc','xls','ppt'].includes(extension)) throw new Error('旧版二进制 Office 文件请先转换为 docx、xlsx 或 pptx');
  if(['jpg','jpeg','png','webp','gif'].includes(extension)) return 'image';
  throw new Error('不支持此附件格式；支持 Word docx、Excel xlsx、PowerPoint pptx、PDF、文本/代码和常见图片');
}
export async function getAttachmentBlob(id) { return (await storeOperation('get',id)) || null; }
export async function saveAdvisorFile(blob,{name,mimeType}={}) { const id=globalThis.crypto.randomUUID(); const file=new File([blob],name||'文件',{type:mimeType||blob.type}); validateAttachmentBatch([file]); await storeOperation('put',id,file); return {kind:'file',id,localId:id,name:file.name,mimeType:file.type,size:file.size}; }
export async function deleteAdvisorAttachment(id) { await storeOperation('delete',id); await storeOperation('delete',id+':parsed'); }
// Offset and limit are UTF-8 byte positions, allowing bounded reads of large files.
export async function readAttachmentText(id,{offset=0,limit=80000}={}) {
  let blob=await storeOperation('get',id+':parsed');
  if(!blob){
    blob=await getAttachmentBlob(id);
    if(blob?.name){const format=getAttachmentFormat(blob);if(['docx','xlsx','pptx','pdf'].includes(format)){const {parseAdvisorDocument}=await import('./ai-advisor-document-parser.mjs');blob=new Blob([await parseAdvisorDocument(blob,format)],{type:'text/plain;charset=utf-8'});await storeOperation('put',id+':parsed',blob);}else if(format==='image')throw new Error('图片不支持文本读取，请使用图片预览');}
  }
  if(!blob) throw new Error('附件原件不存在，请重新添加');
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1) throw new Error('附件读取范围无效');
  const end=Math.min(blob.size,offset+Math.min(limit,80004));
  if(offset>=blob.size) return {text:'',nextOffset:blob.size,totalBytes:blob.size,truncated:false};
  let bytes=new Uint8Array(await blob.slice(offset,end).arrayBuffer());
  // Leave an incomplete trailing code point for the next chunk.
  let length=bytes.length;
  if(end<blob.size) {
    let start=length-1;
    while(start>=0&&(bytes[start]&0xc0)===0x80) start--;
    if(start>=0) { const b=bytes[start]; const needed=b>=0xf0?4:b>=0xe0?3:b>=0xc0?2:1; if(length-start<needed) length=start; }
  }
  if(length===0 && bytes.length) {
    const first=bytes[0];
    const width=first>=0xf0?4:first>=0xe0?3:first>=0xc0?2:1;
    bytes=new Uint8Array(await blob.slice(offset,Math.min(blob.size,offset+width)).arrayBuffer());
    length=bytes.length;
  }
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,length));
  return {text,nextOffset:offset+length,totalBytes:blob.size,truncated:offset+length<blob.size};
}
async function imagePreview(file) {
  if(!globalThis.document) throw new Error('图片处理需要浏览器环境');
  const url=URL.createObjectURL(file);
  let source;
  try {
    source=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('无法读取图片'));img.src=url;});
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,ATTACHMENT_LIMITS.maxImageDimension/Math.max(source.naturalWidth,source.naturalHeight));
    canvas.width=Math.max(1,Math.round(source.naturalWidth*scale));canvas.height=Math.max(1,Math.round(source.naturalHeight*scale));
    const context=canvas.getContext('2d');
    if(!context) throw new Error('无法处理图片预览');
    context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(source,0,0,canvas.width,canvas.height);
    let quality=.85;
    for(let attempt=0;attempt<12;attempt++) {
      const data=canvas.toDataURL('image/jpeg',quality);
      if(Math.ceil((data.length-data.indexOf(',')-1)*3/4)<=ATTACHMENT_LIMITS.maxImageBytes) return data;
      if(quality>.4) quality-=.15;
      else { const resized=document.createElement('canvas');resized.width=Math.max(1,Math.floor(canvas.width*.75));resized.height=Math.max(1,Math.floor(canvas.height*.75));resized.getContext('2d').drawImage(canvas,0,0,resized.width,resized.height);canvas.width=resized.width;canvas.height=resized.height;context.drawImage(resized,0,0); }
    }
    throw new Error('图片预览压缩失败，请选择其他图片');
  } finally { URL.revokeObjectURL(url); }
}
export async function readAdvisorAttachment(file) {
  validateAttachmentBatch([file]);
  const mediaType=getAttachmentFormat(file);
  const id=globalThis.crypto.randomUUID();
  const ref={kind:'file',id,localId:id,name:String(file.name||'附件'),label:String(file.name||'附件'),size:file.size,mimeType:String(file.type||'application/octet-stream'),mediaType,text:'',truncated:false};
  if(file.size>ATTACHMENT_LIMITS.warningBytes) ref.warning='附件超过 100 MB，体积太大可能降低 AI 性能。';
  if(mediaType==='text') {
    const end=Math.min(file.size,ATTACHMENT_LIMITS.maxTextChars*4+4);
    const bytes=await file.slice(0,end).arrayBuffer();
    let text;
    try { text=new TextDecoder('utf-8',{fatal:true}).decode(bytes,{stream:end<file.size}); }
    catch { throw new Error('文本附件必须使用 UTF-8 编码'); }
    ref.truncated=end<file.size||text.length>ATTACHMENT_LIMITS.maxTextChars;
    const marker='\n[附件内容已截断，仅提供开头片段；未读取全文]';
    ref.text=ref.truncated?text.slice(0,ATTACHMENT_LIMITS.maxTextChars-marker.length)+marker:text;
  } else if(mediaType!=='image') {
    const {parseAdvisorDocument}=await import('./ai-advisor-document-parser.mjs');
    const text=await parseAdvisorDocument(file,mediaType);
    ref.documentFormat=mediaType;ref.mediaType='text';ref.truncated=text.length>ATTACHMENT_LIMITS.maxTextChars;
    ref.text=ref.truncated?text.slice(0,ATTACHMENT_LIMITS.maxTextChars-40)+'\n[附件内容已截断；使用读取工具分段读取全文]':text;
    ref.parsedTextBytes=new TextEncoder().encode(text).length;
    await storeOperation('put',id+':parsed',new Blob([text],{type:'text/plain;charset=utf-8'}));
  } else { ref.imageDataUrl=await imagePreview(file);ref.thumbnail=ref.imageDataUrl;ref.text='[图片附件：提供压缩预览，原件保存在本地]'; }
  try { await storeOperation('put',id,file); }
  catch(error) { await storeOperation('delete',id+':parsed').catch(()=>{}); throw new Error('附件本地保存失败，请检查浏览器可用存储空间后重试。',{cause:error}); }
  return ref;
}


// Rebuild transient model/UI previews from the local original without creating records.
export async function getAttachmentPreview(id,{name}={}) {
  const blob=await getAttachmentBlob(id);
  if(!blob) throw new Error('附件原件不存在，请重新添加');
  const filename=String(name||blob.name||'');
  const mediaType=/^image\/(jpeg|png|webp|gif)$/i.test(blob.type||'')?'image':getAttachmentFormat({name:filename});
  const result={id,localId:id,mediaType:mediaType==='image'?'image':'text',size:blob.size,mimeType:String(blob.type||'application/octet-stream'),truncated:false};
  if(mediaType==='image') {
    result.imageDataUrl=await imagePreview(blob);
    result.thumbnail=result.imageDataUrl;
    result.text='[图片附件：提供压缩预览，原件保存在本地]';
  } else {
    const page=await readAttachmentText(id,{limit:80004});
    result.truncated=page.truncated||page.text.length>ATTACHMENT_LIMITS.maxTextChars;
    const marker='\n[附件内容已截断，仅提供开头片段；未读取全文]';
    result.text=result.truncated?page.text.slice(0,ATTACHMENT_LIMITS.maxTextChars-marker.length)+marker:page.text;
  }
  return result;
}
