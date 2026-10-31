import {createSkillTreeKnowledgeAdapter} from './skill-tree-knowledge.mjs';
import {createSkillTreeAdvisorAdapter} from './skill-tree-advisor.mjs';
import {initializeAppearanceSettings} from './appearance-settings.mjs';
import {initializeReminderApp} from './reminders-app-adapter.mjs';
import {userFacingError} from './ai-advisor-errors.mjs';
import {initializeLearningExperience} from './learning-experience.mjs';
import html2canvas from 'html2canvas';
import {initializeHealthExperience} from './health-experience.mjs';
import {initializeReportExperience} from './report-experience.mjs';
import {initializeDataManagement} from './data-management.mjs';
import {initializeAdvisorRuntime} from './ai-advisor-runtime.mjs';
import {experienceIcon,escapeExperience} from './experience-ui.mjs';
import {saveTimetableFile} from './timetable-file-save.mjs';
import {shareTimetableFile,blobAsBase64} from './timetable-share.mjs';
import {initializeSkillTreeRuntime} from './skill-tree-runtime.mjs';

function download(blob,filename){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function initialize(){
 initializeAppearanceSettings();
 const source=window.__mindstellarExperienceApi;if(!source)return;
 const logs=document.querySelector('#page-learning-clock .learning-log-card'),right=document.querySelector('#page-learning-clock .col-right');if(logs&&right)right.appendChild(logs);
 const shareFile=payload=>{const file=new File([payload.blob],payload.filename,{type:payload.blob.type}),storage=window.__mindstellarNativeStorage;const native=storage?.shareTimetableFile||(file.type==='image/png'?storage?.shareTimetableImage:null);return shareTimetableFile({file,title:payload.filename,text:'知星 MindStellar 学习记录'},{nativeShareFile:native?async value=>native({name:value.name,data:await blobAsBase64(value),type:value.type}):undefined});};
 const api={...source,icon:experienceIcon,escape:escapeExperience,
  saveFile:file=>source.isNative()?shareFile(file):saveTimetableFile(file,{picker:window.showSaveFilePicker?.bind(window),download}),
  shareFile
 };
 const learning=initializeLearningExperience(api);
 const skillTree=initializeSkillTreeRuntime(api);
 api.skillTreeService=skillTree.service;
 const advisor=initializeAdvisorRuntime(api);
 const knowledge=createSkillTreeKnowledgeAdapter({source:api,skillTree});
 advisor.setSkillEvidenceResolver(knowledge.resolveEvidence);
 skillTree.setAdapters({knowledge,advisor:createSkillTreeAdvisorAdapter({source:api,advisor,skillTree,resolveEvidence:knowledge.resolveEvidence})});
 api.advisor={isInstalled:()=>advisor.isInstalled(),annotate:ref=>advisor.annotate(ref),reference:ref=>advisor.reference(ref)};
 const health=initializeHealthExperience(api),report=initializeReportExperience(api),data=initializeDataManagement(api);
 window.html2canvas=html2canvas;
 const reminders=initializeReminderApp(api);
 source.install({learning,health,report,data,advisor,reminders,skillTree,userFacingError,icon:experienceIcon});
}
if(document.readyState!=='complete')document.addEventListener('DOMContentLoaded',initialize,{once:true});else initialize();
