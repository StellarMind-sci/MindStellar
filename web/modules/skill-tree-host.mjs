import {evaluateNode} from './skill-tree-domain.mjs';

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
  if(timer.sourceId)return;
  timer.sourceId=crypto.randomUUID();timer.startedAt ||= new Date().toISOString();
  timer.skillCapture=timer.selectedSkillNodes.map(nodeId=>({nodeId,phaseId:catalog().find(n=>n.id===nodeId)?.phaseId}));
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
  timer.selectedTaskId=null;timer.selectedSkillNodes=[nodeId];bridge.startFocus();
 }
 async function record(request,{manual=false,allowPending=false,focus=3,taskId=null,mode='focus30',durationSec=request.totalMinutes*60,endAt=new Date().toISOString(),expectedRevision}={}){
  const intent=structuredClone(request);
  const result=await service.recordLearning({...intent,manual,allowPending,expectedRevision},(draft,{pending})=>{
   draft.sessions ||= [];
   const old=draft.sessions.find(s=>s.id===intent.sourceId);
   const session={id:intent.sourceId,startAt:intent.startAt,endAt,durationSec,mode,taskId,
    skillNodes:intent.allocations.map(a=>a.nodeId),skillAllocations:structuredClone(intent.allocations),
    log:intent.log||'',focus,manual,createdAt:intent.startAt,updatedAt:new Date().toISOString()};
   if(pending)session.pendingSkillAllocation={sourceId:intent.sourceId,totalMinutes:intent.totalMinutes,allocations:structuredClone(intent.allocations),reason:'关联能力或阶段已改变，请编辑记录重新分配'};
   if(old){Object.assign(old,session);if(!pending)delete old.pendingSkillAllocation;}
   else{
    draft.sessions.push(session);
    if(!manual&&(/^(focus)/.test(mode)||mode==='custom')&&intent.totalMinutes>=15){
     const reward=Math.max(1,Math.round(Math.floor(intent.totalMinutes/15)*focus/3));
     draft.sp=(draft.sp||0)+reward;
     draft.spHistory=[...(draft.spHistory||[]),{date:endAt,delta:reward,reason:`番茄钟 ${Math.round(intent.totalMinutes)}min, 专注${focus}/5`,balance:draft.sp,sourceId:intent.sourceId}].slice(-200);
    }
    // Keep active-day bookkeeping in the same durable transaction.
    const today=api.today();
    if(draft.streak&&draft.streak.lastActiveDate!==today){
     const dates=new Set([today,...draft.sessions.filter(s=>(/^(focus)/.test(s.mode)||s.mode==='custom')&&s.startAt).map(s=>s.startAt.slice(0,10)),...(draft.streak.repairedDates||[]),...(draft.streak.protectedDates||[]).map(p=>p.date)]);
     let count=0,cursor=new Date(today);while(dates.has(cursor.toISOString().slice(0,10))){count++;cursor.setDate(cursor.getDate()-1);}
     draft.streak.count=count;draft.streak.lastActiveDate=today;
    }
   }
  });
  bridge.refresh();if(result.pending)api.toast('学习已保存，请编辑记录重新分配能力');return result;
 }
 async function recordTimer(log,focus){
  const timer=bridge.timer();capture(timer);const totalMinutes=(timer.duration-timer.remaining)/60;
  const ids=[...new Set(timer.selectedSkillNodes)];
  const allocations=bridge.readAllocations(ids.map(nodeId=>({nodeId,phaseId:timer.skillCapture.find(r=>r.nodeId===nodeId)?.phaseId||catalog().find(n=>n.id===nodeId)?.phaseId,minutes:totalMinutes/ids.length})));
  return record({sourceId:timer.sourceId,totalMinutes,allocations,startNodeId:ids[0],startAt:timer.startedAt,log},
   {focus,taskId:timer.selectedTaskId,mode:timer.mode,durationSec:timer.duration-timer.remaining,allowPending:true});
 }
 function recordLearning(request){return record(request,{manual:true});}
 async function editSession(id,patch,allocations,expectedRevision){
  const old=api.getState().sessions.find(s=>s.id===id);if(!old)throw Error('找不到学习记录');
  const legacy=!old.pendingSkillAllocation&&!Array.isArray(old.skillAllocations);
  const previous=old.pendingSkillAllocation?.allocations||old.skillAllocations||[];
  const normalize=rows=>rows.map(({nodeId,phaseId,minutes})=>({nodeId,phaseId,minutes})).sort((a,b)=>a.nodeId.localeCompare(b.nodeId));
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
