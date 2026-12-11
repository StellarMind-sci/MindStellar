import {isPackagedWorkspace} from './browser-release.mjs';
export function createKnowledgePluginRuntime(api,pkg){
 const frame=document.getElementById('knowledge-workspace-frame');let opened=false;
 function open(){
  if(!frame)throw Error('知识库工作区暂未就绪，请重新打开');
  if(!opened){
   if(isPackagedWorkspace()){
    frame.removeAttribute('srcdoc');frame.src='knowledge-base.html';
   }else{
    const base=new URL('./',document.baseURI).href.replace(/&/g,'&amp;').replace(/"/g,'&quot;');
    frame.removeAttribute('src');frame.srcdoc=pkg.files['knowledge.html'].replace(/<head>/i,()=>`<head><base href="${base}">`);
   }
   opened=true;
  }
  return frame;
 }
 async function workspace(){open();const deadline=Date.now()+20000;while(!frame.contentWindow?.knowledgeWorkspace){if(Date.now()>deadline)throw Error('知识库载入超时，请重新打开');await new Promise(resolve=>setTimeout(resolve,40));}const value=frame.contentWindow.knowledgeWorkspace;await value.ready;return value;}
 const hasDraft=()=>Boolean(opened&&frame.contentWindow?.knowledgeWorkspace?.docs?.some(doc=>doc.dirty||doc.hasLocalEdits));
 function prepareDeactivate(){
  // Keep the live document (including media and formatting) intact. The host
  // restores enabled state when an external settings change requests a stop.
  if(hasDraft())throw Object.assign(new Error('请先保存知识库中未保存的编辑，再停用或卸载插件。'),{code:'unsaved_document'});
 }
 return {open,workspace,hasDraft,prepareDeactivate,dispose(){prepareDeactivate();frame?.contentWindow?.knowledgeWorkspace?.pause();if(frame){frame.removeAttribute('srcdoc');frame.src='about:blank';}opened=false;}};
}
