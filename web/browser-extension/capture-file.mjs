// Only inspect download links after an explicit file menu invocation and read consent.
export function findDownloads(expectedPage) {
  if(location.href!==expectedPage)return {error:'网页已切换，请重新选择文件'};
  const suffix=/\.(pdf|txt|md|docx?|xlsx?|pptx?|epub|csv|json|png|jpe?g|webp|mp3|mp4|zip)$/i;
  const files=[],seen=new Set();
  if(suffix.test(location.pathname)||!/^(?:text\/html|application\/xhtml\+xml)$/i.test(document.contentType))return {files:[{href:location.href,name:document.title}]};
  for(const a of document.querySelectorAll('a[href]')){
    if(files.length>=40)break;
    let url;try{url=new URL(a.href);}catch{continue;}
    if(seen.has(url.href)||url.username||url.password||(!['https:','http:'].includes(url.protocol) && !(url.protocol==='blob:' && url.origin===location.origin)))continue;
    if(!a.hasAttribute('download')&&!suffix.test(url.pathname))continue;
    seen.add(url.href);files.push({href:url.href,name:(a.download||a.innerText||url.pathname.split('/').pop()||'下载文件').trim().slice(0,180),filename:a.download.slice(0,180)});
  }
  return {files};
}

// Also executed in the original tab so protected same-origin files use that tab's login.
export async function downloadCapture(link,expectedPage,abortSignal,chosenName) {
 try{
  const limit = 8 * 1024 * 1024;
  const url = new URL(link);
  const ownedBlob=expectedPage && url.protocol==='blob:' && url.origin===location.origin;
  if ((!['http:','https:'].includes(url.protocol)&&!ownedBlob)||url.username||url.password)throw Error('无法读取此链接，请下载文件后从知识库导入');
  if(expectedPage && (location.href!==expectedPage || url.origin!==location.origin))throw Error('网页已切换，请重新选择文件');
  const timeout=AbortSignal.timeout(45000);
  const signal=abortSignal?AbortSignal.any([timeout,abortSignal]):timeout;
  const response = await fetch(url.href,{credentials:expectedPage?'same-origin':'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal});
  if (!response.ok || !response.body) throw Error('文件下载失败，请在原网页下载后从知识库导入');
  const mime=(response.headers.get('content-type')||'application/octet-stream').split(';')[0].toLowerCase();
  if (/html|javascript/.test(mime)) throw Error('链接返回的是网页，请在文件下载链接上重试');
  if (Number(response.headers.get('content-length')) > limit) throw Error('文件超过 8 MB，请下载后从知识库导入');
  const reader=response.body.getReader(),chunks=[];
  let size=0;
  for (;;) {
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>limit){await reader.cancel();throw Error('文件超过 8 MB，请下载后从知识库导入');}
    chunks.push(value);
  }
  const sample=await new Blob(chunks).slice(0,300).text();
  if(/^\s*(<!doctype\s+html|<html\b)/i.test(sample))throw Error('文件链接返回了网页，请检查登录状态并重新下载');
  const disposition=response.headers.get('content-disposition')||'';
  const name=/filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1]||/filename="([^"]+)"/i.exec(disposition)?.[1]||chosenName||url.pathname.split('/').at(-1)||'网页文件';
  let filename=name;try{filename=decodeURIComponent(name);}catch{}
  filename=filename.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,180) || '网页文件';
  const data=await new Promise((resolve,reject)=>{
    const file=new FileReader();
    file.onload=()=>resolve(file.result.slice(file.result.indexOf(',')+1));
    file.onerror=()=>reject(Error('文件读取失败，请重新下载'));file.readAsDataURL(new Blob(chunks));
  });
  return {filename,mime,base64:data};
 }catch(error){return {error:/^[\u4e00-\u9fff]/.test(error.message)?error.message:'文件下载失败，请在原网页下载后从知识库导入'};}
}
