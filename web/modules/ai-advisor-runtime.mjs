import {createSkillEvidenceSender} from './skill-tree-advisor.mjs';
import {openAdvisorAttachment} from './ai-attachment-opener.mjs';
import {userFacingError} from './ai-advisor-errors.mjs';
import {createAdvisorSpeech} from './ai-advisor-speech.mjs';
import {createAdvisorService} from './ai-advisor-service.mjs';
import {initializeAdvisorWindow} from './ai-advisor-window.mjs';
import {browserReference} from './ai-advisor-browser.mjs';
import {initializeAdvisorSettings} from './ai-advisor-settings.mjs';
import {initializeDesktopAdvisorBridge} from './ai-desktop-bridge.mjs';
import {startAdvisorPluginCreation} from './ai-advisor-plugin-task.mjs';

function confirmUninstall(pluginId){
 const names={'ai-advisor':'AI 顾问','knowledge-base':'知识库','skill-tree':'技能树'},name=names[pluginId]||pluginId;
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.className='experience-dialog';dialog.dataset.aiUninstall=pluginId;
  const title=document.createElement('h2'),description=document.createElement('p'),actions=document.createElement('div');title.textContent='卸载'+name+'？';
  description.textContent=pluginId==='ai-advisor'?'将停止顾问、取消定时任务与自主行动，并撤销保存的凭据。聊天、自定义设置、历史批注和批准记录仍保留，已创建的学习数据不会删除。':'将关闭插件功能，插件资料与历史数据仍保留。重新安装后可以继续使用。';
  actions.className='log-export-actions';const cancel=document.createElement('button'),confirm=document.createElement('button');cancel.type=confirm.type='button';cancel.textContent='保留插件';confirm.textContent='确认卸载';cancel.dataset.aiUninstallAction='cancel';confirm.dataset.aiUninstallAction='confirm';
  let settled=false;const finish=value=>{if(settled)return;settled=true;dialog.close();dialog.remove();resolve(value);};cancel.onclick=()=>finish(false);confirm.onclick=()=>finish(true);dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false);});dialog.addEventListener('close',()=>finish(false));actions.append(cancel,confirm);dialog.append(title,description,actions);document.body.append(dialog);dialog.showModal();cancel.focus();
 });
}

export function initializeAdvisorRuntime(source){
 initializeDesktopAdvisorBridge();
 let windowUI,settingsUI,previousInstalled;
 function notify(message){source.toast?.(message);const config=service.getData().config;if(config.notifications?.enabled&&globalThis.Notification?.permission==='granted'){try{const notification=new Notification(config.advisorName,{body:message});notification.onclick=()=>{window.focus();windowUI.open();notification.close();};}catch{}}}
 const speech=createAdvisorSpeech({getConfig:()=>service.getData().config.voice});const speak=speech.speak;
 const service=createAdvisorService(source,{confirmUninstall:source.confirmPluginUninstall||confirmUninstall,onNotify:notify,onSpeak:text=>speak(text).catch(()=>{}),onApplied:()=>source.refresh?.()});
 async function requestNotificationPermission(){if(window.__mindstellarAdvisorNative?.request){const result=await window.__mindstellarAdvisorNative.request({action:'requestNotificationPermission',payload:{}});if(result?.granted===false)throw new Error('系统提醒权限未获准');}else if(globalThis.Notification){const permission=await Notification.requestPermission();if(permission!=='granted')throw new Error('系统提醒权限未获准；仍可在顾问面板查看结果');}else source.toast?.('当前页面没有系统通知能力；仍可在顾问面板查看结果');await service.updateConfig({notifications:{enabled:true}});}
 const openAdvisorSettings=tab=>{if(source.openAdvisorSettings)source.openAdvisorSettings(tab);else{window.openSettings?.();window.selectSettingsSection?.('advisor');}if(tab)settingsUI?.selectTab?.(tab);};
 let skillEvidenceResolver;const send=createSkillEvidenceSender(service,()=>skillEvidenceResolver);
 const startPluginCreation=()=>startAdvisorPluginCreation(service,args=>windowUI.open(args));
 const uiApi={...service,send,startPluginCreation,openAttachment:openAdvisorAttachment,speak,requestNotificationPermission,openSettings:openAdvisorSettings,stop:()=>{service.stop();speech.cancel();},onError:error=>source.toast?.(userFacingError(error,'顾问操作未完成，请重试。'))};
 windowUI=initializeAdvisorWindow(uiApi,{onLeavePage:()=>source.workspace?.navigate?.('learning-clock')});settingsUI=initializeAdvisorSettings({...uiApi,open:args=>windowUI.open(args)});
 function hydrate(){const installed=service.isInstalled();windowUI.setInstalled(installed);windowUI.render();if(previousInstalled!==installed){previousInstalled=installed;source.refreshSettings?.();}}
 const unsubscribe=service.subscribe(hydrate);
 function backgroundCheck(){if(!service.isInstalled()||!service.getData().config.connection?.configured)return;service.pollBackground().catch(()=>{});}
 const timer=setInterval(backgroundCheck,15000);
 const onVisible=()=>{if(document.visibilityState==='visible'){hydrate();backgroundCheck();}};
 const onNative=()=>{service.hydrate();hydrate();backgroundCheck();};
 document.addEventListener('visibilitychange',onVisible);window.addEventListener('focus',onVisible);window.addEventListener('mindstellar-native-advisor-ready',onNative);
 const onDataChanged=event=>{if(event.key==='knowledgeBaseData_v1')service.notifyEvent({type:'data.changed',id:'knowledge-base'});};window.addEventListener('storage',onDataChanged);
 hydrate();service.notifyEvent({type:'app.opened',id:'app'});backgroundCheck();
 return {...service,send,startPluginCreation,setSkillEvidenceResolver:resolver=>{skillEvidenceResolver=resolver;},getEmbeddedApi:()=>uiApi,open:args=>windowUI.open(args),openPage:()=>windowUI.openPage(),reference:reference=>windowUI.open({reference,text:reference.kind?.startsWith('knowledge')?'':'请帮我分析这份报告，并给出下一步建议。'}),
  openBrowserDraft:payload=>windowUI.open({reference:browserReference(payload),preservePage:true}),
  annotate:reference=>windowUI.submit?windowUI.submit({reference,text:'请使用 report_annotate 为所选报告的各板块写红笔批注，并给出 0–100 的 AI 评分；所有修改先生成预览。'}):(windowUI.open({reference,text:'请批注这份报告。'}),service.annotate(reference)),
  locateSearchResult:result=>windowUI.locateSearchResult(result),
  confirmLeaveSettings:()=>settingsUI.confirmLeave(),renderSettings:host=>settingsUI.render(host),renderVoiceSettings:host=>{if(service.isInstalled())settingsUI.renderVoiceSettings(host);},hydrate,
  dispose:()=>{speech.cancel();clearInterval(timer);unsubscribe();service.dispose();windowUI.dispose();settingsUI.dispose?.();document.removeEventListener('visibilitychange',onVisible);window.removeEventListener('focus',onVisible);window.removeEventListener('mindstellar-native-advisor-ready',onNative);window.removeEventListener('storage',onDataChanged);},
 };
}
