import {saveAdvisorFile,getAttachmentFormat,getAttachmentBlob} from './ai-advisor-attachments.mjs';
export const ADVISOR_FILE_TOOLS=[{type:'function',function:{name:'create_file',description:'生成真实可下载文件。Office 使用结构化 sheets/slides；PPT 支持 images 授权附件图片、charts 原生图表、tables 可编辑表格，位置 x/y/w/h 单位英寸，页面 13.333×7.5，图片使用本会话附件目录中的 attachmentId（id 或 localId），为素材留出正文空间；文本使用 content；任意代码或配置文件使用 format=text 并保留对应文件扩展名。仅保存本地文件，不自动打开或执行。',parameters:{type:'object',properties:{filename:{type:'string'},format:{type:'string',enum:['text','txt','md','csv','json','html','docx','xlsx','pptx','pdf']},title:{type:'string'},content:{type:'string'},sheets:{type:'array',items:{type:'object',properties:{name:{type:'string'},rows:{type:'array',items:{type:'array',items:{type:['string','number','boolean','null']}}}},required:['name','rows'],additionalProperties:false}},slides:{type:'array',items:{type:'object',properties:{title:{type:'string'},body:{type:'string'}},required:['title','body'],additionalProperties:false}}},required:['filename','format'],additionalProperties:false}}}];
// All coordinates are inches on a 13.333 x 7.5 wide slide. Never accept paths or URLs.
const boxSchema={x:{type:'number',minimum:0},y:{type:'number',minimum:0},w:{type:'number',exclusiveMinimum:0},h:{type:'number',exclusiveMinimum:0}};
const objectSchema=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const slideProperties=ADVISOR_FILE_TOOLS[0].function.parameters.properties.slides.items.properties;
slideProperties.images={type:'array',maxItems:20,items:objectSchema({attachmentId:{type:'string',description:'本会话授权附件的 id 或 localId; never a URL or path'},...boxSchema})};
slideProperties.charts={type:'array',maxItems:20,items:objectSchema({type:{type:'string',enum:['bar','line','pie','doughnut','area']},...boxSchema,series:{type:'array',minItems:1,maxItems:20,items:objectSchema({name:{type:'string'},labels:{type:'array',minItems:1,maxItems:500,items:{type:'string'}},values:{type:'array',minItems:1,maxItems:500,items:{type:'number'}}})}})};
slideProperties.tables={type:'array',maxItems:20,items:objectSchema({...boxSchema,rows:{type:'array',minItems:1,maxItems:100,items:{type:'array',minItems:1,maxItems:20,items:{type:['string','number']}}}})};
function checkCancellation(signal){if(signal?.aborted)throw new DOMException('文件生成已取消','AbortError');}
function strictObject(value,keys){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!keys.includes(k)))throw Error('幻灯片素材参数无效');}
function geometry(item){const {x,y,w,h}=item;if(![x,y,w,h].every(Number.isFinite)||x<0||y<0||w<=0||h<=0||x+w>13.334||y+h>7.5)throw Error('幻灯片素材尺寸无效');return {x,y,w,h};}
function list(value){if(value===undefined)return [];if(!Array.isArray(value)||value.length>20)throw Error('每页素材数量不得超过 20');return value;}
function chartSeries(chart){
 if(!['bar','line','pie','doughnut','area'].includes(chart.type)||!Array.isArray(chart.series)||!chart.series.length||chart.series.length>20)throw Error('图表类型或系列无效');
 for(const series of chart.series){strictObject(series,['name','labels','values']);if(typeof series.name!=='string'||series.name.length>200||!Array.isArray(series.labels)||!series.labels.length||series.labels.length>500||series.labels.some(x=>typeof x!=='string'||x.length>500)||!Array.isArray(series.values)||series.labels.length!==series.values.length||series.values.some(x=>!Number.isFinite(x)))throw Error('图表标签和有限数字必须逐项对应');if(JSON.stringify(series.labels)!==JSON.stringify(chart.series[0].labels))throw Error('图表系列必须使用相同标签');}
 if(['pie','doughnut'].includes(chart.type)&&(chart.series.length!==1||chart.series[0].values.some(v=>v<0)))throw Error('饼图需要一个非负数系列');
 return chart.series.map(s=>({name:s.name,labels:[...s.labels],values:[...s.values]}));
}
async function imageData(item,options){
 const ref=Array.isArray(options.references)&&options.references.find(r=>r&&typeof item.attachmentId==='string'&&item.attachmentId&&(r.id===item.attachmentId||r.localId===item.attachmentId));
 if(!ref||typeof ref.localId!=='string'||!ref.localId)throw Error('图片附件未获本会话授权');
 checkCancellation(options.signal);
 const blob=await (options.resolveAttachmentBlob?options.resolveAttachmentBlob(ref):getAttachmentBlob(ref.localId));
 checkCancellation(options.signal);
 if(!(blob instanceof Blob)||!blob.size||blob.size>20*1024*1024||!['image/png','image/jpeg'].includes(blob.type))throw Error('图片必须为不超过 20 MB 的 PNG 或 JPEG 原件');
 const data=new Uint8Array(await blob.arrayBuffer());checkCancellation(options.signal);
 const valid=blob.type==='image/png'?[137,80,78,71,13,10,26,10].every((v,i)=>data[i]===v):data[0]===255&&data[1]===216&&data[2]===255;
 if(!valid)throw Error('图片原件内容与类型不匹配');
 let binary='';for(let i=0;i<data.length;i+=32768)binary+=String.fromCharCode(...data.subarray(i,i+32768));
 return 'data:'+blob.type+';base64,'+btoa(binary);
}
async function addSlideMedia(slide,item,options){
 for(const img of list(item.images)){strictObject(img,['attachmentId','x','y','w','h']);const box=geometry(img);slide.addImage({...box,data:await imageData(img,options)});}
 for(const chart of list(item.charts)){strictObject(chart,['type','series','x','y','w','h']);const box=geometry(chart);slide.addChart(chart.type,chartSeries(chart),{...box,showLegend:true,showTitle:false});}
 for(const table of list(item.tables)){strictObject(table,['rows','x','y','w','h']);const box=geometry(table);if(!Array.isArray(table.rows)||!table.rows.length||table.rows.length>100||table.rows.some(r=>!Array.isArray(r)||!r.length||r.length>20||r.length!==table.rows[0].length||r.some(v=>typeof v!=='string'&&typeof v!=='number'||typeof v==='number'&&!Number.isFinite(v)||typeof v==='string'&&v.length>2000)))throw Error('表格行列或单元格无效');slide.addTable(table.rows.map(r=>r.map(String)),{...box,fontFace:'Microsoft YaHei',fontSize:14,border:{pt:1,color:'CBD5E1'},autoPage:false});}
 checkCancellation(options.signal);
}
const MIME={text:'text/plain',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',pdf:'application/pdf',txt:'text/plain',md:'text/markdown',csv:'text/csv',json:'application/json',html:'text/html'};
export async function generateAdvisorFile(args,options={}){
 checkCancellation(options.signal);
 const {format}=args;
 if(!MIME[format])throw Error('不支持生成此格式');
 const filename=String(args.filename||'').trim();
 if(!filename||filename.length>180||/[\\/\x00-\x1f]/.test(filename)||(format==='text'?getAttachmentFormat({name:filename})!=='text':!filename.toLowerCase().endsWith('.'+format)))throw Error('文件名必须带有对应扩展名，且不能包含路径');
 const content=String(args.content??'');if(content.length>1000000)throw Error('生成内容过大，请拆分文件');
 const title=String(args.title||'');
 let bytes;
 if(format==='docx'){
  const {Document,Packer,Paragraph,HeadingLevel}=await import('docx');
  const children=[...(title?[new Paragraph({text:title,heading:HeadingLevel.TITLE})]:[]),...content.split('\n').map(text=>new Paragraph({text}))];
  bytes=await Packer.toBlob(new Document({sections:[{children}]}));
 }else if(format==='xlsx'){
  const {default:ExcelJS}=await import('exceljs');const book=new ExcelJS.Workbook();
  const sheets=args.sheets||[{name:'Sheet1',rows:content.split('\n').map(line=>line.split('\t'))}];
  if(!Array.isArray(sheets)||!sheets.length||sheets.length>100)throw Error('工作表数量必须为 1–100');
  for(const sheet of sheets){if(!Array.isArray(sheet.rows)||sheet.rows.length>100000)throw Error('工作表行数无效');const tab=book.addWorksheet(String(sheet.name||'Sheet').slice(0,31));for(const row of sheet.rows){if(!Array.isArray(row)||row.length>1000||row.some(v=>v!==null&&!['string','number','boolean'].includes(typeof v)))throw Error('单元格仅支持文本、数字和布尔值');tab.addRow(row);}tab.columns.forEach(c=>{c.width=22;});tab.getRow(1).font={bold:true};}bytes=await book.xlsx.writeBuffer();
 }else if(format==='pptx'){
  const {default:PptxGenJS}=await import('pptxgenjs');const deck=new PptxGenJS();deck.layout='LAYOUT_WIDE';deck.author='MindStellar';deck.subject=title;
  const slides=args.slides||[{title,body:content}];if(!Array.isArray(slides)||!slides.length||slides.length>200)throw Error('幻灯片数量必须为 1–200');
  for(const item of slides){checkCancellation(options.signal);strictObject(item,['title','body','images','charts','tables']);const slide=deck.addSlide();slide.background={color:'F8FAFC'};slide.addText(String(item.title||''),{x:.7,y:.5,w:11.8,h:.9,fontFace:'Microsoft YaHei',fontSize:28,bold:true,color:'0F172A',breakLine:false});slide.addText(String(item.body||''),{x:.7,y:1.7,w:11.8,h:4.9,fontFace:'Microsoft YaHei',fontSize:18,color:'334155',fit:'shrink',valign:'top',breakLine:false});await addSlideMedia(slide,item,options);}bytes=await deck.write({outputType:'arraybuffer'});
 }else if(format==='pdf'){
  const {PDFDocument}=await import('pdf-lib');const {default:fontkit}=await import('@pdf-lib/fontkit');const {default:fontBase64}=await import('./ai-advisor-pdf-font.mjs');
  const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);const font=await pdf.embedFont(Uint8Array.from(atob(fontBase64),c=>c.charCodeAt(0)),{subset:true});
  let page=pdf.addPage([595.28,841.89]),y=790;const width=491;
  const lines=(title?title+'\n\n':'')+content;
  for(const paragraph of lines.split('\n')){let line='';const draw=()=>{if(y<50){page=pdf.addPage([595.28,841.89]);y=790;}page.drawText(line,{x:52,y,font,size:12});y-=20;line='';};for(const char of paragraph){if(font.widthOfTextAtSize(line+char,12)>width)draw();line+=char;}draw();}bytes=await pdf.save();
 }else {if(format==='json'){try{JSON.parse(content);}catch{throw Error('JSON 内容无效');}}bytes=content;}
 checkCancellation(options.signal);
 return {blob:new Blob([bytes],{type:MIME[format]}),name:filename,mimeType:MIME[format]};
}
export async function executeAdvisorFileTool(name,args,options={}){
 const {signal}=options;
 const checkCancelled=()=>{if(signal?.aborted)throw new DOMException('文件生成已取消','AbortError');};
 checkCancelled();
 if(name!=='create_file')throw Error('未知文件工具');
 const file=await generateAdvisorFile(args,options);
 checkCancelled();
 const artifact=await saveAdvisorFile(file.blob,file);
 return {ok:true,artifacts:[artifact],message:`已生成 ${artifact.name}，可下载。`};
}
