import { normalizeTimetable } from './timetable-codec.mjs';
import { normalizeClock, parseWeekText } from './timetable-layout.mjs';

const DAY_WORDS = {
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7,
};

export const COPIED_TABLE_FIELDS = Object.freeze({
  '课程名称': 'courseName',
  课程: 'courseName',
  星期: 'weekday',
  节次: 'period',
  周次: 'weeks',
  教师: 'teacher',
  地点: 'location',
  班级: 'className',
});

export function parseDay(value) {
  const raw = String(value || '').trim();
  if (/^[1-7]$/.test(raw)) return Number(raw);
  const chinese = raw.match(/[一二三四五六日天]/);
  return chinese ? DAY_WORDS[chinese[0]] : NaN;
}

export function parsePeriodRange(value) {
  const match = String(value || '').match(/(\d{1,2})\s*(?:[-—~至到]\s*(\d{1,2}))?/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2] || match[1])];
}

export const IMPORT_FIELDS = {courseName:'课程名称',weekday:'星期',period:'节次',weeks:'周次',teacher:'教师',location:'地点',startTime:'开始时间',endTime:'结束时间',className:'班级',note:'备注'};
const aliases = {...COPIED_TABLE_FIELDS,'标题':'courseName','课程名':'courseName','上课星期':'weekday','上课节次':'period','教学周':'weeks','上课周次':'weeks','任课教师':'teacher','上课地点':'location','教室':'location','开始时间':'startTime','结束时间':'endTime','备注':'note'};
export function inferImportMapping(row) { return Object.fromEntries(Object.entries(IMPORT_FIELDS).map(([key])=>[key,row.findIndex(value=>aliases[String(value).trim()]===key)])); }
export function importWeeks(value) {
 const text=String(value).trim(), odd=/单/.test(text), even=/双/.test(text);
 const clean=text.replace(/第|周|星期|单|双|\(|\)|（|）/g,'').replace(/[~～—–]|至|到/g,'-').trim();
 return parseWeekText(clean,52).filter(week=>!odd&&!even || odd&&week%2===1 || even&&week%2===0);
}
function importTime(value) {
 if(value===''||value==null)return '';
 if(value instanceof Date){if(!Number.isFinite(value.getTime()))throw new Error('Excel 时间无效');return String(value.getUTCHours()).padStart(2,'0')+':'+String(value.getUTCMinutes()).padStart(2,'0');}
 if(typeof value==='number'&&value>=0&&value<1){const n=Math.round(value*1440);return normalizeClock(Math.floor(n/60)+':'+String(n%60).padStart(2,'0'));}
 return normalizeClock(value);
}
export function parseImportRows(rows, options={}) {
 const header=options.headerRow??rows.findIndex(row=>row.some(v=>['课程名称','课程','课程名','标题'].includes(String(v).trim())));
 if(header<0)throw new Error('没有找到表头，请选择表头行并匹配字段');
 const mapping=options.mapping||inferImportMapping(rows[header]);
 const courses=[];
 for(let i=header+1;i<rows.length;i++){
  const row=rows[i];if(!row.some(v=>v!==''&&v!=null))continue;
  const read=key=>mapping[key]>=0?row[mapping[key]]??'':'';
  try{
   if(!String(read('courseName')).trim())throw new Error('缺少课程名称');
   const days=String(read('weekday')).split(/[、,，]/).map(parseDay);
   if(days.some(d=>!Number.isInteger(d)))throw new Error('星期必须为周一到周日或 1-7');
   const periods=parsePeriodRange(read('period'));
   const startTime=importTime(read('startTime')),endTime=importTime(read('endTime'));
   if(!periods&&(!startTime||!endTime))throw new Error('需要节次或完整的开始、结束时间');
   if(startTime&&endTime&&startTime>=endTime)throw new Error('结束时间必须晚于开始时间');
   for(const weekday of days)courses.push({courseName:String(read('courseName')).trim(),weekday,startPeriod:periods?.[0]||1,endPeriod:periods?.[1]||1,weeks:importWeeks(read('weeks')),weekType:'all',teacher:String(read('teacher')),location:String(read('location')),startTime,endTime,className:String(read('className')),note:String(read('note'))});
  }catch(error){throw new Error('第 '+(i+1)+' 行：'+error.message);}
 }
 if(!courses.length)throw new Error('没有课程数据');
 return normalizeTimetable({schema:'mindstellar.timetable.v1',semester:{name:options.name||'导入学期'},courses});
}
