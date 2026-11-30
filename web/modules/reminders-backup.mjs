import {HISTORY_RETENTION_OPTIONS} from './reminders-history.mjs';
import {validateRule} from './reminders-domain.mjs';
import {parseDate} from './reminders-sources.mjs';
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const id=value=>(typeof value==='string'&&value.length>0&&value.length<300&&!['__proto__','constructor','prototype'].includes(value))||(typeof value==='number'&&Number.isFinite(value));
const clock=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const numeric=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
const fail=message=>{throw new Error('备份提醒：'+message);};
function source(ref){if(!object(ref)||!['task','event','important-day','timetable','custom'].includes(ref.type))fail('来源格式无效');if(ref.type!=='custom'&&!id(ref.id))fail('来源标识无效');if(ref.type==='timetable'&&!id(ref.planId))fail('计划标识无效');}
function prefs(value){if(!object(value))fail('偏好须为对象');for(const name of ['defaultTime','quietStart','quietEnd'])if(value[name]!==undefined&&!clock(value[name]))fail(name+' 钟点无效');for(const name of ['banner','system','sound','vibration','speech','silent','quietEnabled'])if(value[name]!==undefined&&typeof value[name]!=='boolean')fail(name+' 须为布尔值');}
/** Strict full-app backup validation. Never mutates or silently drops imported records. */
export function validateReminderBackup(data){
 if(!object(data))fail('数据须为对象');
 for(const [key,fields] of [['tasks',['deadlineTime']],['events',['startTime','endTime']]])for(const item of data[key]||[])for(const field of fields)if(item[field]!==undefined&&item[field]!==''&&!clock(item[field]))fail(field+' 钟点无效');
 for(const day of data.keyDates||[]){if(!object(day)||typeof day.label!=='string')fail('重要事件格式无效，请检查事件名称');if(day.date!==''&&(typeof day.date!=='string'||!parseDate(day.date)))fail('重要事件日期无效，请重新选择有效日期，或清空日期设为待定');if(day.id!==undefined&&!id(day.id))fail('重要事件标识无效，请检查事件记录');}
 if(data.reminders===undefined)return data;
 const r=data.reminders;if(!object(r)||r.version!==1)fail('不支持的版本');
 if(!Array.isArray(r.rules)||!Array.isArray(r.history))fail('规则和历史须为数组');
 const ids=new Set();for(const rule of r.rules){if(!object(rule)||!id(rule.id)||ids.has(String(rule.id)))fail('规则标识无效或重复');ids.add(String(rule.id));source(rule.source);validateRule(rule);if(rule.createdAt!==undefined&&!numeric(rule.createdAt))fail('创建时间无效');if(rule.paused!==undefined&&typeof rule.paused!=='boolean')fail('暂停状态无效');if(rule.presentation!==undefined)prefs(rule.presentation);for(const c of rule.conditions||[]){if(c.clock&&!clock(c.clock))fail('条件钟点无效');if(['learningMinutes','taskCount','goalRatio'].includes(c.metric)&&!['lt','gte'].includes(c.operator))fail('条件比较方式无效');}}
 const historyIds=new Set();for(const h of r.history){if(!object(h)||!id(h.id)||historyIds.has(String(h.id))||!id(h.ruleId)||!numeric(h.at)||!['delivered','quiet','missed','handled','skipped','snoozed','merged'].includes(h.status))fail('历史记录无效');historyIds.add(String(h.id));source(h.source);if(h.recordedAt!==undefined&&!numeric(h.recordedAt))fail('历史时间无效');if(h.status==='snoozed'&&!numeric(h.snoozeUntil))fail('稍后时间无效');}
 if(r.settings!==undefined){prefs(r.settings);if(r.settings.historyRetention!==undefined&&!HISTORY_RETENTION_OPTIONS.some(x=>x.value===r.settings.historyRetention))fail('历史保留时间无效');}
 if(r.scheduleState!==undefined){if(!object(r.scheduleState))fail('调度状态无效');for(const [key,value] of Object.entries(r.scheduleState))if(!id(key)||!object(value)||!numeric(value.at)||!Array.isArray(value.ids)||value.ids.length>100||value.ids.some(x=>!id(x))||Object.keys(value).some(k=>!['at','ids'].includes(k)))fail('调度状态无效');}
 if(r.pendingSnoozes!==undefined){if(!Array.isArray(r.pendingSnoozes))fail('稍后状态无效');const seen=new Set();for(const value of r.pendingSnoozes){if(!object(value)||!id(value.id)||seen.has(String(value.id))||!id(value.ruleId)||!numeric(value.until)||Object.keys(value).some(k=>!['id','ruleId','until'].includes(k)))fail('稍后状态无效');seen.add(String(value.id));}}
 if(r.lastTick!==undefined&&!numeric(r.lastTick))fail('检查时间无效');
 if(r.conditionState!==undefined){if(!object(r.conditionState))fail('条件状态须为对象');for(const [key,value] of Object.entries(r.conditionState)){if(!id(key)||!object(value)||typeof value.value!=='boolean'||(value.count!==undefined&&(!Number.isInteger(value.count)||value.count<0))||(value.lastAt!==undefined&&!numeric(value.lastAt))||(value.date!==undefined&&!parseDate(value.date)))fail('条件状态无效');}}
 return data;
}
