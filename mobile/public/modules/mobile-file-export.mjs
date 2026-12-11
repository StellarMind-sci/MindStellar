import {blobAsBase64} from './timetable-share.mjs';

export function nativeFileStorage(){
  if(globalThis.__mindstellarNativeStorage?.mode==='sqlite')return globalThis.__mindstellarNativeStorage;
  try{if(globalThis.parent!==globalThis&&parent.__mindstellarNativeStorage?.mode==='sqlite')return parent.__mindstellarNativeStorage;}catch{}
  return null;
}

/** Keep browser preview useful while routing Android exports through its share sheet. */
export async function exportMobileFile(blob,name){
  const storage=nativeFileStorage();
  if(storage){
    try{
      const extension=String(name).split('.').pop().toLowerCase();
      const fallback={md:'text/markdown',txt:'text/plain',json:'application/json',pdf:'application/pdf',epub:'application/epub+zip',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',csv:'text/csv',html:'text/html'};
      const type=blob.type.split(';')[0]||fallback[extension];
      await storage.shareTimetableFile({name,type,data:await blobAsBase64(blob)});
      return '已打开系统分享，请在目标应用中确认保存。';
    }catch(error){
      if(error?.name==='AbortError'||/cancel|取消/i.test(error?.message||''))return '已取消导出。';
      throw new Error('导出未完成，请检查可用空间并重试。');
    }
  }
  const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  return '已请求下载，请确认文件已保存。';
}
