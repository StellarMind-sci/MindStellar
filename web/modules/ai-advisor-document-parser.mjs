import JSZip from 'jszip';
import ExcelJS from 'exceljs';
function decodeXml(value){return value.replace(/&#x([0-9a-f]+);|&#(\d+);|&(amp|lt|gt|quot|apos);/gi,(_,hex,num,named)=>hex?String.fromCodePoint(parseInt(hex,16)):num?String.fromCodePoint(Number(num)):({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"})[named]);}
function xmlText(xml){return decodeXml(xml.replace(/<(?:w:tab|a:br)\b[^>]*\/?\s*>/g,'\t').replace(/<\/(?:w:p|a:p|w:tr)>/g,'\n').replace(/<[^>]*>/g,''));}
export async function parseAdvisorDocument(file,format){
 try {
 if(format==='pdf'){
  const pdfjs=await import('pdfjs-dist/build/pdf.mjs');
  const {WorkerMessageHandler}=await import('pdfjs-dist/build/pdf.worker.mjs');
  globalThis.pdfjsWorker={WorkerMessageHandler};
  const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),useSystemFonts:true,isEvalSupported:false});
  const doc=await task.promise;
  try {const pages=[];for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i);const content=await page.getTextContent();pages.push(`[第 ${i} 页]\n`+content.items.map(item=>item.str+(item.hasEOL?'\n':' ')).join(''));}
   if(!pages.some(p=>p.replace(/\[第 \d+ 页\]/g,'').trim()))throw Error('PDF 没有可读取的文字；扫描件请先 OCR 后再上传');
   return pages.join('\n\n');
  }finally{await doc.destroy();}
 }
 const bytes=await file.arrayBuffer();
 const zip=await JSZip.loadAsync(bytes);
 // Avoid inflated ZIP payloads exhausting the tab before parsing.
 const entries=Object.values(zip.files);const expanded=entries.reduce((n,e)=>n+(e._data?.uncompressedSize||0),0);
 if(expanded>512*1024*1024||entries.length>20000)throw Error('文档解压后过大，请拆分文件');
 if(format==='xlsx'){
  const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(bytes);
  return workbook.worksheets.map(sheet=>{const rows=[];sheet.eachRow((row,index)=>rows.push(`${index}: `+row.values.slice(1).map(cell=>{if(cell==null)return '';if(cell instanceof Date)return cell.toISOString();if(typeof cell!=='object')return String(cell);if(cell.richText)return cell.richText.map(x=>x.text).join('');return String(cell.result??cell.text??cell.formula??'');}).join('\t')));return `[工作表：${sheet.name}]\n`+rows.join('\n');}).join('\n\n');
 }
 const paths=format==='docx'?entries.filter(e=>/^word\/(document|header\d+|footer\d+|footnotes|endnotes)\.xml$/.test(e.name)):entries.filter(e=>/^ppt\/slides\/slide\d+\.xml$/.test(e.name)).sort((a,b)=>Number(a.name.match(/\d+/)[0])-Number(b.name.match(/\d+/)[0]));
 if(!paths.length)throw Error('文档结构无效');
 return (await Promise.all(paths.map(async(e,i)=>(format==='pptx'?`[幻灯片 ${i+1}]\n`:'')+xmlText(await e.async('string'))))).join('\n\n');
 }catch(error){throw new Error(`无法解析 ${format.toUpperCase()}：${error.message}。加密或损坏的文件请先解密或修复。`,{cause:error});}
}
