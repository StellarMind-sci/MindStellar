import {listRecords,getRecord} from './knowledge-workspace-store.mjs';
import {initializeAdvisorWindow} from './ai-advisor-window.mjs';
import {createAdvisorService} from './ai-advisor-service.mjs';
import {createAdvisorSpeech} from './ai-advisor-speech.mjs';
import {openAdvisorAttachment} from './ai-attachment-opener.mjs';
import {knowledgeAgentEnabled} from './knowledge-library-tools.mjs';
import {userFacingError} from './ai-advisor-errors.mjs';
export function initializeKnowledgeComposer({getState,getDocId,readEvidence,toast,library}){
 const panel=document.querySelector('#agent'),toggle=document.querySelector('#ai-toggle');panel.replaceChildren();panel.classList.add('shared-knowledge-advisor');let opened=false,localService,preparation,legacyTurns=[];listRecords('turns').then(rows=>legacyTurns=rows).catch(()=>{});
 let api;try{api=parent!==window?parent.MindStellarExperience?.advisor?.getEmbeddedApi():null;}catch{}
 const speech=createAdvisorSpeech({getConfig:()=>api.getData().config.voice});
 if(!api){localService=createAdvisorService({getState:()=>getState()||{settings:{}},async commit(mutate,{guard}={}){const write=()=>{guard?.();const state=getState()||{settings:{}};mutate(state);localStorage.setItem('studyCockpitData_v2',JSON.stringify(state));};if(navigator.locks)await navigator.locks.request('mindstellar-app-state',write);else write();},toast});api={...localService,openAttachment:openAdvisorAttachment,speak:speech.speak,openSettings:()=>{location.href='./#advisor-settings';},onError:e=>toast(userFacingError(e))};}
 const shared={...api,stop(){preparation?.abort();api.stop();},async send(text,references){const controller=new AbortController(),conversationId=api.getData().activeConversationId;preparation=controller;const check=()=>{if(controller.signal.aborted||!allowed())throw new DOMException('Cancelled','AbortError');if(api.getData().activeConversationId!==conversationId)throw Error('对话已切换，未发送；草稿保留在原对话中。');};const attached=[...references];if(knowledgeAgentEnabled(getState())&&!attached.some(r=>r.kind?.startsWith('knowledge-'))){const e=await readEvidence({signal:controller.signal});check();if(e.dirty||/当前|这页|本页|这份|本文|这本|扫描页/.test(text)){if(!e.text?.trim())throw Error('当前页没有可读取的文字，请先识别文字或选择其他资料。');attached.push({id:crypto.randomUUID(),kind:'knowledge-quote',docId:e.docId,name:e.name,label:e.name+' · '+e.location,snapshot:e});}else attached.push(await library.reference(e.docId));}check();return api.send(text,attached);}};
 const ui=initializeAdvisorWindow(shared,{embeddedHost:panel,onClose:()=>setOpen(false),hasLegacyHistory:()=>legacyTurns.some(t=>t.docId===getDocId()),onLegacyHistory:showLegacyHistory});

 async function showLegacyHistory(){
  const dialog=document.querySelector('#dialog'),body=document.querySelector('#dialog-body');document.querySelector('#dialog-title').textContent='资料历史对话';body.replaceChildren();
  for(const turn of legacyTurns.filter(t=>t.docId===getDocId())){const row=document.createElement('section');row.className='knowledge-turn';const question=document.createElement('strong'),answer=document.createElement('p');question.textContent=turn.question;answer.textContent=turn.answer|| (turn.status==='pending'?'此前回复未完成，请重新提问。':turn.error||'未完成');row.append(question,answer);if(turn.evidenceId){const evidence=await getRecord('evidence',turn.evidenceId);if(evidence){const details=document.createElement('details'),summary=document.createElement('summary'),text=document.createElement('pre');summary.textContent='发送时的引用';text.textContent=evidence.text;details.append(summary,text);row.append(details);}}body.append(row);}dialog.showModal();
 }
 function setOpen(value){opened=!!value&&allowed();panel.hidden=!opened;toggle.setAttribute('aria-expanded',String(opened));toggle.setAttribute('aria-pressed',String(opened));toggle.title=opened?'收起 AI 顾问':'打开 AI 顾问';if(opened)ui.open();}
 function allowed(){const state=getState(),plugin=state?.settings?.plugins?.['knowledge-base'];return api.isInstalled()&&plugin?.status==='installed'&&plugin.enabled===true;}
 function refreshAccess(){const installed=allowed();toggle.hidden=!installed;ui.setInstalled(installed);if(!installed)setOpen(false);else ui.render();}
 const click=e=>{if(e.target.closest('[data-action=ai]')){if(opened){ui.close();}else setOpen(true);}};document.addEventListener('click',click);
 const unsubscribe=api.subscribe(()=>refreshAccess());refreshAccess();
 return {get open(){return opened;},get installed(){return allowed();},refreshAccess,refreshDocument(){if(opened)ui.render();},addReference(reference){setOpen(true);ui.open({reference});},pause(){ui.close();},dispose(){unsubscribe();ui.dispose();localService?.dispose();speech.cancel();document.removeEventListener('click',click);}};
}
