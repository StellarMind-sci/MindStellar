import {initializeReminders} from './reminders-runtime.mjs';

export function initializeReminderApp(api,env=globalThis){
 const STORAGE_KEY=env.__mindstellarStudyStorageKey||'studyCockpitData_v2';
 const bridge=env.__mindstellarPageBridge;
 let lastSyncedRaw,lastSyncedState=api.getState();
 try{lastSyncedRaw=env.localStorage?.getItem(STORAGE_KEY);}catch{}
 function mergeSaved(draft){
  if(api.isNative?.())return;
  const raw=env.localStorage?.getItem(STORAGE_KEY);
  if(raw===lastSyncedRaw&&api.getState()===lastSyncedState)return;
  const saved=raw?JSON.parse(raw):{};
  if(!saved||typeof saved!=='object'||Array.isArray(saved))throw new Error('浏览器数据格式无效');
  const pending=draft.pendingTask;
  for(const key of Object.keys(draft))delete draft[key];
  Object.assign(draft,api.getDefaults?.()||{},saved);
  if(pending)draft.pendingTask=pending;
  lastSyncedRaw=raw;
 }
 function syncFromStorage(){
  if(api.isNative?.()||!bridge)return;
  const next=structuredClone(api.getState());mergeSaved(next);bridge.replaceState(next);lastSyncedState=next;
 }
 function openReminderCenter(){env.switchPage?.('reminders');}
 function openSource(ref){
  if(!ref)return openReminderCenter();
  env.closeSettings?.();
  if(ref.type==='timetable'){env.switchPage?.('timetable');env.openTimetableReminderSource?.(ref);}
  else if(ref.type==='important-day')env.openImportantEvents?.();
  else if(ref.type==='task'||ref.type==='event'){
   env.switchPage?.(ref.type==='task'?'learning-clock':'events');
   const button=[...env.document.querySelectorAll('[data-reminder-source-id]')].find(x=>x.dataset.reminderSourceType===ref.type&&x.dataset.reminderSourceId===ref.id);
   button?.scrollIntoView({block:'center'});button?.focus();
  }else openReminderCenter();
 }
 const controller=initializeReminders({...api,syncFromStorage,openSource,openReminderCenter,openImportantEvents:()=>env.openImportantEvents?.(),openImportantEventsEditor:()=>env.openKeyDatesModal?.(),refreshImportantEvents:()=>{env.renderCountdownBar?.();env.renderImportantEvents?.();},
  commit:async mutator=>{const result=await api.commit(draft=>{mergeSaved(draft);mutator(draft);});lastSyncedState=result||api.getState();lastSyncedRaw=JSON.stringify(lastSyncedState);return result;}});
 const notify=controller.notifyEvent;controller.notifyEvent=(name,detail)=>notify(name.replaceAll('.','-'),detail);
 controller.openCenter=openReminderCenter;
 const clicked=async event=>{
  const button=event.target.closest?.('[data-reminder-source-type]');if(!button)return;
  event.preventDefault();event.stopPropagation();
  if(button.hasAttribute('data-reminder-save-key-dates')&&await env.saveKeyDates?.()===false)return;
  controller.openEditor({type:button.dataset.reminderSourceType,id:button.dataset.reminderSourceId,planId:button.dataset.reminderPlanId});
 };
 env.document?.addEventListener('click',clicked,true);
 const stored=event=>{if(event.key===STORAGE_KEY){try{syncFromStorage();controller.refresh?.();}catch(error){api.toast?.('提醒数据同步失败：'+error.message);}}};
 env.addEventListener?.('storage',stored);
 const dispose=controller.dispose;controller.dispose=()=>{dispose();env.document?.removeEventListener('click',clicked,true);env.removeEventListener?.('storage',stored);};
 return controller;
}
