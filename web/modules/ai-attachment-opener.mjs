import {userFacingError} from './ai-advisor-errors.mjs';
/** User-click-only host bridge. Originals are uploaded as binary, never extracted text. */
export async function openAdvisorAttachment(reference,blob,options={}){
 const location=options.location??globalThis.location,fetcher=options.fetch??globalThis.fetch;
 const unavailable={opened:false,reason:'当前浏览器入口不能调用系统默认应用，请下载完整原文件后打开。'};
 if(!(blob instanceof Blob))return {opened:false,reason:'原附件已不可用，请重新添加文件。'};
 if(location?.protocol!=='http:'||location.hostname!=='127.0.0.1'||typeof fetcher!=='function')return unavailable;
 try{
  const signal=options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(60000)]):AbortSignal.timeout(60000);
  const status=await fetcher('/api/runtime',{credentials:'same-origin',signal});if(!status.ok)return unavailable;
  const runtime=await status.json();if(runtime.personalBackend!==true||runtime.capabilities?.openAttachment!==true)return unavailable;
  const response=await fetcher('/api/attachments/open',{method:'POST',credentials:'same-origin',signal,headers:{'Content-Type':'application/octet-stream','X-MindStellar-CSRF':runtime.csrfToken,'X-MindStellar-Filename':encodeURIComponent(reference.name||'附件'),'X-MindStellar-File-Size':String(blob.size)},body:blob});
  const result=await response.json();if(!response.ok||result.ok!==true)return {opened:false,reason:userFacingError({code:result.error},'系统未能打开文件，请下载完整原文件后打开。')};
  return result.data?.opened===true?result.data:unavailable;
 }catch(error){return {opened:false,reason:userFacingError(error,'系统未能打开文件，请下载完整原文件后打开。')};}
}
