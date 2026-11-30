import {normalizeTimetable} from './timetable-codec.mjs';
import {ACADEMIC_SCHOOLS} from '../academic-bridge/schools.mjs';
import {academicClock,academicPeriods} from '../academic-bridge/periods.mjs';
export {ACADEMIC_SCHOOLS};
export function parseAcademicCapture(input){
 if(input?.schema!=='mindstellar.academic.capture.v2'||input.adapterId!=='eams-course-table'||input.adapterVersion!=='1.0.0')throw new Error('教务文件版本不受支持，请更新助手后重新读取');
 let school=ACADEMIC_SCHOOLS.find(s=>s.id===input.schoolId&&s.origin===input.source?.origin);
 if(!school&&input.schoolId==='generic-eams'){
  let origin;try{origin=new URL(input.source?.origin);}catch{}
  if(origin?.protocol==='https:'&&!origin.username&&!origin.password&&origin.origin===input.source.origin){
   school={id:'eams:'+origin.origin,name:'教务课表（系统通用适配，学校未实测）'};
  }
 }
 if(!school||!input.source.accountKey||!input.source.semesterId)throw new Error('教务来源不完整，请重新读取');
 if(String(input.semester?.id)!==String(input.source.semesterId))throw new Error('课表学期与来源不一致');
 if(!Array.isArray(input.activities)||!input.activities.length||input.activities.length>5000)throw new Error('没有可导入课程，请确认登录状态及所选学期');
 const periods=academicPeriods(input.periods),courses=[],courseRefs=[],warnings=[];
 const lessonIds=new Set(input.activities.map(a=>String(a.lessonId)));
 if(!Array.isArray(input.lessonIds)||input.lessonIds.some(id=>!lessonIds.has(String(id))))throw new Error('部分课程没有排课明细，不能完整导入；请核对学校课表');
 const declared=new Set(input.lessonIds.map(String));
 for(let index=0;index<input.activities.length;index++){
  const a=input.activities[index],label='第 '+(index+1)+' 条课程';
  if(!a||!a.lessonId||!declared.has(String(a.lessonId))||typeof a.courseName!=='string'||!a.courseName.trim())throw new Error(label+'名称或来源无效');
  if(!Array.isArray(a.weekIndexes)||!a.weekIndexes.length||a.weekIndexes.some(w=>!Number.isInteger(w)||w<1||w>52))throw new Error(label+'周次无效，请核对原课表');
  const start=Number(a.startUnit),end=Number(a.endUnit);
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>20)throw new Error(label+'节次无效');
  const units=Array.isArray(a.units)?a.units:Array.from({length:end-start+1},(_,i)=>start+i);
  if(!units.length||units.some(u=>!Number.isInteger(u)||u<1||u>20)||new Set(units).size!==units.length)throw new Error(label+'节次无效');
  const groups=[];for(const u of [...units].sort((a,b)=>a-b)){const last=groups.at(-1);if(last&&last.at(-1)+1===u)last.push(u);else groups.push([u]);}
  for(const group of groups){
   const from=group[0],to=group.at(-1),split=groups.length>1;
   const startTime=academicClock(split?periods.find(p=>p.index===from)?.startTime:a.startTime);
   const endTime=academicClock(split?periods.find(p=>p.index===to)?.endTime:a.endTime);
   if((startTime&&!endTime)||(!startTime&&endTime)||(startTime&&startTime>=endTime))throw new Error(label+'时间范围无效');
   const room=a.room==null?'':String(a.room),teacher=Array.isArray(a.teachers)?a.teachers.map(String).join('、'):'';
   const note=[a.lessonRemark,a.campus?'校区：'+a.campus:'',input.attendance?.includes(a.lessonId)?'教务标注免听':''].filter(Boolean).join('；');
   courses.push({courseName:a.courseName,weekday:a.weekday,startPeriod:from,endPeriod:to,weeks:a.weekIndexes,weekType:'all',startTime,endTime,teacher,location:room,className:a.lessonName||'',note});
   courseRefs.push({group:String(a.lessonId),row:index});
   if(!room)warnings.push(label+'地点未提供，请核对');
   if(!startTime||!endTime)warnings.push(label+'时间未提供，请补全');
  }
 }
 if(!input.semester.startDate)warnings.push('第一教学周日期未知，请填写');
 // Simultaneous activities may be different lab groups. Keep every row and ask the user.
 if(courses.some((a,i)=>courses.slice(i+1).some(b=>a.courseName===b.courseName&&a.weekday===b.weekday&&a.startPeriod===b.startPeriod&&a.weeks.some(w=>b.weeks.includes(w))&&a.location!==b.location)))warnings.push('同一课程在相同时间列出多个教室，请核对实验分组；全部记录已保留');
 return {
  timetable:normalizeTimetable({schema:'mindstellar.timetable.v1',semester:input.semester,courses}),
  source:{id:[school.id,input.source.accountKey,input.source.semesterId].join(':'),schoolId:school.id,label:school.name,adapterId:input.adapterId,adapterVersion:input.adapterVersion,semesterId:String(input.source.semesterId),capturedAt:input.source.capturedAt||''},
  courseRefs,periods,warnings:[...new Set(warnings)]
 };
}
