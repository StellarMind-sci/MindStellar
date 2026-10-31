import {validateReminderBackup} from './reminders-backup.mjs';
import {validateSkillTreeBackup} from './skill-tree-backup.mjs';
import {
  normalizeTimetable,
  validateTimetable,
  parseAIJson,
} from './timetable-codec.mjs';
import { parsePdfFile } from './pdf-timetable-adapter.mjs';

const DAY_WORDS = {
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7,
};

const COPIED_TABLE_FIELDS = Object.freeze({
  '课程名称': 'courseName',
  课程: 'courseName',
  星期: 'weekday',
  节次: 'period',
  周次: 'weeks',
  教师: 'teacher',
  地点: 'location',
  班级: 'className',
});

function isPromise(value) {
  return value && typeof value.then === 'function';
}

function attr(source, name) {
  const match = source.match(new RegExp('\\s' + name + '\\s*=\\s*["\']([^"\']*)["\']', 'i'));
  return match ? match[1].trim() : '';
}

function textContent(source) {
  return source
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDay(value) {
  const raw = String(value || '').trim();
  if (/^[1-7]$/.test(raw)) return Number(raw);
  const chinese = raw.match(/[一二三四五六日天]/);
  return chinese ? DAY_WORDS[chinese[0]] : NaN;
}

function parsePeriodRange(value) {
  const match = String(value || '').match(/(\d{1,2})\s*(?:[-—~至到]\s*(\d{1,2}))?/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2] || match[1])];
}

function parseWeeks(value) {
  const source = String(value || '').replace(/第|周|星期/g, '').replace(/至|到|—|~/g, '-');
  const weeks = [];
  for (const part of source.split(/[,，、\s]+/).filter(Boolean)) {
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      for (let week = start; week <= end; week += 1) weeks.push(week);
    } else if (/^\d+$/.test(part)) {
      weeks.push(Number(part));
    }
  }
  return [...new Set(weeks)].sort((a, b) => a - b);
}

function cellTexts(row) {
  return [...row.matchAll(/<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)].map(match => textContent(match[1]));
}

function dataFields(row, headers = []) {
  const fields = {};
  for (const match of row.matchAll(/<([a-z0-9]+)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
    const field = attr(match[2], 'data-field');
    if (field) fields[field] = textContent(match[3]);
  }
  cellTexts(row).forEach((cell, index) => {
    const field = headers[index];
    if (field && cell) fields[field] = cell;
  });
  return fields;
}

function createCourse(rowAttrs, fields, rowText) {
  const weekday = parseDay(attr(rowAttrs, 'data-weekday') || fields.weekday
    || (rowText.match(/周([一二三四五六日天1-7])/i) || [])[1]);
  const periodRange = parsePeriodRange(attr(rowAttrs, 'data-period')
    || ((attr(rowAttrs, 'data-start-period') && attr(rowAttrs, 'data-end-period'))
      ? attr(rowAttrs, 'data-start-period') + '-' + attr(rowAttrs, 'data-end-period')
      : fields.period)
    || ((rowText.match(/(?:第)?\s*(\d{1,2})\s*[-—~至到]\s*(\d{1,2})\s*节/i) || []).slice(1).join('-')));
  const weeks = parseWeeks(attr(rowAttrs, 'data-weeks') || fields.weeks
    || ((rowText.match(/(?:第)?\s*([\d,\-—~至到，、\s]+)\s*周/i) || [])[1] || ''));
  const courseName = fields.courseName || fields.name
    || textContent(rowText.replace(/周[一二三四五六日天1-7]/i, ''));
  const periodStart = periodRange ? periodRange[0] : NaN;
  const periodEnd = periodRange ? periodRange[1] : NaN;
  if (!courseName || !Number.isInteger(weekday) || !periodRange || weeks.length === 0) {
    throw new Error('网页课表行缺少课程名称、星期、节次或周次');
  }
  return {
    courseName,
    teacher: fields.teacher || '',
    location: fields.location || '',
    weekday,
    startPeriod: periodStart,
    endPeriod: periodEnd,
    startTime: fields.startTime || '',
    endTime: fields.endTime || '',
    weeks,
    weekType: fields.weekType || 'all',
    className: fields.className || '',
    note: fields.note || '',
  };
}

export function parseHtmlTimetable(html, now = new Date().toISOString()) {
  if (typeof html !== 'string' || !html.trim()) {
    throw new Error('网页课表内容为空，请粘贴表格或上传 HTML');
  }
  const tableMatch = html.match(/<table\b([^>]*)>([\s\S]*?)<\/table>/i);
  const tableAttrs = tableMatch ? tableMatch[1] : '';
  const tableBody = tableMatch ? tableMatch[2] : html;
  const semesterName = attr(tableAttrs, 'data-semester-name')
    || textContent((html.match(/<caption\b[^>]*>([\s\S]*?)<\/caption>/i) || [])[1] || '')
    || '导入学期';
  const rawRows = [...tableBody.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(match => cellTexts(match[1]));
  if (rawRows.some(row => row.some(cell => ['课程名称','课程名','课程','标题'].includes(cell)))) {
    const parsed = parseImportRows(rawRows, {name:semesterName});
    return normalizeTimetable({...parsed, semester:{name:semesterName},courses:parsed.courses.map(c=>({...c,createdAt:now,updatedAt:now}))},now);
  }
  const courses = [];
  let copiedHeaders = [];
  for (const match of tableBody.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)) {
    const rowAttrs = match[1];
    const row = match[2];
    const cells = cellTexts(row);
    const headers = cells.map(cell => COPIED_TABLE_FIELDS[cell] || '');
    if (headers.some(Boolean) && /<th\b/i.test(row)) {
      copiedHeaders = headers;
      continue;
    }
    const fields = dataFields(row, copiedHeaders);
    const rowText = textContent(row);
    const hasCourseMarker = attr(rowAttrs, 'data-weekday') || fields.courseName
      || /周[一二三四五六日天1-7]/.test(rowText);
    if (!hasCourseMarker) continue;
    courses.push(createCourse(rowAttrs, fields, rowText));
  }
  if (!courses.length) throw new Error('没有识别到网页课表行，请复制包含表格内容的页面');
  return normalizeTimetable({
    schema: 'mindstellar.timetable.v1',
    semester: { name: semesterName },
    courses,
  }, now);
}

function toSuccess(source, value, now) {
  const timetable = value && value.timetable ? value.timetable : value;
  const validation = validateTimetable(timetable);
  if (!validation.valid) throw new Error(validation.reason);
  return {
    ok: true,
    source,
    timetable: normalizeTimetable(validation.timetable, now),
    ...(value && value.warnings ? { warnings: value.warnings } : {}),
  };
}

function toError(source, error) {
  return {
    ok: false,
    source,
    error: error instanceof Error ? error.message : String(error),
  };
}

function safelyParse(source, parser, input, now) {
  try {
    const value = parser(input, now);
    if (isPromise(value)) {
      return value.then(result => toSuccess(source, result, now)).catch(error => toError(source, error));
    }
    return toSuccess(source, value, now);
  } catch (error) {
    return toError(source, error);
  }
}

export function createTimetableImporter(options = {}) {
  const parseHtml = options.parseHtml || parseHtmlTimetable;
  const parsePdf = options.parsePdf || parsePdfFile;
  const parseAI = options.parseAI || parseAIJson;
  return {
    fromHtml: (text, now) => safelyParse('html', parseHtml, text, now || new Date().toISOString()),
    fromPdf: (file, now) => safelyParse('pdf', parsePdf, file, now || new Date().toISOString()),
    fromAI: (text, now) => safelyParse('ai', parseAI, text, now || new Date().toISOString()),
  };
}

// Shared import model. All parsers produce validated data before any state changes.
import { createPlan, normalizeWorkspace, copyLegacySemesterToPlan } from './timetable-workspace.mjs';
import { normalizeClock, parseWeekText } from './timetable-layout.mjs';
export const IMPORT_FIELDS = {courseName:'课程名称',weekday:'星期',period:'节次',weeks:'周次',teacher:'教师',location:'地点',startTime:'开始时间',endTime:'结束时间',className:'班级',note:'备注'};
const aliases = {...COPIED_TABLE_FIELDS,'标题':'courseName','课程名':'courseName','上课星期':'weekday','上课节次':'period','教学周':'weeks','上课周次':'weeks','任课教师':'teacher','上课地点':'location','教室':'location','开始时间':'startTime','结束时间':'endTime','备注':'note'};
export function inferImportMapping(row) { return Object.fromEntries(Object.entries(IMPORT_FIELDS).map(([key])=>[key,row.findIndex(value=>aliases[String(value).trim()]===key)])); }
function importWeeks(value) {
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
export function validateImportPlan(value){
 if(!value||typeof value.name!=='string'||!Array.isArray(value.cards))throw new Error('备份缺少计划名称或时间卡');
 const max=Number(value.weekCount||20);if(!Number.isInteger(max)||max<1||max>52)throw new Error('备份计划周数无效');
 for(const card of value.cards){
  if(!card||typeof card.title!=='string'||!card.title.trim()||!Array.isArray(card.weekdays)||!card.weekdays.length||card.weekdays.some(d=>!Number.isInteger(d)||d<1||d>7))throw new Error('备份时间卡名称或星期无效');
  if(card.startTime)normalizeClock(card.startTime);if(card.endTime)normalizeClock(card.endTime);
  if(card.startTime&&card.endTime&&card.startTime>=card.endTime)throw new Error('备份时间卡时间范围无效');
  if(card.weekRule?.mode==='custom'&&(!Array.isArray(card.weekRule.weeks)||!card.weekRule.weeks.length||card.weekRule.weeks.some(w=>!Number.isInteger(w)||w<1||w>max)))throw new Error('备份时间卡周次无效');
 }
 return createPlan(value);
}
export function readImportBackup(text){
 const data=JSON.parse(text);
 if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('无效备份文件');
 if(data.schema==='mindstellar.timetable.v1')return {timetable:normalizeTimetable(data),plans:[]};
 if(Array.isArray(data.cards))return {plans:[validateImportPlan(data)]};
 if(![1,2].includes(data.version)||!data.goals||!Array.isArray(data.events)||!Array.isArray(data.tasks)||!Array.isArray(data.sessions))throw new Error('不是完整的 MindStellar 数据备份');
 for(const key of ['events','sessions','tasks'])if(data[key]!==undefined&&!Array.isArray(data[key]))throw new Error('备份字段 '+key+' 必须为数组');
 if(data.timetable&&(!Array.isArray(data.timetable.plans??[])||!Array.isArray(data.timetable.courses??[])||!Array.isArray(data.timetable.semesters??[])))throw new Error('备份课表结构无效');
 const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
 for(const key of ['tasks','sessions','events','spHistory','sleepRecords','exerciseRecords','keyDates','promptTemplates']){
  if(data[key]===undefined)continue;
  if(!Array.isArray(data[key])||data[key].some(v=>!object(v)))throw new Error('备份 '+key+' 记录格式无效');
 }
 for(const key of ['goals','streak','skillProgress','dayRecords','weeklyExtensionCount','settings'])if(data[key]!==undefined&&!object(data[key]))throw new Error('备份 '+key+' 必须为对象');
 for(const task of data.tasks)if(typeof task.title!=='string'||!task.title.trim()||(task.deadline!=null&&typeof task.deadline!=='string'))throw new Error('备份任务名称或日期无效');
 for(const session of data.sessions)if(typeof session.startAt!=='string'||!Number.isFinite(Date.parse(session.startAt))||!Number.isFinite(session.durationSec)||session.durationSec<0||!Number.isFinite(session.focus)||session.focus<0||session.focus>5||(session.skillNodes!==undefined&&!Array.isArray(session.skillNodes)))throw new Error('备份学习记录时间或专注度无效');
 for(const session of data.sessions)if((session.mode!==undefined&&typeof session.mode!=='string')||(session.log!==undefined&&typeof session.log!=='string')||session.skillNodes?.some(id=>typeof id!=='string'))throw new Error('备份学习记录模式、日志或技能标识无效');
 for(const event of data.events)if(typeof event.title!=='string'||typeof event.date!=='string'||!Number.isFinite(Date.parse(event.date))||(event.records!==undefined&&(!Array.isArray(event.records)||event.records.some(record=>!object(record)||typeof record.text!=='string'))))throw new Error('备份事务名称、日期或记录无效');
 for(const key of ['dailyHours','dailyTasks'])if(!Number.isFinite(data.goals[key])||data.goals[key]<0)throw new Error('备份学习目标无效');
 if(data.streak)for(const key of ['protectedDates','repairedDates'])if(data.streak[key]!==undefined&&!Array.isArray(data.streak[key]))throw new Error('备份连续学习记录无效');
 for(const key of ['skillProgress','dayRecords'])if(data[key]&&Object.values(data[key]).some(v=>!object(v)))throw new Error('备份 '+key+' 内容无效');
 validateReminderBackup(data);
 validateSkillTreeBackup(data);
 const plans=(data.timetable?.plans||[]).map(validateImportPlan);
 for(const semester of data.timetable?.semesters||[]){const courses=(data.timetable.courses||[]).filter(c=>c.semesterId===semester.id);if(courses.length){const timetable=normalizeTimetable({schema:'mindstellar.timetable.v1',semester,courses});plans.push(copyLegacySemesterToPlan({semesters:[timetable.semester],courses:timetable.courses},semester.id));}}
 return {data,plans};
}
export function applyImportToPlan(state,timetable,mode,{planId,startDate,periods}={}){
 if(!['append','replace-semester','new'].includes(mode))throw new Error('无效导入方式');
 const incoming=normalizeTimetable(timetable);if(!incoming.courses.length)throw new Error('没有课程可导入');
 const next=JSON.parse(JSON.stringify(state));next.timetable=normalizeWorkspace(next.timetable||{});
 let target=next.timetable.plans.find(p=>p.id===(planId||next.timetable.selectedPlanId));
 if(!target||mode==='new'){target=createPlan({id:'import-'+crypto.randomUUID(),name:incoming.semester.name,startDate:startDate||incoming.semester.startDate,weekCount:Math.max(...incoming.courses.flatMap(c=>c.weeks)),cards:[]});next.timetable.plans.push(target);}
 const slots=periods||target.timeline;
 const cards=incoming.courses.map(c=>{
  const startTime=c.startTime||slots[c.startPeriod-1]?.startTime||'',endTime=c.endTime||slots[c.endPeriod-1]?.endTime||'';
  if(!startTime||!endTime)throw new Error(c.courseName+'：请补全第 '+c.startPeriod+'-'+c.endPeriod+' 节的时间');
  if(normalizeClock(startTime)>=normalizeClock(endTime))throw new Error(c.courseName+'：时间范围无效');
  const weeks=c.weeks.filter(w=>c.weekType==='odd'?w%2===1:c.weekType==='even'?w%2===0:true);
  if(!weeks.length)throw new Error(c.courseName+'：没有有效周次');
  return {id:'import-card-'+crypto.randomUUID(),type:'course',title:c.courseName,teacher:c.teacher,location:c.location,className:c.className,note:c.note,startTime,endTime,weekdays:[c.weekday],weekRule:{mode:'custom',weeks}};
 });
 target.weekCount=Math.max(target.weekCount,...cards.flatMap(c=>c.weekRule.weeks));
 target.cards=mode==='replace-semester'?target.cards.filter(c=>c.type!=='course').concat(cards):target.cards.concat(cards);
 if(startDate)target.startDate=startDate;
 next.timetable.selectedPlanId=target.id;next.timetable=normalizeWorkspace(next.timetable);
 return next;
}
export function parseImportGrid(rows,options={}){
 const header=rows.findIndex(row=>row.filter(value=>/^(?:星期|周)[一二三四五六日天]$/.test(String(value).trim())).length>=2);
 if(header<0)throw new Error('未找到星期列，请选择课程明细表或使用 AI 导入');
 const courses=[];
 for(let i=header+1;i<rows.length;i++)for(let j=0;j<rows[header].length;j++){
  if(!/^(?:星期|周)[一二三四五六日天]$/.test(String(rows[header][j]).trim()))continue;
  const text=String(rows[i][j]||'').trim();if(!text||/^[-—\s]+$/.test(text))continue;
  const chunks=text.split(/\n\s*\n/).filter(Boolean);
  for(const chunk of chunks){
   const weeks=[...chunk.matchAll(/(?:第)?([\d,，、\s\-—~至到]+)周\s*(?:[（(]?([单双])(?:周)?[)）]?)?/g)];
   if(weeks.length!==1)throw new Error('第 '+(i+1)+' 行课程周次不明确，请使用课程明细表或 AI 导入');
   const period=chunk.match(/(?:第)?(\d{1,2})(?:\s*[-—~至到]\s*(\d{1,2}))?\s*节/);
   const rowPeriod=parsePeriodRange(rows[i].find((v,k)=>k<j&&/^第?\s*\d{1,2}(?:\s*[-—~至到]\s*\d{1,2})?\s*节?$/.test(String(v).trim())));
   const range=period?[Number(period[1]),Number(period[2]||period[1])]:rowPeriod;
   if(!range)throw new Error('第 '+(i+1)+' 行缺少节次');
   const lines=chunk.split(/\n/).map(v=>v.trim()).filter(Boolean);
   const name=lines[0].replace(/^课程(?:名称)?[:：]\s*/,'');
   if(!name||name===weeks[0][0])throw new Error('课程名称不明确');
   const field=label=>(chunk.match(new RegExp('(?:'+label+')[:：]\\s*([^\\n]+)'))||[])[1]||'';
   courses.push({courseName:name,weekday:parseDay(rows[header][j]),startPeriod:range[0],endPeriod:range[1],weeks:importWeeks(weeks[0][1]+(weeks[0][2]||'')),teacher:field('教师|任课教师|老师'),location:field('地点|教室|上课地点'),note:lines.slice(1).join('\n')});
  }
 }
 if(!courses.length)throw new Error('表格没有课程');
 return normalizeTimetable({schema:'mindstellar.timetable.v1',semester:{name:options.name||'导入学期'},courses});
}
