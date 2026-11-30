import {startKnowledgeSync} from './knowledge-account-sync.mjs';
import {initializeStudySync} from './study-sync-client.mjs';
import {createPermissionCenter} from './permission-center.mjs';
import {initializeBrowserSidebar,prepareSidebarAccount} from './browser-sidebar.mjs';
import {openShareDialog} from './share-dialog.mjs';
import {textShare} from './share-service.mjs';
import {prepareReportCapture} from './share-report-image.mjs';
import {initializeWebAccount} from './web-account.mjs';
import {initializeOnboarding} from './onboarding.mjs';
import {initializeProductCenter} from './product-center.mjs';
import {initializeModulePermissions} from './module-advisor-permissions.mjs';
import {createKnowledgeManagement} from './knowledge-management.mjs';
import {initializeInteractionRuntime} from './interaction-runtime.mjs';
import {initializeAppearanceSettings} from './appearance-settings.mjs';
import {initializeReminderApp} from './reminders-app-adapter.mjs';
import {userFacingError} from './ai-advisor-errors.mjs';
import {initializeLearningExperience} from './learning-experience.mjs';
import {initializeHealthExperience} from './health-experience.mjs';
import {initializeReportExperience} from './report-experience.mjs';
import {initializeDataManagement} from './data-management.mjs';
import {experienceIcon,escapeExperience} from './experience-ui.mjs';
import {saveTimetableFile} from './timetable-file-save.mjs';
import {shareTimetableFile,blobAsBase64} from './timetable-share.mjs';
import {initializePluginHost} from './plugin-host.mjs';
import {loadClassicRuntime} from './classic-runtime-loader.mjs';
import {initializeStudyTimer} from './study-timer-runtime.mjs';
import {initializeWorkspaceNavigation} from './workspace-navigation.mjs';
import {initializeGlobalSearch} from './global-search-ui.mjs';

function download(blob,filename){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function initialize(){
 if(window.__mindstellarWorkspaceInitialized)return;
 const source=window.__mindstellarExperienceApi;if(!source)return;
 window.__mindstellarWorkspaceInitialized=true;
 initializeAppearanceSettings();
 initializeInteractionRuntime();
 const logs=document.querySelector('#page-learning-clock .learning-log-card'),right=document.querySelector('#page-learning-clock .col-right');if(logs&&right)right.appendChild(logs);
 const shareFile=payload=>{const file=new File([payload.blob],payload.filename,{type:payload.blob.type}),storage=window.__mindstellarNativeStorage;const native=storage?.shareTimetableFile||(file.type==='image/png'?storage?.shareTimetableImage:null);return shareTimetableFile({file,title:payload.filename,text:'知星 MindStellar 学习记录'},{nativeShareFile:native?async value=>native({name:value.name,data:await blobAsBase64(value),type:value.type}):undefined});};
 const api={...source,icon:experienceIcon,escape:escapeExperience,
  saveFile:file=>source.isNative()?shareFile(file):saveTimetableFile(file,{picker:window.showSaveFilePicker?.bind(window),download}),
  shareFile
 };
 const learning=initializeLearningExperience(api);
 const plugins=initializePluginHost(api),{skillTree,advisor}=plugins;
 const modulePermissions=initializeModulePermissions(advisor);
 let knowledgeManagement;const knowledgeSettings={async render(host){knowledgeManagement||=createKnowledgeManagement(api);await knowledgeManagement.render(host);modulePermissions.mount(host);},dispose(){knowledgeManagement?.dispose();}};
 api.advisor={isInstalled:()=>advisor.isInstalled(),annotate:ref=>advisor.annotate(ref),reference:ref=>advisor.reference(ref)};
 api.share=({title,scope,text})=>openShareDialog({formats:[{id:'text',label:'文字'},{id:'png',label:'图片 PNG'}],prepare:async format=>{if(format==='text')return textShare('report',title,scope,text);const area=document.getElementById('report-export-area');if(!area)throw Error('请先打开报告');const canvas=await window.html2canvas(area,{scale:2,backgroundColor:null,onclone:prepareReportCapture});const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('图片生成失败');return {kind:'report',title,scope:scope.replace('全部文字','完整图片（含折叠详情）'),files:[new File([blob],'学习报告.png',{type:'image/png'})]};}});
 const health=initializeHealthExperience(api),report=initializeReportExperience(api),data=initializeDataManagement(api);
 window.html2canvas=async(...args)=>(await loadClassicRuntime('capture','scripts/capture-runtime.js',()=>globalThis.__mindstellarCapture))(...args);
 const reminders=initializeReminderApp(api);
 source.install({learning,health,report,data,advisor,reminders,skillTree,plugins,permissions:createPermissionCenter(api,reminders,plugins),modulePermissions,knowledgeSettings,userFacingError,icon:experienceIcon});
 prepareSidebarAccount(window);
 window.MindStellarExperience.account=initializeWebAccount();
 if(window.MindStellarExperience.account.enabled){
  const sync=initializeStudySync(window.MindStellarExperience.account,api);
  window.MindStellarExperience.studySync=sync;
  startKnowledgeSync(sync,window);
 }
 const timer=initializeStudyTimer(api,source.timerBridge);
 window.MindStellarExperience.timer=timer;
 const search=initializeGlobalSearch(api,{workspace:source.workspace});
 const navigation=initializeWorkspaceNavigation(api,{navigate:id=>source.workspace.navigate(id),openSearch:()=>search.open(),account:window.MindStellarExperience.account});
 const productCenter=initializeProductCenter(api,{search,plugins,navigation});
 Object.assign(window.MindStellarExperience,{search,navigation,productCenter});
 timer.refresh();
 source.refreshSettings();
 window.MindStellarExperience.ready=plugins.start();
 if(!api.isNative()&&!window.Capacitor){
  window.MindStellarExperience.browser=initializeBrowserSidebar({api,plugins,account:window.MindStellarExperience.account});
 }
 window.MindStellarExperience.onboarding=initializeOnboarding(api,{account:window.MindStellarExperience.account,plugins,autoOpen:!window.MindStellarExperience.browser?.panel});
}
// The legacy host normalizes settings in its DOMContentLoaded handler. Wait for
// it on normal deferred loads, but do not miss initialization on a late load.
const domReady=document.readyState==='complete'||performance.getEntriesByType('navigation')[0]?.domContentLoadedEventStart>0;
if(domReady)initialize();else document.addEventListener('DOMContentLoaded',initialize,{once:true});
