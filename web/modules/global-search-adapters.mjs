import {listRecords,getRecord} from './knowledge-workspace-store.mjs';
import {extractKnowledgePages} from './knowledge-extract.mjs';
const list=value=>Array.isArray(value)?value:[];
const text=(...values)=>values.filter(value=>typeof value==='string').join('\n');
const stamp=row=>row.updatedAt||row.editedAt||row.createdAt||row.startAt||row.modified||'';
export const SEARCH_KINDS={function:'功能',setting:'设置',task:'任务',log:'学习日志',plan:'时间表','time-card':'时间卡',report:'报告',plugin:'插件管理',conversation:'Agent 会话',message:'Agent 消息','knowledge-document':'知识库','skill-node':'技能树'};
const pluginNames={'ai-advisor':'AI 顾问','knowledge-base':'知识库','skill-tree':'技能树'};
const pages=[['timetable','时间表'],['learning-clock','学习钟'],['report','报告'],['settings','设置'],['health','作息'],['events','事务'],['reminders','提醒'],['ai-advisor','AI 顾问','ai-advisor'],['knowledge-base','知识库','knowledge-base'],['tree','技能树','skill-tree']];
const sections=[['pages','页面设置'],['appearance','外观 字体 主题'],['plugins','插件管理'],['advisor','AI 顾问设置','ai-advisor'],['knowledge','知识库设置','knowledge-base'],['skills','技能树设置','skill-tree'],['data','数据管理 备份 恢复'],['other','其他设置']];
export function pluginSearchAllowed(state,id){const p=state.settings?.plugins?.[id];return p?.status==='installed'&&p.enabled===true&&p.localAccess!==false&&p.permissions?.local!==false;}
function record(kind,row,title,body='',extra={}){return {kind,id:String(row.id),title:String(title||'未命名'),text:body,updatedAt:stamp(row),...extra};}
function attachmentText(row){return list(row.attachments||row.references).map(a=>text(a.name,a.label,a.extractedText,a.text,a.content,a.snapshot?.text)).join('\n');}
function stateRecords(state,kind){
 const tasks=list(state.tasks),taskTitle=id=>tasks.find(t=>t.id===id)?.title||'未关联任务';
 if(kind==='task')return tasks.filter(r=>!r.deleted).map(r=>record(kind,r,r.title,text(r.description,r.notes,r.subject,r.content),{page:'learning-clock'}));
 if(kind==='log')return list(state.sessions).filter(r=>!r.deleted&&!String(r.mode||'').startsWith('break')).map(r=>record(kind,r,taskTitle(r.taskId),text(r.log,r.notes,r.startAt,taskTitle(r.taskId)),{page:'learning-clock',date:String(r.startAt||'').slice(0,10)}));
 if(kind==='plan')return list(state.timetable?.plans).filter(r=>!r.deleted).map(r=>record(kind,r,r.name,text(r.description,r.startDate),{page:'timetable'}));
 if(kind==='time-card')return list(state.timetable?.plans).flatMap(p=>list(p.cards).filter(r=>!r.deleted).map(r=>record(kind,r,r.title||r.name||r.courseName,text(r.description,r.notes,r.note,r.participants,r.className,r.category,r.teacher,r.location,r.subject,p.name,...list(r.fields).map(f=>f.value)),{page:'timetable',parentId:p.id})));
 if(kind==='report')return [...Object.entries(state.dayRecords||{}).filter(([,r])=>r&&r.aiScoreNote).map(([date,r])=>record(kind,{...r,id:'day:'+date},date+' · 报告批注',text(r.aiScoreNote),{page:'report',date,period:'day'})),...list(state.aiAdvisor?.annotations).filter(r=>r.range?.start&&r.id).map(r=>record(kind,r,r.range.start+' · '+(r.blockId||'报告批注'),text(r.comment,r.advisorName),{page:'report',date:r.range.start,endDate:r.range.end,annotationId:r.id,blockId:r.blockId}))];
 if(kind==='conversation')return list(state.aiAdvisor?.conversations).filter(r=>!r.deleted).map(r=>record(kind,r,r.title,'',{pluginId:'ai-advisor',page:'ai-advisor'}));
 if(kind==='message')return list(state.aiAdvisor?.messages).filter(r=>!r.deleted).map(r=>record(kind,r,list(state.aiAdvisor?.conversations).find(c=>c.id===(r.conversationId||'default'))?.title||'日常对话',text(r.text,r.content,attachmentText(r)),{pluginId:'ai-advisor',page:'ai-advisor',parentId:r.conversationId||'default'}));
 if(kind==='skill-node')return list(state.skillTree?.nodes).filter(r=>!r.deleted&&!r.archived&&!list(state.skillTree?.trees).some(tree=>tree.id===r.treeId&&tree.archived)&&!list(state.skillTree?.domains).some(domain=>domain.id===r.domainId&&domain.archived)).map(r=>record(kind,r,r.title||r.name,text(r.description,r.notes,r.note,r.summary),{pluginId:'skill-tree',page:'tree',parentId:r.parentId}));
 return [];
}
export function createGlobalSearchProviders(api,{knowledgeRecords=()=>listRecords('documents'),extractPages=extractKnowledgePages}={}){
 const get=()=>api.getState(),cache=new Map(),provider=(kind,pluginId)=>({id:kind,label:SEARCH_KINDS[kind],...(pluginId?{enabled:()=>pluginSearchAllowed(get(),pluginId)}:{}),list:()=>stateRecords(get(),kind)});
 return [
  {id:'navigation',label:'功能与设置',list:()=>[...pages.filter(([, ,id])=>!id||pluginSearchAllowed(get(),id)).map(([id,title,pluginId])=>({kind:'function',id,title,page:id,pluginId})),...sections.filter(([, ,id])=>!id||get().settings?.plugins?.[id]?.status==='installed').map(([id,title])=>({kind:'setting',id,title,page:'settings'}))]},
  {id:'plugins',label:'插件管理',list:()=>Object.entries(pluginNames).map(([id,title])=>({kind:'plugin',id,title,page:'settings'}))},
  ...['task','log','plan','time-card','report'].map(kind=>provider(kind)),provider('conversation','ai-advisor'),provider('message','ai-advisor'),provider('skill-node','skill-tree'),
  {id:'knowledge-document',label:'知识库',enabled:()=>pluginSearchAllowed(get(),'knowledge-base'),async *list({signal,onProgress}={}){
   const docs=(await knowledgeRecords()).filter(d=>!d.deleted&&!d.nativeHidden),live=new Set(docs.map(d=>d.id));let unavailable=0;for(const id of cache.keys())if(!live.has(id))cache.delete(id);
   for(let i=0;i<docs.length;i++){
    if(signal?.aborted||!pluginSearchAllowed(get(),'knowledge-base'))return;const d=docs[i],signature=JSON.stringify([d.revision,d.updatedAt,d.modified,d.text,d.file?.size,d.file?.lastModified]),prior=cache.get(d.id);
    let extracted=prior?.signature===signature?prior.pages:null,error=prior?.signature===signature?prior.error||'':'';
    if(!extracted){try{extracted=await extractPages(d,{signal});if(!extracted.some(p=>p.text?.trim()))error='仅文件名可查：尚无可读取的本地正文';}catch(failure){if(signal?.aborted)return;extracted=[];error='仅文件名可查：尚无可读取的本地正文';}cache.set(d.id,{signature,pages:extracted,error});}if(error)unavailable++;
    const base=record('knowledge-document',d,d.name,'',{pluginId:'knowledge-base',page:'knowledge-base',documentPage:1,indexWarning:error});
    // One stable document result retains page boundaries for precise body-hit location.
    yield [{...base,text:extracted.map(p=>text(p.title,p.text)).join('\n'),textPages:extracted.map(p=>({page:p.page||1,text:text(p.title,p.text)}))}];onProgress?.({done:i+1,total:docs.length,unavailable});
   }
  }}
 ];
}
async function invoke(fn,...args){
 if(typeof fn!=='function')throw Error('目标定位尚未就绪，请刷新后重试');const outcome=await fn(...args);if(outcome===false||outcome==null)throw Error('目标已变化，无法定位；请刷新搜索结果');
 if(outcome?.nodeType===1){for(let parent=outcome.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;outcome.classList.add('global-search-highlight');outcome.scrollIntoView({block:'center'});outcome.tabIndex=-1;outcome.focus({preventScroll:true});setTimeout(()=>outcome.classList.remove('global-search-highlight'),6000);}
 return true;
}
export async function locateGlobalSearchResult(api,result,options={}){
 const state=api.getState(),host=options.workspace||api.workspace||{},bridge=Object.fromEntries(Object.entries(host).map(([key,value])=>[key,typeof value==='function'?value.bind(host):value]));
 if(result.pluginId&&!pluginSearchAllowed(state,result.pluginId))throw Error('插件已停用或本地访问已关闭，请到插件管理恢复');
 if(['task','log','plan','time-card','report','conversation','message','skill-node'].includes(result.kind)&&!stateRecords(state,result.kind).some(r=>r.id===result.id))throw Error('目标已删除或不存在，请刷新搜索结果');
 if(result.kind==='knowledge-document'){
  const d=await (options.knowledgeRecord||((id)=>getRecord('documents',id)))(result.id);if(!d||d.deleted||d.nativeHidden)throw Error('资料已删除或不再可访问，请刷新搜索结果');
 }
 if(bridge.confirmLeave&&await bridge.confirmLeave()===false)return false;
 if(result.kind==='task')return invoke(bridge.revealTask,result.id,result);
 if(result.kind==='log')return invoke(bridge.revealLog,result.id,result);
 if(result.kind==='report')return invoke(bridge.report,result.period||'day',result.date,result);
 if(result.kind==='skill-node')return invoke(bridge.revealSkill,result.id,result);
 if(result.kind==='setting'||result.kind==='plugin')return invoke(bridge.settings,result.kind==='plugin'?'plugins':result.id,result);
 if(result.kind==='function')return invoke(bridge.navigate,result.page,result);
 if(result.kind==='plan'||result.kind==='time-card'){
  const fn=globalThis.openTimetableSearchResult;if(!fn)throw Error('时间表定位尚未就绪，请刷新后重试');await invoke(bridge.navigate,'timetable');return invoke(fn,result);
 }
 if(result.kind==='conversation'||result.kind==='message')return invoke(globalThis.MindStellarExperience?.advisor?.locateSearchResult,result);
 if(result.kind==='knowledge-document'){
  await invoke(bridge.navigate,'knowledge-base');const frame=document.getElementById('knowledge-workspace-frame');
  for(let i=0;i<100&&!frame?.contentWindow?.knowledgeWorkspace?.locateSearchResult;i++)await new Promise(r=>setTimeout(r,50));
  const workspace=frame?.contentWindow?.knowledgeWorkspace;return invoke(workspace?.locateSearchResult,result);
 }
 throw Error('当前目标暂不支持精确定位，请刷新搜索结果');
}

