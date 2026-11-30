import {knowledgeSections} from './knowledge-formats.mjs';
let runtime;
async function documentRuntime(){
 if(globalThis.MindStellarKnowledgeDocuments)return globalThis.MindStellarKnowledgeDocuments;
 if(typeof document==='undefined'){const nodeParser='./ai-advisor-document-parser.mjs';const {parseAdvisorDocument}=await import(nodeParser);return {parse:parseAdvisorDocument};}
 runtime??=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='scripts/knowledge-document-runtime.js';script.onload=()=>globalThis.MindStellarKnowledgeDocuments?resolve(globalThis.MindStellarKnowledgeDocuments):reject(Error('文档解析器未能启动。'));script.onerror=()=>reject(Error('文档解析器加载失败，请刷新后重试。'));document.head.append(script);}).catch(error=>{runtime=null;throw error;});return runtime;
}
export async function extractKnowledgePages(d,{signal}={}){
 const check=()=>{if(signal?.aborted)throw new DOMException('Cancelled','AbortError');};check();
 if(d.type==='note'){
  const text=String(d.text||'').replace(/data:(?:image|audio|video)\/[\w.+-]+;base64,[A-Za-z0-9+/=]+/gi,'[媒体]').replace(/\{\{media:[^}]+\}\}/g,'[媒体]');
  return knowledgeSections({...d,text}).items.map((p,i)=>({text:p.body,title:p.title,page:i+1}));
 }
 if(d.type==='epub'){if(!globalThis.MindStellarKnowledgeFormats){if(typeof document==='undefined')throw Error('EPUB 索引需要浏览器解析器。');await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='scripts/knowledge-formats-runtime.js';script.onload=resolve;script.onerror=()=>reject(Error('EPUB 解析器加载失败，请刷新重试。'));document.head.append(script);});}const book=await globalThis.MindStellarKnowledgeFormats.parseEPUB(d.file);check();return book.chapters.map(c=>({page:c.page,title:c.title,text:c.text}));}
 if(!d.file)throw Error('原文件不可用，请重新打开。');const ext=d.name.split('.').pop().toLowerCase();if(!['pdf','docx','xlsx','pptx'].includes(ext))throw Error('此文件暂未建立正文索引，可引用文件名或等待文档引擎插件。');
 const parser=await documentRuntime();check();const text=await parser.parse(d.file,ext);check();
 if(ext==='pdf'){const pages=[];for(const match of text.matchAll(/\[第 (\d+) 页\]\n([\s\S]*?)(?=\n\n\[第 \d+ 页\]|$)/g))pages.push({page:Number(match[1]),text:match[2]});return pages.length?pages:[{page:1,text}];}
 return [{page:1,text}];
}
