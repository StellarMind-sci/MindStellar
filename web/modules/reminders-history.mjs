import {dateKey} from './reminders-sources.mjs';
export const HISTORY_RETENTION_OPTIONS = [
 {value:'none',label:'不保存'},{value:'3h',label:'3 小时'},{value:'1d',label:'1 天'},
 {value:'7d',label:'7 天'},{value:'1m',label:'1 个月（30 天）'},{value:'forever',label:'永久'}
];
const durations={'3h':10800000,'1d':86400000,'7d':604800000,'1m':2592000000};
export function getVisibleHistory(data,now=Date.now()) {
 const retention=data.settings?.historyRetention || '7d';
 if(retention==='none')return [];
 if(retention==='forever')return [...(data.history||[])];
 return (data.history||[]).filter(item=>!Number.isFinite(item.recordedAt??item.at)||(item.recordedAt??item.at)>=now-(durations[retention]??durations['7d']));
}
export function rememberOccurrence(data,item){
 if(!item.ruleId||!Number.isFinite(item.at))return;
 const previous=data.scheduleState[item.ruleId];
 if(!previous||item.at>previous.at)data.scheduleState[item.ruleId]={at:item.at,ids:[item.id]};
 else if(item.at===previous.at&&!previous.ids.includes(item.id))previous.ids.push(item.id);
}
export function hasOccurrence(data,item){const claim=data.scheduleState[item.ruleId];return !!claim&&(item.at<claim.at||item.at===claim.at&&claim.ids.includes(item.id));}
export function pruneHistory(data,now=Date.now()){
 data.scheduleState ||= {};data.pendingSnoozes ||= [];data.conditionState ||= {};
 const date=dateKey(new Date(now));
 for(const item of data.history||[]){
  rememberOccurrence(data,item);
  if(item.status==='snoozed'&&!data.pendingSnoozes.some(s=>s.id===item.id))data.pendingSnoozes.push({id:item.id,ruleId:item.ruleId,until:item.snoozeUntil});
 }
 for(const rule of data.rules||[]){
  if(rule.kind!=='condition')continue;
  const count=(data.history||[]).filter(x=>x.ruleId===rule.id&&dateKey(new Date(x.at))===date).length;
  const saved=data.conditionState[rule.id];
  if(saved?.date===date)saved.count=Math.max(saved.count||0,count);
  else if(count)data.conditionState[rule.id]={value:false,date,lastAt:0,count};
 }
 const rules=new Set((data.rules||[]).map(r=>String(r.id)));
 for(const key of Object.keys(data.scheduleState))if(!rules.has(key))delete data.scheduleState[key];
 for(const key of Object.keys(data.conditionState))if(!rules.has(key))delete data.conditionState[key];
 data.pendingSnoozes=data.pendingSnoozes.filter(s=>rules.has(String(s.ruleId)));
 data.history=getVisibleHistory(data,now);
 return data;
}
