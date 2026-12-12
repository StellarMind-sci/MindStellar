import {normalizeGitHubProject} from '../modules/github-projects.mjs';
async function request(path,{fetchImpl=globalThis.fetch,raw=false,signal}={}){
 try{
  signal?.throwIfAborted();
  const r=await fetchImpl('https://api.github.com'+path,{redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000),headers:{Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json','User-Agent':'MindStellar'}});
  if(!r.ok)throw Error('request');
  const reader=r.body.getReader();let size=0;const chunks=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>512000)throw Error('large');chunks.push(value);}}finally{await reader.cancel();}
  signal?.throwIfAborted();const content=Buffer.concat(chunks).toString('utf8');return raw?content:JSON.parse(content);
 }catch(e){if(signal?.aborted)throw signal.reason;if(e.name==='AbortError')throw e;throw Error('GitHub 暂时无法访问，请稍后重试');}
}
export async function searchGitHubProjects(query,options={}){const q=String(query||'').trim();if(!q||q.length>200)throw Error('请输入 1–200 个字符搜索项目');const result=await request('/search/repositories?per_page=20&q='+encodeURIComponent(q+' is:public'),options);return {items:(result.items||[]).filter(r=>r.private!==true).map(normalizeGitHubProject)};}
export async function readGitHubProject(fullName,options={}){
 const p=normalizeGitHubProject({fullName}),{path,offset=0,limit=24000}=options;
 if(path!==undefined&&path!==''&&(typeof path!=='string'||path.length>1024||path.includes('\\')||path.includes(':')||path.startsWith('/')||path.split('/').some(s=>s==='..'||s==='.'||!s)))throw Error('请输入仓库内的文件或目录路径');
 if(!Number.isInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1||limit>24000)throw Error('读取范围无效');
 const result=await request('/repos/'+p.fullName,options);if(result.private)throw Error('仅支持公开项目');
 const metadata={...normalizeGitHubProject(result),untrustedContent:true,...(path!==undefined?{sourceUrl:p.url+'/tree/'+encodeURIComponent(result.default_branch||'HEAD')+'/'+path.split('/').map(encodeURIComponent).join('/')}:{})};let content;
 if(path!==undefined){const item=await request('/repos/'+p.fullName+'/contents/'+path.split('/').map(encodeURIComponent).join('/'),options);
  if(Array.isArray(item))return {...metadata,path,type:'directory',entries:item.slice(offset,offset+200).map(r=>({name:String(r.name),path:String(r.path),type:r.type})),totalEntries:item.length,truncated:offset+200<item.length,nextOffset:offset+200<item.length?offset+200:null};
  if(item.type!=='file'||item.encoding!=='base64'||typeof item.content!=='string')throw Error('该文件暂不支持读取，请选择文本文件');
  const bytes=Buffer.from(item.content,'base64');if(bytes.includes(0))throw Error('请选择文本文件');try{content=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('请选择 UTF-8 文本文件');}
 }else{try{content=await request('/repos/'+p.fullName+'/readme',{...options,raw:true});}catch(e){if(options.signal?.aborted||e.name==='AbortError')throw e;return {...metadata,readme:'',readmeUnavailable:true,truncated:false,nextOffset:null,totalChars:0};}}
 const text=content.slice(offset,offset+limit),truncated=offset+limit<content.length;
 return {...metadata,path:path??'README',type:'file',content:text,...(path===undefined?{readme:text,readmeUnavailable:false}:{}),offset,totalChars:content.length,truncated,nextOffset:truncated?offset+limit:null};
}
