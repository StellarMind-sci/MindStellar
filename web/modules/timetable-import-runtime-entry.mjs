import {loadClassicRuntime} from './classic-runtime-loader.mjs';
const names=['importTimetableFile','openTimetableImportModal','selectTimetableImportSource','parseTimetableHtmlInput','parseTimetableAiInput','parseTimetablePdfInput','confirmTimetableImport','copyTimetablePrompt','importBackup'];
if(!window.__mindstellarImportLoader){
 window.__mindstellarImportLoader=true;
 for(const name of names)window[name]=async(...args)=>{
  try{await loadClassicRuntime('timetable-import','scripts/timetable-import-content.js',()=>window.__mindstellarImportCenterReady);return window[name](...args);}
  catch{window.__mindstellarExperienceApi?.toast?.('导入组件未能载入，请检查网络后重试');}
 };
}
