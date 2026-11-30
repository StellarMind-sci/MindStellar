const presets={focus30:1800,focus60:3600,break10:600,break20:1200};
export const isStudyMode=mode=>typeof mode==='string'&&(mode.startsWith('focus')||mode==='custom'||mode==='free');
const validTime=value=>{if(!Number.isFinite(value)||value<0)throw new RangeError('计时时间无效');return value;};
export function createStudyTimer({mode='focus30',durationSeconds=presets[mode]}={}){
 if(!Object.hasOwn(presets,mode)&&!['custom','break-custom','free'].includes(mode))throw new RangeError('计时模式无效');
 if(mode!=='free'&&(!Number.isInteger(durationSeconds)||durationSeconds<60||durationSeconds>10800))throw new RangeError('请输入1到180分钟');
 return {version:1,mode,plannedSeconds:mode==='free'?null:durationSeconds,duration:mode==='free'?0:durationSeconds,remaining:mode==='free'?0:durationSeconds,
  elapsedSeconds:0,elapsedMs:0,activeSince:null,running:false,status:'ready',intervals:[],pauseCount:0,startedAt:null,endedAt:null,
  sourceId:null,selectedTaskId:null,selectedSkillNodes:[],skillCapture:[],currentFocus:3,warned15:false};
}
export function syncStudyTimer(timer,now){
 validTime(now);
 if(timer.running&&timer.activeSince!==null){
  const prior=timer.elapsedMs,available=timer.plannedSeconds===null?Infinity:Math.max(0,timer.plannedSeconds*1000-prior);
  const delta=Math.min(available,Math.max(0,now-timer.activeSince));
  timer.elapsedSeconds=Math.floor((prior+delta)/1000);
  if(delta===available){closeInterval(timer,timer.activeSince+delta);timer.status='ended';timer.endedAt=new Date(timer.intervals.at(-1).end).toISOString();}
 }else timer.elapsedSeconds=Math.floor(timer.elapsedMs/1000);
 timer.duration=timer.mode==='free'?timer.elapsedSeconds:timer.plannedSeconds;
 timer.remaining=timer.mode==='free'?0:Math.max(0,timer.plannedSeconds-timer.elapsedSeconds);
 return timer;
}
function closeInterval(timer,now){
 if(!timer.running||timer.activeSince===null)return;
 const end=Math.max(timer.activeSince,now);
 if(end>timer.activeSince){timer.intervals.push({start:timer.activeSince,end});timer.elapsedMs+=end-timer.activeSince;}
 timer.activeSince=null;timer.running=false;
}
export function startStudyTimer(timer,now){
 validTime(now);if(timer.running||timer.status==='ended'||timer.status==='logging')return timer;
 timer.activeSince=now;timer.running=true;timer.status='running';timer.startedAt ||= new Date(now).toISOString();return syncStudyTimer(timer,now);
}
export function pauseStudyTimer(timer,now){
 syncStudyTimer(timer,now);if(!timer.running)return timer;
 closeInterval(timer,now);timer.pauseCount++;timer.status='paused';return syncStudyTimer(timer,now);
}
export function endStudyTimer(timer,now){
 syncStudyTimer(timer,now);closeInterval(timer,now);timer.status='ended';timer.endedAt ||= new Date(now).toISOString();return syncStudyTimer(timer,now);
}
export function canRecordStudy(timer){return isStudyMode(timer.mode)&&timer.elapsedSeconds>=(timer.mode==='free'?900:60);}
export function restoreStudyTimer(value,now){
 if(!value||value.version!==1)return null;
 const base=createStudyTimer({mode:value.mode,durationSeconds:value.plannedSeconds});
 if(!Number.isFinite(value.elapsedMs)||value.elapsedMs<0||!Array.isArray(value.intervals))return null;
 let end=-Infinity,total=0;
 for(const row of value.intervals){if(!Number.isFinite(row.start)||!Number.isFinite(row.end)||row.start<end||row.start<0||row.end<row.start)return null;end=row.end;total+=row.end-row.start;}
 if(Math.abs(total-value.elapsedMs)>1)return null;
 if(value.running&&(!Number.isFinite(value.activeSince)||value.activeSince<end))return null;
 Object.assign(base,structuredClone(value));return syncStudyTimer(base,now);
}
export function effectiveStudyIntervals(timer,now){
 const copy=structuredClone(timer);endStudyTimer(copy,now);return copy.intervals;
}
