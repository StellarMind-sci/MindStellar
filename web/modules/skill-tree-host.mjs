import {evaluateNode} from './skill-tree-domain.mjs';
import {isStudyMode} from './study-timer-domain.mjs';
import {settleFlowDraft,summarizeFlow} from './flow-domain.mjs';

// Session time and the wallet remain host data. The skill service owns the single
// commit that changes these together with skill allocations and milestone claims.
export function createSkillTreeHost(api, service, bridge) {
 const data=()=>service.readSnapshot().data;
 function catalog(){
  const d=data();if(!d)return [];
  return d.nodes.map(n=>{const e=evaluateNode(d,n.id);return {...n,name:n.title,hours:e.phase.targetMinutes/60,branch:n.domainId,
   prereqs:(n.prerequisites||[]).map(p=>p.nodeId),progress:e.progress,canLearn:e.canLearn,phaseId:e.phase.id};});
 }
 function capture(timer){
  if(timer.skillCaptureReady)return;
  timer.sourceId ||= crypto.randomUUID();timer.startedAt ||= new Date().toISOString();
  timer.skillCapture=timer.selectedSkillNodes.map(nodeId=>({nodeId,phaseId:catalog().find(n=>n.id===nodeId)?.phaseId}));
  timer.skillCaptureReady=true;
 }
 function startLearning(nodeId){
  if(!service.readSnapshot().enabled)throw Error('请先启用技能树');
  const node=catalog().find(n=>n.id===nodeId);
  if(!node?.canLearn)throw Error('能力尚不可学，请查看前置条件');
  const timer=bridge.timer();
  bridge.navigate();
  if(timer.sourceId||timer.running||timer.remaining<timer.duration||bridge.hasOpenLog()){
   api.toast('请先继续或保存当前专注');return;
  }
  timer.selectedTaskId=null;timer.selectedSkillNodes=[nodeId];bridge.refresh?.();
 }
 async function record(request,{manual=false,allowPending=false,focus=3,taskId=null,mode='focus30',durationSec=request.totalMinutes*60,endAt=new Date().toISOString(),expectedRevision,studyIntervals,flowState,logEditorDraft}={}){
  const intent=structuredClone(request);
  const result=await service.recordLearning({...intent,manual,allowPending,expectedRevision},(draft,{pending})=>{
   draft.sessions ||= [];
   const old=draft.sessions.find(s=>s.id===intent.sourceId);
   const session={id:intent.sourceId,startAt:intent.startAt,endAt,durationSec,mode,taskId,
    skillNodes:intent.allocations.map(a=>a.nodeId),skillAllocations:structuredClone(intent.allocations),
    log:intent.log||'',focus,manual,createdAt:intent.startAt,updatedAt:new Date().toISOString()};
   if(logEditorDraft)session.logEditorDraft=structuredClone(logEditorDraft);
   if(studyIntervals)session.studyIntervals=structuredClone(studyIntervals);
   if(flowState)session.flow=summarizeFlow(flowState,flowState.lastAt);
   if(pending)session.pendingSkillAllocation={sourceId:intent.sourceId,totalMinutes:intent.totalMinutes,allocations:structuredClone(intent.allocations),reason:'关联能力或阶段已改变，请编辑记录重新分配'};
   if(old){Object.assign(old,session);if(!pending)delete old.pendingSkillAllocation;}
   else{
    draft.sessions.push(session);
    let baseReward=0;
    if(!manual&&isStudyMode(mode)&&intent.totalMinutes>=15){
     const reward=Math.max(1,Math.round(Math.floor(intent.totalMinutes/15)*focus/3));
     baseReward=reward;
     draft.sp=(draft.sp||0)+reward;
     draft.spHistory=[...(draft.spHistory||[]),{date:endAt,delta:reward,reason:`番茄钟 ${Math.round(intent.totalMinutes)}min, 专注${focus}/5`,balance:draft.sp,sourceId:intent.sourceId}].slice(-200);
    }
    if(flowState){
     const settled=settleFlowDraft(draft,flowState,{sourceId:intent.sourceId,baseSP:baseReward,effectiveSeconds:durationSec,now:Math.max(flowState.lastAt,Date.parse(endAt))});
     session.flowSettlement=settled;
     if(settled.qualified)draft.flowCount=(Number(draft.flowCount)||0)+1;
    }
    // Keep active-day bookkeeping in the same durable transaction.
    const today=api.today();
    if(draft.streak&&draft.streak.lastActiveDate!==today){
     const dates=new Set([today,...draft.sessions.filter(s=>isStudyMode(s.mode)&&s.startAt).map(s=>s.startAt.slice(0,10)),...(draft.streak.repairedDates||[]),...(draft.streak.protectedDates||[]).map(p=>p.date)]);
     let count=0,cursor=new Date(today);while(dates.has(cursor.toISOString().slice(0,10))){count++;cursor.setDate(cursor.getDate()-1);}
     draft.streak.count=count;draft.streak.lastActiveDate=today;
    }
   }
   if(draft.activeStudySession?.sourceId===intent.sourceId)draft.activeStudySession=null;
  });
  bridge.refresh();if(result.pending)api.toast('学习已保存，请编辑记录重新分配能力');return result;
 }
 async function recordTimer(log,focus,{automatic=false}={}){
  const timer=bridge.timer();
  if(!isStudyMode(timer.mode))throw Error('休息不计入学习记录');
  const seconds=Number.isFinite(timer.elapsedMs)?timer.elapsedMs/1000:timer.duration-timer.remaining;
  if(timer.mode==='free'&&seconds<900)throw Error('本次学习不足 15 分钟，未计入有效学习时长');
  const existing=api.getState().sessions?.find(s=>s.id===timer.sourceId);
  if(existing)return {pending:!!existing.pendingSkillAllocation,alreadySaved:true};
  if(automatic&&timer.logEditor){timer.selectedTaskId=timer.logEditor.taskId||null;timer.selectedSkillNodes=[...timer.logEditor.skillNodes];focus=timer.logEditor.focus;log=timer.logEditor.text;}
  capture(timer);const totalMinutes=seconds/60;
  const ids=[...new Set(timer.selectedSkillNodes)];
  const defaults=ids.map(nodeId=>({nodeId,phaseId:timer.skillCapture.find(r=>r.nodeId===nodeId)?.phaseId||catalog().find(n=>n.id===nodeId)?.phaseId,minutes:totalMinutes/ids.length}));
  let allocations=automatic?defaults:bridge.readAllocations(defaults);
  if(automatic&&timer.logEditor?.allocations){const proposed=defaults.map(row=>({...row,minutes:Number(timer.logEditor.allocations.find(a=>a.nodeId===row.nodeId)?.value)}));if(proposed.every(row=>Number.isFinite(row.minutes)&&row.minutes>=0)&&Math.abs(proposed.reduce((sum,row)=>sum+row.minutes,0)-totalMinutes)<1e-7)allocations=proposed;}
  return record({sourceId:timer.sourceId,totalMinutes,allocations,startNodeId:ids[0],startAt:timer.startedAt,log},
   {focus,taskId:timer.selectedTaskId,mode:timer.mode,durationSec:seconds,endAt:timer.endedAt||new Date().toISOString(),studyIntervals:timer.intervals,flowState:timer.flow,allowPending:true,logEditorDraft:automatic?timer.logEditor:undefined});
 }
 function recordLearning(request){return record(request,{manual:true});}
 async function editSession(id,patch,allocations,expectedRevision){
  const old=api.getState().sessions.find(s=>s.id===id);if(!old)throw Error('找不到学习记录');
  const legacy=!old.pendingSkillAllocation&&!Array.isArray(old.skillAllocations);
  const previous=old.pendingSkillAllocation?.allocations||old.skillAllocations||[];
  const normalize=rows=>rows.map(({nodeId,phaseId,minutes})=>({nodeId,phaseId:phaseId||null,minutes})).sort((a,b)=>a.nodeId.localeCompare(b.nodeId));
  if(legacy&&allocations?.length)throw Error('旧记录没有精确分配，不能重新计入成长');
  if(legacy||allocations===undefined||JSON.stringify(normalize(previous))===JSON.stringify(normalize(allocations))){
   const result=await service.recordLearning({sourceId:id,metadataOnly:true,expectedRevision},draft=>{
    const session=draft.sessions.find(s=>s.id===id);if(!session)throw Error('找不到学习记录');
    for(const key of ['taskId','log','focus'])if(Object.hasOwn(patch,key))session[key]=patch[key];
    session.updatedAt=new Date().toISOString();
   });
   bridge.refresh();return result;
  }
  return record({sourceId:id,totalMinutes:old.durationSec/60,allocations,startNodeId:allocations[0]?.nodeId,startAt:old.startAt,log:patch.log??old.log},
   {manual:!!old.manual,mode:old.mode,durationSec:old.durationSec,endAt:old.endAt,focus:patch.focus??old.focus,taskId:Object.hasOwn(patch,'taskId')?patch.taskId:old.taskId,expectedRevision});
 }
 return {catalog,capture,startLearning,recordTimer,recordLearning,editSession};
}
