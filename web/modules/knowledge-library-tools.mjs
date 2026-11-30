import {libraryCapabilityAllowed} from './advisor-module-policy.mjs';
const str={type:'string'},integer={type:'integer',minimum:0};
const tool=(name,description,properties,required=[])=>({type:'function',function:{name,description,parameters:{type:'object',properties,required,additionalProperties:false}}});
export const KNOWLEDGE_TOOLS=[
 tool('library_search','检索知识库相关片段；本地向量与关键词混合检索，返回有限正文及版本。',{query:str,docIds:{type:'array',items:str}},['query']),
 tool('library_list','列出知识库文件或回收站，不读取全文。',{deleted:{type:'boolean'}}),
 tool('library_read','分块读取文件正文和版本，修改前先读取。',{id:str,offset:integer,limit:integer},['id']),
 tool('library_create','在知识库直接创建笔记文件；不自动写入外部磁盘。',{name:str,text:str},['name','text']),
 tool('library_update','按已读取revision生成待审阅的修改建议；支持全文、名称或精确替换。用户查看差异并应用到草稿后，需自行保存。',{id:str,revision:integer,name:str,text:str,find:str,replace:str,replaceAll:{type:'boolean'}},['id','revision']),
 tool('library_delete','把文件移入知识库回收站，不删除磁盘原件。',{id:str,revision:integer},['id','revision']),
 tool('library_restore','从知识库回收站恢复文件。',{id:str,revision:integer},['id','revision']),
 tool('library_annotate','在指定页和选段添加红笔批注，保留原文。',{id:str,revision:integer,page:{type:'integer',minimum:1},quote:str,comment:str},['id','revision','comment']),
 tool('library_format','生成待审阅的笔记格式建议；quote可限定段落。应用只进入草稿，用户保存后生效。',{id:str,revision:integer,fontFamily:{type:'string',enum:['default','serif','mono']},fontSize:{type:'number',minimum:12,maximum:36},align:{type:'string',enum:['left','center','right','justify']},lineHeight:{type:'number',minimum:1.2,maximum:2.5},bold:{type:'boolean'},italic:{type:'boolean'},quote:str},['id','revision']),
 tool('library_import','按用户指令下载公开文档或网页到知识库；仅http(s)，不使用登录凭据。',{url:str},['url'])
];
export function knowledgeAgentEnabled(state){const p=state?.settings?.plugins,c=state?.aiAdvisor?.config;return p?.['knowledge-base']?.status==='installed'&&p['knowledge-base'].enabled===true&&p?.['ai-advisor']?.status==='installed'&&p['ai-advisor'].enabled===true&&c?.permissions?.plugins!==false;}
export async function buildKnowledgeContext(library,query,references=[],{signal,maxChars=8000}={}){
 const check=()=>{if(signal?.aborted)throw new DOMException('Cancelled','AbortError');};check();let remaining=Math.min(8000,maxChars);const result=[],append=row=>{if(!row?.text||remaining<=0||result.length>=6)return;const text=row.text.slice(0,remaining);result.push({...row,text});remaining-=text.length;};
 const chosen=references.filter(r=>r.kind==='knowledge-document'||r.kind==='knowledge-quote');
 for(const ref of chosen.filter(r=>r.kind==='knowledge-quote')){await library.get(ref.docId);check();append({...ref.snapshot,docId:ref.docId,explicit:true});}
 const docIds=[...new Set(chosen.map(r=>r.docId))];
 if(remaining>0){const hits=await library.search(query,{...(docIds.length?{docIds}:{}),maxChars:remaining,maxChunks:6-result.length,signal});check();for(const hit of hits)append(hit);
  if(!hits.length)for(const id of docIds){if(!remaining||result.some(r=>r.docId===id))continue;try{const r=await library.read(id,{limit:Math.min(2000,remaining),signal});check();append({docId:id,name:r.name,text:r.text,page:1,revision:r.revision,location:'文档开头（未命中查询，按明确引用读取）',explicit:true});}catch(error){check();if(error.name==='AbortError')throw error;}}
 }
 return result;
}
export function publicDocumentFile(result){
 if(typeof result?.base64!=='string'||result.base64.length>28*1024*1024||typeof result.name!=='string')throw Error('在线文件数据无效，请重试。');
 return new File([Uint8Array.from(atob(result.base64),c=>c.charCodeAt(0))],result.name,{type:result.mimeType||'application/octet-stream'});
}
export async function executeKnowledgeTool(name,args,{library,getState,transport,signal,autonomous=false}={}){
 const check=()=>{if(signal?.aborted)throw new DOMException('Cancelled','AbortError');if(!knowledgeAgentEnabled(getState())||!libraryCapabilityAllowed(getState()?.aiAdvisor?.config,name,{autonomous}))throw Error('此知识库操作的权限已关闭，请在知识库设置中调整权限后重试。');};check();
 const definition=KNOWLEDGE_TOOLS.find(t=>t.function.name===name)?.function.parameters;if(!definition||!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!Object.hasOwn(definition.properties,k))||definition.required.some(k=>!Object.hasOwn(args,k)))throw Error('知识库操作参数无效，请重新读取后重试。');
 for(const [key,value]of Object.entries(args)){const schema=definition.properties[key];if(schema.type==='integer'?!Number.isSafeInteger(value)||value<schema.minimum:schema.type==='array'?!Array.isArray(value)||value.length>20||value.some(x=>typeof x!=='string'):typeof value!==schema.type)throw Error('知识库操作参数无效。');}
 const {id,revision,...change}=args;let result;
 switch(name){
  case 'library_search':result={results:await library.search(args.query,{docIds:args.docIds,signal})};break;
  case 'library_list':result={documents:(await library.list(args)).slice(0,200)};break;
  case 'library_read':result=await library.read(id,{...change,signal});break;
  case 'library_create':result=await library.create(args,{guard:check});break;
  case 'library_update':result=await library.proposeUpdate(id,revision,change,{guard:check});break;
  case 'library_delete':result=await library.remove(id,revision,{guard:check});break;
  case 'library_restore':result=await library.restore(id,revision,{guard:check});break;
  case 'library_annotate':result=await library.annotate(id,revision,{...change,author:getState().aiAdvisor.config.advisorName||'AI 顾问'},{guard:check});break;
  case 'library_format':result=await library.proposeFormat(id,revision,change,{guard:check});break;
  case 'library_import':{if(typeof transport?.downloadDocument!=='function')throw Error('请使用知星本机服务载入在线资料。');const download=await transport.downloadDocument({url:args.url,signal});check();result=await library.importFile(publicDocumentFile(download),{sourceUrl:download.sourceUrl,guard:check});break;}
 }
 check();return {status:'complete',...result};
}
