import {ADVISOR_ERRORS} from '../../web/modules/ai-advisor-errors.mjs';
const ACTIONS=new Set(['status','configure','listModels','testConnection','chat','usage','disconnect','syncBackground','pollBackground','transcribe','uninstall','authBegin','authStatus','authCancel','authSelect','authSignOut','requestNotificationPermission','connections','selectConnection','modelCatalog']);

export function createAdvisorIpcHandler({connection,webContents,entryUrl,notificationsAvailable=()=>false}){
 const pending=new Map();
 return async function handle(event,message){
  if(event.sender!==webContents||event.sender.id!==webContents.id||event.senderFrame!==webContents.mainFrame)return {ok:false,error:'advisor_failed'};
  try{const current=new URL(event.senderFrame.url),entry=new URL(entryUrl);if(current.protocol!=='file:'||current.host!==entry.host||current.pathname!==entry.pathname)return {ok:false,error:'advisor_failed'};}catch{return {ok:false,error:'advisor_failed'};}
  const {action,payload={},requestId}=message??{};
  if(typeof requestId!=='string'||! /^[a-zA-Z0-9-]{1,120}$/.test(requestId)||!payload||typeof payload!=='object'||Array.isArray(payload))return {ok:false,error:'advisor_failed'};
  if(action==='cancelRequest'){pending.get(payload.cancelRequestId)?.abort();return {ok:true,data:{cancelled:true}};}
  if(!ACTIONS.has(action)||pending.has(requestId)||pending.size>=64)return {ok:false,error:'advisor_failed'};
  try{if(JSON.stringify(payload).length>1100000)return {ok:false,error:'advisor_failed'};}catch{return {ok:false,error:'advisor_failed'};}
  if(action==='requestNotificationPermission')return {ok:true,data:{granted:notificationsAvailable()}};
  const controller=new AbortController();pending.set(requestId,controller);
  try{return {ok:true,data:await connection.request({action,payload:{...payload,signal:controller.signal}})};}
  catch(error){return {ok:false,error:error.name==='AbortError'?'cancelled':Object.hasOwn(ADVISOR_ERRORS,error.code)?error.code:Object.hasOwn(ADVISOR_ERRORS,error.message)?error.message:'advisor_failed'};}
  finally{pending.delete(requestId);}
 };
}
