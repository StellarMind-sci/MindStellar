import { normalizeTimetable } from './timetable-codec.mjs';
import { parseWeekText } from './timetable-layout.mjs';
import { parseImportRows } from './timetable-import-rows.mjs';

const DAY_WORDS = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 };

function parseWeeks(value) {
 const raw=String(value||'');
 const clean=raw.replace(/第|周|星期|单|双|[（()）]/g,'').replace(/至|到|—|~/g,'-').trim();
 return parseWeekText(clean,52).filter(w=>/单/.test(raw)?w%2===1:/双/.test(raw)?w%2===0:true);
}

function parsePdfCourseLine(line) {
  const match = line.match(/周([一二三四五六日天1-7])\s*第?\s*(\d{1,2})(?:\s*[-—~至到]\s*(\d{1,2}))?\s*节\s+(.+)/i);
  if (!match) return null;
  const weekday = /^[1-7]$/.test(match[1]) ? Number(match[1]) : DAY_WORDS[match[1]];
  const fields = match[4].split('|').map(part => part.trim());
  const weeks = parseWeeks(fields[3] || '');
  if (!fields[0] || !weeks.length) {
    throw new Error('PDF 课程行缺少课程名称或周次：' + line);
  }
  return {
    courseName: fields[0],
    teacher: fields[1] || '',
    location: fields[2] || '',
    weekday,
    startPeriod: Number(match[2]),
    endPeriod: Number(match[3] || match[2]),
    weeks,
    weekType: 'all',
    startTime: '',
    endTime: '',
    className: '',
    note: '',
  };
}

export function parsePdfTimetableText(text, now = new Date().toISOString()) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('PDF 没有可读取的文字，请确认文件不是空白扫描件');
  }
  const semesterName = (text.match(/学期\s*[:：]\s*([^\s|]+)/i) || [])[1]?.trim() || '导入学期';
  const courses = [];
  const courseLines = text
    .replace(/\r?\n/g, ' ')
    .split(/(?=周[一二三四五六日天1-7]\s*第?\s*\d{1,2}(?:\s*[-—~至到]\s*\d{1,2})?\s*节)/i)
    .map(item => item.trim())
    .filter(item => /周[一二三四五六日天1-7]\s*第?\s*\d{1,2}(?:\s*[-—~至到]\s*\d{1,2})?\s*节/i.test(item));
  for (const line of courseLines) {
    const course = parsePdfCourseLine(line);
    if (course) courses.push(course);
  }
  if (!courses.length) {
    throw new Error('未识别到 PDF 课表文字；扫描 PDF 暂需 OCR，请使用文字型 PDF');
  }
  return normalizeTimetable({
    schema: 'mindstellar.timetable.v1',
    semester: { name: semesterName },
    courses,
  }, now);
}

async function extractPdfData(file, pdfjs) {
  if (!file || typeof file.arrayBuffer !== 'function') {
    throw new Error('PDF 文件不可读取');
  }
  if (!pdfjs || typeof pdfjs.getDocument !== 'function') {
    throw new Error('PDF.js 未加载，请使用文字型 PDF 或稍后重试');
  }
  const data = await file.arrayBuffer();
  const document = await pdfjs.getDocument({ data }).promise;
  const pages = [], itemsByPage=[];
  try {
  if(document.numPages>100)throw new Error('PDF 超过 100 页，请只保留课表页');
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    itemsByPage.push(content.items);
    pages.push(content.items.map(item => {
      const text = item.str || '';
      return text + (item.hasEOL ? '\n' : ' ');
    }).join('').trim());
  }
  return {text:pages.join('\n'),itemsByPage};
  } finally {await document.destroy?.();}
}


async function extractPdfText(file,pdfjs){return (await extractPdfData(file,pdfjs)).text;}
function tableRows(itemsByPage){
 const result=[];let headers=null;
 for(const items of itemsByPage){
  const lines=[];
  for(const item of items){if(!item.str?.trim()||!item.transform)continue;const y=item.transform[5],x=item.transform[4];let line=lines.find(l=>Math.abs(l.y-y)<3);if(!line){line={y,items:[]};lines.push(line);}line.items.push({x,text:item.str.trim()});}
  lines.sort((a,b)=>b.y-a.y);
  for(const line of lines){line.items.sort((a,b)=>a.x-b.x);const texts=line.items.map(i=>i.text);
   if(texts.some(t=>['课程名称','课程名','课程','标题'].includes(t))&&texts.includes('星期')){headers=line.items;if(!result.length)result.push(texts);continue;}
   if(!headers)continue;
   const row=headers.map(()=>[]);
   for(const item of line.items){let column=0;for(let i=1;i<headers.length;i++)if(item.x>=headers[i].x-8)column=i;row[column].push(item.text);}
   const values=row.map(v=>v.join(' '));if(values.every(v=>!v))continue;
   // Ignore standalone page numbers; never skip a populated course row.
   if(values.filter(Boolean).length===1&&/^\d+$/.test(values.find(Boolean)))continue;
   result.push(values);
  }
 }
 return result;
}
export async function parsePdfFile(file, now = new Date().toISOString(), pdfjs = globalThis.pdfjsLib) {
 const {text,itemsByPage}=await extractPdfData(file,pdfjs);
 const rows=tableRows(itemsByPage);
 if(rows.length>1)return parseImportRows(rows,{name:'PDF 导入学期'});
 return parsePdfTimetableText(text,now);
}
export { extractPdfText };
