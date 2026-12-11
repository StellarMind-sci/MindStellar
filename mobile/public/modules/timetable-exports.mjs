import {PDFDocument} from 'pdf-lib';
import ExcelJS from 'exceljs/dist/exceljs.min.js';
import {renderTimetableImage} from './timetable-image.mjs';
import {safeFilename,buildPlanExport} from './timetable-share.mjs';
import {clampSelectedWeek} from './timetable-workspace.mjs';
import {clockMinutes,compactWeeks,parseDate} from './timetable-layout.mjs';

const MIME={png:'image/png',pdf:'application/pdf',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',json:'application/json'};
const DAYS=['周一','周二','周三','周四','周五','周六','周日'];
const text=value=>{const s=String(value??'');if(s.length>32767)throw new Error('Excel 单元格文字超过 32767 字符，请改用 JSON 导出完整资料');return s;};
const time=value=>{try{return clockMinutes(value)/1440;}catch{return text(value);}};
function date(value){const d=parseDate(value);return d?new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())):text(value);}
function formatSheet(sheet,headers,widths,plan){
 sheet.columns=widths.map(width=>({width}));sheet.mergeCells(1,1,1,headers.length);sheet.getCell('A1').value=text(plan.name);sheet.getRow(1).height=34;sheet.getCell('A1').font={name:'Microsoft YaHei',size:18,bold:true,color:{argb:'FF315A3D'}};
 sheet.getRow(2).values=['开始日期',date(plan.startDate),'周数',plan.weekCount,'结束日期',date(plan.endDate)];sheet.getCell('B2').numFmt='yyyy-mm-dd';sheet.getCell('F2').numFmt='yyyy-mm-dd';
 sheet.getRow(3).values=['完整时间表资料；包含卡面隐藏字段。'];sheet.getRow(3).font={name:'Microsoft YaHei',size:10,color:{argb:'FF72816F'}};
 sheet.getRow(5).values=headers;sheet.getRow(5).height=26;
 sheet.getRow(5).eachCell(cell=>{cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF50795D'}};cell.font={name:'Microsoft YaHei',size:11,bold:true,color:{argb:'FFFFFFFF'}};cell.alignment={vertical:'middle'};});
 sheet.views=[{state:'frozen',ySplit:5}];sheet.autoFilter={from:{row:5,column:1},to:{row:Math.max(5,sheet.rowCount),column:headers.length}};
 sheet.pageSetup={orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0};sheet.pageSetup.printTitlesRow='1:5';
}
function styleRows(sheet){for(let i=6;i<=sheet.rowCount;i++){const row=sheet.getRow(i);let lines=1;row.eachCell(cell=>{cell.font={name:'Microsoft YaHei',size:11,color:{argb:'FF253C2C'}};cell.alignment={vertical:'top',wrapText:true};if(i%2===0)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF1F5EE'}};lines=Math.max(lines,Math.ceil(String(cell.value??'').length/Math.max(8,sheet.getColumn(cell.col).width-2)));});row.height=Math.min(300,Math.max(30,lines*16+10));}sheet.autoFilter.to.row=Math.max(5,sheet.rowCount);}
async function excel(plan){
 const workbook=new ExcelJS.Workbook();workbook.creator='知星 MindStellar';workbook.created=new Date();
 const cards=workbook.addWorksheet('时间卡');formatSheet(cards,['标题','类型','星期','开始时间','结束时间','周次规则','周次','地点','教师','班级','参与者','类别','备注','ID','颜色','例外记录（JSON）','显示设置（JSON）','创建时间','更新时间'],[28,12,20,13,13,13,24,24,18,20,22,16,40,28,14,42,42,26,26],plan);
 for(const card of plan.cards){const row=cards.addRow([text(card.title),card.type==='course'?'课程':'通用安排',card.weekdays.map(d=>DAYS[d-1]).join('、'),time(card.startTime),time(card.endTime),({all:'每周',odd:'单周',even:'双周',custom:'自定义'})[card.weekRule.mode],compactWeeks(card.weekRule.weeks),text(card.location),text(card.teacher),text(card.className),text(card.participants),text(card.category),text(card.note),text(card.id),text(card.color),text(JSON.stringify(card.exceptions)),text(JSON.stringify(card.display)),text(card.createdAt),text(card.updatedAt)]);row.getCell(4).numFmt='hh:mm';row.getCell(5).numFmt='hh:mm';}
 styleRows(cards);
 const timeline=workbook.addWorksheet('时间轴');formatSheet(timeline,['序号','名称','开始时间','结束时间','隐藏','ID'],[10,28,16,16,12,32],plan);
 plan.timeline.forEach((slot,index)=>{const row=timeline.addRow([index+1,text(slot.label),time(slot.startTime),time(slot.endTime),slot.hidden?'是':'否',text(slot.id)]);row.getCell(3).numFmt='hh:mm';row.getCell(4).numFmt='hh:mm';});styleRows(timeline);
 const raw=workbook.addWorksheet('完整数据');raw.columns=[{header:'分段序号',width:12},{header:'完整计划 JSON（按序拼接）',width:100}];raw.views=[{state:'frozen',ySplit:1}];
 const serialized=JSON.stringify(plan);let index=0;
 for(let offset=0;offset<serialized.length;){let end=Math.min(offset+30000,serialized.length);const last=serialized.charCodeAt(end-1);if(end<serialized.length&&last>=0xD800&&last<=0xDBFF)end--;raw.addRow([++index,serialized.slice(offset,end)]);offset=end;}
 return new Blob([await workbook.xlsx.writeBuffer()],{type:MIME.xlsx});
}
export async function buildTimetableFile(plan,week,format,{renderImage=renderTimetableImage}={}){
 if(!Object.hasOwn(MIME,format))throw new Error('不支持的导出格式');
 if(!plan||!Array.isArray(plan.cards))throw new Error('没有可导出的时间表');
 const selectedWeek=clampSelectedWeek(week,plan.weekCount),base=safeFilename(plan.name);
 if(format==='json'){const json=buildPlanExport(plan);return {blob:new Blob([json.data],{type:MIME.json}),filename:json.filename,format};}
 if(format==='xlsx')return {blob:await excel(plan),filename:base+'.xlsx',format};
 const previewBlob=await renderImage(plan,selectedWeek);
 if(format==='png')return {blob:previewBlob,previewBlob,filename:base+'-第'+selectedWeek+'周.png',format};
 const document=await PDFDocument.create();document.setTitle(plan.name);document.setCreator('知星 MindStellar');
 const image=await document.embedPng(await previewBlob.arrayBuffer());
 const width=842,height=width*image.height/image.width,page=document.addPage([width,height]);
 page.drawImage(image,{x:0,y:0,width,height});
 return {blob:new Blob([await document.save()],{type:MIME.pdf}),previewBlob,filename:base+'-第'+selectedWeek+'周.pdf',format};
}
