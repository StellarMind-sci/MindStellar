import {showKnowledgePicker} from './knowledge-picker.mjs';
import {createKnowledgeAdvisor} from './knowledge-advisor.mjs';
import {listRecords,putRecord,addRecord} from './knowledge-workspace-store.mjs';
import {userFacingError} from './ai-advisor-errors.mjs';

export function initializeKnowledgeAdvisor({getState,getDocId,readEvidence,toast,library}){
 const $=s=>document.querySelector(s),input=$('#prompt'),result=$('#agent-result'),toggle=$('#ai-toggle'),panel=$('#agent');
 const drafts=new Map(),referenceDrafts=new Map();let currentId=getDocId(),open=false,serial=0,preparing=false,prepareEpoch=0,prepareController;
 const controller=createKnowledgeAdvisor({getState,library,store:{addEvidence:x=>addRecord('evidence',x),putTurn:x=>putRecord('turns',x),listTurns:()=>listRecords('turns')},onChange:()=>{sync();renderTurns();}});
 function setOpen(value){open=value&&controller.availability().installed;panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-pressed',String(open));toggle.title=open?'收起 AI 顾问':'打开 AI 顾问';if(open){input.focus();renderTurns();}}
 function sync(){
  const a=controller.availability();toggle.hidden=!a.installed;const name=getState()?.aiAdvisor?.config?.advisorName||'AI 顾问';$('#knowledge-agent-name').textContent=name;toggle.title='打开'+name;$('#knowledge-attach').disabled=!a.installed||controller.busy||preparing;
  if(!a.installed){prepareController?.abort();prepareEpoch++;preparing=false;setOpen(false);}
  const busy=controller.busy||preparing;
  $('[data-action=send]').disabled=busy||!a.installed;
  $('[data-action=cancel-ai]').hidden=!busy;
  $('#ai-status').textContent=busy?'正在回复…':!a.permitted?'请在顾问设置中允许读取插件资料':!a.configured?'请先在顾问设置中连接模型':'';
  $('#ai-status').hidden=!$('#ai-status').textContent;
 }
 async function renderTurns(){
  const ticket=++serial,id=getDocId();
  try{const turns=await controller.list(id);if(ticket!==serial||id!==getDocId())return;
   result.replaceChildren();for(const turn of turns){const row=document.createElement('section');row.className='knowledge-turn';const statusValue=turn.status==='pending'&&controller.activeTurnId!==turn.id?'interrupted':turn.status;row.dataset.turnStatus=statusValue;
    const question=document.createElement('p');question.className='turn-question';question.textContent=turn.question;row.append(question);
    if(turn.answer){const answer=document.createElement('div');answer.dataset.turnAnswer='';answer.className='turn-answer';answer.textContent=turn.answer;row.append(answer);}
    if(turn.status!=='complete'){const status=document.createElement('small');status.textContent=statusValue==='pending'?'正在回复…':statusValue==='interrupted'?'未收到完整回复，可重新提问':turn.error||'未完成';row.append(status);}
    if(turn.actions?.length){const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='操作记录';details.append(summary);const names={library_search:'检索资料',library_read:'读取资料',library_list:'列出资料',library_create:'新建笔记',library_update:'修改笔记',library_delete:'移入回收站',library_restore:'恢复文件',library_annotate:'红笔批注',library_format:'调整排版',library_import:'导入在线资料',web_search:'联网搜索'};for(const action of turn.actions){const item=document.createElement('p');item.textContent=(names[action.tool]||'资料操作')+' · '+(action.status==='complete'?'已完成':action.status==='awaiting_review'?'待审阅':action.error||'未完成');details.append(item);}row.append(details);}
    const citation=document.createElement('button');citation.type='button';citation.className='context-chip evidence-button';citation.dataset.evidence=turn.evidenceId;citation.title='查看发送时的引用内容';citation.setAttribute('aria-label','查看发送时的引用内容');citation.innerHTML='<svg class="icon" aria-hidden="true"><use href="#i-book"/></svg><span>本次引用</span>';if(turn.evidenceId)row.append(citation);result.append(row);
   }result.hidden=!turns.length;
  }catch{if(ticket===serial)toast('对话记录暂时无法读取，请重新打开知识库。');}
 }
 async function send(){
  if(preparing||controller.busy)return;
  const question=input.value.trim(),id=getDocId(),references=[...(referenceDrafts.get(getDocId())||[])];if(!question){toast('请先输入问题。');return;}
  // Validate access before PDF text extraction as well as in the controller.
  const available=controller.availability();if(!available.installed||!available.permitted||!available.configured){sync();toast(!available.permitted?'请先允许 AI 顾问读取插件资料。':'请先在主应用中启用并连接 AI 顾问。');return;}
  const epoch=++prepareEpoch;prepareController=new AbortController();preparing=true;sync();
  try{const evidence=await readEvidence({signal:prepareController.signal});if(epoch!==prepareEpoch)throw new DOMException('Cancelled','AbortError');if(!evidence.text?.trim()&&!references.length&&/当前页|这页|扫描页/.test(question))throw Error('当前页没有可读取的文字，请先进行文字识别或引用其他资料。');
   await controller.send({question,evidence,references});referenceDrafts.set(id,(referenceDrafts.get(id)||[]).filter(r=>!references.some(sent=>sent.id===r.id)));renderReferences();if(getDocId()===id&&input.value.trim()===question){input.value='';drafts.delete(id);}else if(drafts.get(id)?.trim()===question)drafts.delete(id);
  }catch(error){toast(userFacingError(error,'回复失败，请检查模型连接后重试。'));}
  finally{if(epoch===prepareEpoch)preparing=false;sync();await renderTurns();}
 }
 function cancel(){prepareController?.abort();prepareEpoch++;preparing=false;controller.stop();sync();}
 function renderReferences(){const host=$('#knowledge-pending-references');host.replaceChildren();for(const ref of referenceDrafts.get(getDocId())||[]){const chip=document.createElement('span');chip.className='context-chip';chip.dataset.knowledgePendingReference=ref.id;chip.append(document.createTextNode(ref.label||ref.name));const remove=document.createElement('button');remove.className='icon-btn small';remove.title='移除引用';remove.setAttribute('aria-label','移除'+(ref.label||ref.name));remove.innerHTML='<svg class="icon"><use href="#i-close"/></svg>';remove.onclick=()=>{referenceDrafts.set(getDocId(),(referenceDrafts.get(getDocId())||[]).filter(r=>r.id!==ref.id));renderReferences();};chip.append(remove);host.append(chip);}}
 function addReference(ref){if(!controller.availability().installed)return;const id=getDocId(),refs=referenceDrafts.get(id)||[];if(!refs.some(r=>r.kind===ref.kind&&r.docId===ref.docId&&r.snapshot?.text===ref.snapshot?.text))refs.push(structuredClone(ref));referenceDrafts.set(id,refs);renderReferences();setOpen(true);}
 $('#knowledge-attach').onclick=()=>{if(library)showKnowledgePicker({library,onSelect:addReference,onError:error=>toast(userFacingError(error))});};
 function refreshDocument(){const id=getDocId();if(id!==currentId){drafts.set(currentId,input.value);currentId=id;input.value=drafts.get(id)||'';}renderReferences();renderTurns();}
 function refreshAccess(){const a=controller.sync();if(!a.installed||!a.permitted||!a.configured){prepareController?.abort();prepareEpoch++;preparing=false;}sync();}
 async function showEvidence(id){
  try{const evidence=(await listRecords('evidence')).find(e=>e.id===id);if(!evidence)throw Error();
   const dialog=$('#dialog');$('#dialog-title').textContent='发送时的引用';const body=$('#dialog-body');body.replaceChildren();
   const label=document.createElement('p');label.className='dialog-note';label.textContent=evidence.name+' · '+evidence.location+' · '+new Date(evidence.createdAt).toLocaleString();const text=document.createElement('pre');text.id='evidence-text';text.className='evidence-text';text.textContent=evidence.text;body.append(label,text);dialog.showModal();
  }catch{toast('引用记录无法读取，请重新打开知识库。');}
 }
 const click=e=>{const button=e.target.closest('button');if(!button)return;if(button.dataset.evidence){showEvidence(button.dataset.evidence);return;}switch(button.dataset.action){case 'ai':setOpen(!open);break;case 'send':send();break;case 'cancel-ai':cancel();break;}};
 const key=e=>{if(e.key==='Escape'&&open)setOpen(false);if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&document.activeElement===input){e.preventDefault();send();}};
 document.addEventListener('click',click);document.addEventListener('keydown',key);
 sync();return {addReference,refreshDocument,refreshAccess,pause:cancel,dispose(){cancel();document.removeEventListener('click',click);document.removeEventListener('keydown',key);},get open(){return open;},get installed(){return controller.availability().installed;}};
}
