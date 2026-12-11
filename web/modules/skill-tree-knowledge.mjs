import {experienceIcon} from './experience-ui.mjs';
export async function getSkillKnowledgeWorkspace(){
 if(window.MindStellarExperience?.plugins)return window.MindStellarExperience.plugins.knowledgeWorkspace();
 const frame=document.getElementById('knowledge-workspace-frame');if(!frame)throw Error('知识库暂时不可用，请重新打开后重试。');
 if(!frame.getAttribute('src'))frame.src='knowledge-base.html?embedded=1';
 const start=Date.now();while(!frame.contentWindow?.knowledgeWorkspace){if(Date.now()-start>20000)throw Error('知识库加载超时，请重试。');await new Promise(resolve=>setTimeout(resolve,50));}
 const ws=frame.contentWindow.knowledgeWorkspace;await ws.ready;return ws;
}
export function createSkillTreeKnowledgeAdapter({source,skillTree,workspace=getSkillKnowledgeWorkspace,isEnabled}={}){
 const service=skillTree.service,pending=new Map(),creating=new Map();
 const enabled=isEnabled||(()=>{const p=source.getState().settings?.plugins?.['knowledge-base'];return p?.status==='installed'&&!!p.enabled;});
 const disabledReason=()=> '请先安装并启用知识库。';
 const check=(nodeId,revision)=>{if(!enabled())throw Error(disabledReason());const s=service.readSnapshot();if(!s.enabled)throw Error('请先启用技能树。');const node=s.data.nodes.find(n=>n.id===nodeId);if(!node||node.archived)throw Error('能力已归档或不存在，请重新选择。');if(revision!==undefined&&s.revision!==revision)throw Error('技能数据已更新，请重试关联。');return s;};
 async function link(nodeId,ref,revision){check(nodeId,revision);await service.atomicCommand({type:'reference.add',nodeId,reference:ref},revision,'user',()=>{},()=>{if(!enabled())throw Error(disabledReason());});return ref;}
 async function selectExisting({nodeId}){const s=check(nodeId),ws=await workspace();check(nodeId,s.revision);const id=await ws.chooseSkillDocument();if(!id)return;check(nodeId,s.revision);await ws.ensureSkillDocument?.(id);check(nodeId,s.revision);const result=await link(nodeId,await ws.library.reference(id),s.revision);pending.delete(nodeId);return result;}
 function createAndLink(options){const nodeId=options.nodeId;if(creating.has(nodeId))return creating.get(nodeId);const operation=performCreateAndLink(options);creating.set(nodeId,operation);operation.then(()=>creating.delete(nodeId),()=>creating.delete(nodeId));return operation;}
 async function performCreateAndLink({nodeId}){
  const s=check(nodeId),ws=await workspace();check(nodeId,s.revision);
  let row=pending.get(nodeId);if(!row){try{const doc=await ws.createSkillDocument();if(!doc)return;row={id:doc.id};pending.set(nodeId,row);}catch(error){if(error.documentId){pending.set(nodeId,{id:error.documentId,recoveryRequiresCurrentPage:!!error.recoveryRequiresCurrentPage});const failure=Error(error.recoveryRequiresCurrentPage?'资料尚未保存，请保持此页面打开，恢复存储空间后重试“新建资料并关联”。':'资料已保留，创建未完成。请用“选择已有资料”选择该资料恢复关联；新建会创建另一份资料。');failure.documentId=error.documentId;failure.cause=error;throw failure;}throw error;}}
  try{if(ws.ensureSkillDocument){await ws.ensureSkillDocument(row.id);row.recoveryRequiresCurrentPage=false;}check(nodeId,s.revision);row.reference??=await ws.library.reference(row.id);const result=await link(nodeId,row.reference,s.revision);pending.delete(nodeId);return result;}
  catch(error){const failure=Error(row.recoveryRequiresCurrentPage?'资料尚未保存，请保持此页面打开，恢复存储空间后重试“新建资料并关联”。':'资料已保留，关联未完成。请用“选择已有资料”选择该资料恢复关联；新建会创建另一份资料。');failure.cause=error;failure.documentId=row.id;throw failure;}
 }
 async function removeReference({nodeId,referenceId}){const s=check(nodeId);return service.atomicCommand({type:'reference.remove',nodeId,referenceId},s.revision,'user',()=>{},()=>{if(!enabled())throw Error(disabledReason());});}
 async function listReferences({nodeId}){const s=check(nodeId),refs=s.data.nodes.find(n=>n.id===nodeId).references||[];if(!refs.length)return [];const ws=await workspace();return Promise.all(refs.map(async ref=>{try{const d=await ws.library.get(ref.documentId);return {...ref,name:d.name,invalid:false};}catch{return {...ref,name:ref.title||ref.label||'资料',invalid:true};}}));}
 async function resolveEvidence(ref){if(!enabled())throw Error(disabledReason());if(ref.kind==='knowledge-quote'&&ref.snapshot)return structuredClone(ref.snapshot);const ws=await workspace();if(!enabled())throw Error(disabledReason());const id=ref.docId||ref.documentId;const d=await ws.library.get(id),parts=[];if(!enabled())throw Error(disabledReason());let offset=0,result;do{result=await ws.library.read(id,{offset,limit:24000});if(!enabled())throw Error(disabledReason());if(result.revision!==d.revision)throw Error('资料已变化，请重新提交。');parts.push(result.text);offset=result.nextOffset;}while(result.truncated);return {docId:id,name:d.name,revision:d.revision||1,text:parts.join(''),location:ws.fileTree?.getPath(id)||d.name};}
 async function openReference({nodeId,documentId}){
  check(nodeId);
  const ws=await workspace();
  check(nodeId);
  await ws.library.get(documentId);
  check(nodeId);
  await ws.select(documentId);
  check(nodeId);
  globalThis.switchPage?.('knowledge-base');
 }
 async function renderReferences(host,{nodeId}){
  const token={};host.__skillKnowledgeRender=token;
  let rows;
  try{rows=await listReferences({nodeId});}
  catch{if(host.isConnected&&host.__skillKnowledgeRender===token)host.textContent=enabled()?'资料暂不可用，请重试。':disabledReason();return;}
  if(!host.isConnected||host.__skillKnowledgeRender!==token||!enabled())return;
  host.replaceChildren();
  for(const row of rows){
   const line=host.ownerDocument.createElement('div');
   const label=host.ownerDocument.createElement('button');
   label.type='button';label.disabled=row.invalid;
   label.textContent=row.name+(row.invalid?' · 资料已失效':'');
   label.title='打开资料';label.setAttribute('aria-label','打开资料：'+row.name);
   label.onclick=()=>openReference({nodeId,documentId:row.documentId}).catch(()=>source.toast?.('打开失败，请确认资料仍可用后重试。'));
   const remove=host.ownerDocument.createElement('button');
   remove.type='button';remove.title='移除关联';remove.setAttribute('aria-label','移除关联');remove.innerHTML=experienceIcon('close');
   remove.onclick=()=>removeReference({nodeId,referenceId:row.id}).then(()=>renderReferences(host,{nodeId})).catch(()=>source.toast?.('移除失败，请重试。'));
   line.append(label,remove);host.append(line);
  }
 }

 return {isEnabled:enabled,disabledReason,subscribe:fn=>source.subscribe?.(fn)||service.subscribe(fn),selectExisting,createAndLink,removeReference,listReferences,resolveEvidence,openReference,renderReferences};
}
