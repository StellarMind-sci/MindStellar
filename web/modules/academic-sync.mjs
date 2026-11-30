import {applyImportToPlan} from './timetable-importers.mjs';
import {createPlan,normalizeWorkspace} from './timetable-workspace.mjs';
const clone=v=>structuredClone(v);
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))):x);
const comparable=card=>Object.fromEntries(Object.entries(card).filter(([key])=>!['id','createdAt','updatedAt'].includes(key)));
const signature=cards=>cards.map(c=>stable(comparable(c))).sort().join('\n');
export function planAcademicImport(state,input,mode='append',options={}){
 if(!['append','replace-semester','new'].includes(mode))throw new Error('无效导入方式');
 if(!input.source?.id||input.courseRefs?.length!==input.timetable?.courses?.length)throw new Error('导入来源不完整，请重新解析');
 const next=clone(state);next.timetable=normalizeWorkspace(next.timetable);
 let target=next.timetable.plans.find(p=>p.id===(options.planId||next.timetable.selectedPlanId));
 if(!target||mode==='new'){
  target=createPlan({id:'import-'+crypto.randomUUID(),name:input.timetable.semester.name,startDate:options.startDate||input.timetable.semester.startDate,cards:[]});
  next.timetable.plans.push(target);
 }
 const oldSource=target.importSources?.find(s=>s.source.id===input.source.id);
 const date=options.startDate??target.startDate??input.timetable.semester.startDate;
 if(!date||!/^\d{4}-\d{2}-\d{2}$/.test(date)||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw new Error('请填写有效的第一教学周日期');
 const periods=options.periods??(input.periods?.length?Array.from({length:Math.max(...input.periods.map(p=>p.index))},(_,i)=>input.periods.find(p=>p.index===i+1)||{}):target.timeline);
 const draft={timetable:{selectedPlanId:'draft',plans:[createPlan({...target,id:'draft',cards:[]})]}};
 const candidate=applyImportToPlan(draft,input.timetable,'append',{planId:'draft',startDate:date,periods}).timetable.plans[0];
 const correctedGroups=new Set();
 const mappingChanged=Array.isArray(options.periods)&&options.periods.some((p,i)=>{const raw=input.periods?.find(r=>r.index===i+1);return (p.startTime||'')!==(raw?.startTime||'')||(p.endTime||'')!==(raw?.endTime||'');});
 input.timetable.courses.forEach((c,i)=>{
  const rawStart=input.periods?.find(p=>p.index===c.startPeriod)?.startTime||'',rawEnd=input.periods?.find(p=>p.index===c.endPeriod)?.endTime||'';
  if((!c.startTime&&(periods[c.startPeriod-1]?.startTime||'')!==rawStart)||(!c.endTime&&(periods[c.endPeriod-1]?.endTime||'')!==rawEnd))correctedGroups.add(String(input.courseRefs[i].group));
 });
 if(input.originalTimetable)input.timetable.courses.forEach((c,i)=>{if(stable(comparable(c))!==stable(comparable(input.originalTimetable.courses[i])))correctedGroups.add(String(input.courseRefs[i].group));});
 const groups=new Map();
 candidate.cards.forEach((card,i)=>{
  const key=String(input.courseRefs[i].group);
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(card);
 });
 const counts={added:0,updated:0,removed:0,unchanged:0,protected:0},changes=[],savedGroups=[];
 if(mode==='replace-semester'){
  const before=target.cards.filter(c=>c.type==='course');
  if(before.length)changes.push({kind:'replace',title:'全部原课程',before,after:[]});
  target.cards=target.cards.filter(c=>c.type!=='course');target.importSources=[];
 }
 const previous=mode==='replace-semester'?[]:oldSource?.groups||[];
 for(const key of new Set([...previous.map(g=>g.key),...groups.keys()])){
  const before=previous.find(g=>g.key===key),incoming=groups.get(key)||[];
  const current=before?before.cardIds.map(id=>target.cards.find(c=>c.id===id)).filter(Boolean):[];
  const title=incoming[0]?.title||current[0]?.title||before?.title||'课程';
  // A missing card is a manual deletion, not an invitation to recreate it.
  const protectedLocal=before&&(current.length!==before.cardIds.length||signature(current)!==before.applied);
  let kind;
  if(protectedLocal){
   kind='protected';savedGroups.push(before);
  }else if(before&&before.remote===signature(incoming)){
   kind='unchanged';savedGroups.push(before);
  }else{
   kind=before?(incoming.length?'updated':'removed'):'added';
   if(before)target.cards=target.cards.filter(c=>!before.cardIds.includes(c.id));
   target.cards.push(...incoming);
   if(incoming.length)savedGroups.push({key,title,cardIds:incoming.map(c=>c.id),remote:signature(incoming),applied:correctedGroups.has(key)?'preview-corrected':signature(incoming)});
  }
  counts[kind]++;
  if(kind!=='unchanged')changes.push({kind,title,before:current,after:incoming});
 }
 if(!oldSource||mode==='replace-semester'||mode==='new')target.startDate=date;
 else if(options.startDate!==undefined&&options.startDate!==target.startDate)target.startDate=date;
 target.weekCount=Math.max(target.weekCount,candidate.weekCount);
 if(!oldSource||mode==='new'||mode==='replace-semester'||mappingChanged){const slots=periods.map((p,i)=>({id:'academic-period-'+(i+1),label:'第 '+(i+1)+' 节',startTime:p.startTime||'',endTime:p.endTime||''}));if(slots.some(p=>p.startTime&&p.endTime))target.timeline=slots;}
 const record={source:clone(input.source),importedAt:new Date().toISOString(),lastSnapshot:clone(input.timetable),groups:savedGroups};
 target.importSources=[...(target.importSources||[]).filter(s=>s.source.id!==input.source.id),record];
 next.timetable.selectedPlanId=target.id;next.timetable=normalizeWorkspace(next.timetable);
 return {next,counts,changes};
}
