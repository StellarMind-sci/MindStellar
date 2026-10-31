import {userFacingError} from './ai-advisor-errors.mjs';
import ExcelJS from 'exceljs/dist/exceljs.min.js';
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';
import {WorkerMessageHandler} from 'pdfjs-dist/build/pdf.worker.mjs';
import {parseHtmlTimetable,parseImportGrid,parseImportRows,inferImportMapping,IMPORT_FIELDS,readImportBackup,applyImportToPlan,validateImportPlan} from './timetable-importers.mjs';
import {parseAIJson} from './timetable-codec.mjs';
import {parsePdfFile} from './pdf-timetable-adapter.mjs';
import {normalizeWorkspace,createPlan} from './timetable-workspace.mjs';
import {normalizeClock,parseDate} from './timetable-layout.mjs';
const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sources={academic:'教务导入',excel:'Excel 导入',html:'HTML 导入',pdf:'PDF 导入',backup:'数据备份导入',ai:'AI（提示词）导入'};
const $=id=>document.getElementById(id), bridge=()=>window.__mindstellarPageBridge;
let pending=null,revision=0,workbook=null,source='html',targetId=null,bridgeReady=false;
const prompt=`请将我提供的课表图片、PDF 或网页转换为严格 JSON，不要猜测看不清的内容。格式：{"schema":"mindstellar.timetable.v1","semester":{"name":"学期名称","startDate":"YYYY-MM-DD"},"courses":[{"courseName":"课程名","weekday":1,"startPeriod":1,"endPeriod":2,"weeks":[1,2,3],"weekType":"all","teacher":"","location":"","startTime":"08:00","endTime":"09:40","className":"","note":""}]}。weekday 为周一至周日的 1-7。完整列出实际教学周次，单周只列奇数，双周只列偶数；不同星期/时间拆成不同课程。时间不明确时 startTime/endTime 留空；学期开始日期不明确时留空。仅返回一个 JSON 对象。`;
function status(text,bad=false){const node=$('timetable-import-status');if(node){node.textContent=text;node.className=bad?'import-error':'import-help';}}
function invalidate(){revision++;pending=null;if($('timetable-import-preview'))$('timetable-import-preview').innerHTML='';}
function panel(key,body){return '<section id="timetable-source-'+key+'" class="import-source-panel" hidden>'+body+'</section>';}
const button=(action,text)=>'<button type="button" class="btn" data-import-action="'+action+'">'+text+'</button>';
function file(id,accept){return '<input id="'+id+'" type="file" accept="'+accept+'">';}
function open(){
 window.closeTimetableSettings?.();
 invalidate();workbook=null;targetId=bridge().getState().timetable?.selectedPlanId;
 let modal=$('timetable-import-modal');if(!modal){modal=document.createElement('div');modal.id='timetable-import-modal';modal.className='modal-backdrop';document.body.append(modal);}
 modal.innerHTML='<div class="modal import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title"><div class="import-heading"><div><div class="eyebrow">IMPORT TIMETABLE</div><h3 id="import-title">导入课表</h3></div>'+button('close','关闭')+'</div><div class="import-source-tabs">'+Object.entries(sources).map(([key,label])=>'<button class="btn" data-import-tab="'+key+'">'+label+'</button>').join('')+'</div>'
 +panel('academic','<p class="import-help">打开学校教务网站，登录后进入课表页面，通过“知星教务助手”读取当前课表，数据将自动回到此处预览。</p><label>学校教务网址<input id="academic-url" type="url" placeholder="https://学校教务系统网址"></label>'+button('academic-open','打开教务网站')+'<div id="academic-bridge-status" class="import-help"></div><details><summary>首次使用：安装教务助手</summary><p class="import-help">浏览器限制普通网页读取另一个网站的登录内容。请将 web/academic-bridge 文件夹作为解压缩扩展加载，并允许扩展访问文件网址。助手只在你点击“读取课表”时读取当前页面，不读取密码。</p></details>'+file('academic-file','.json')+'<p class="import-help">助手未能自动连接时，可在助手中下载课表并在此选择文件。</p>')
 +panel('excel','<p class="import-help">支持 .xlsx。选择工作表与表头行，再检查字段匹配；旧版 .xls 请先另存为 .xlsx。</p>'+file('timetable-excel-file','.xlsx')+'<div>'+button('template','下载 Excel 模板')+'</div><div id="excel-options"></div>'+button('excel-parse','解析 Excel'))
 +panel('html','<p class="import-help">上传保存的课表 HTML，或从教务网页复制课表表格后粘贴。只提取表格数据。</p><textarea id="timetable-html-input" placeholder="粘贴课表表格或 HTML"></textarea>'+file('timetable-html-file','.html,.htm,text/html')+button('html-parse','解析 HTML'))
 +panel('pdf','<p class="import-help">支持含文字的课表 PDF。扫描图片型 PDF 请交给 AI 识别，再使用 AI（提示词）导入。</p>'+file('timetable-pdf-input','.pdf,application/pdf')+button('pdf-parse','解析 PDF'))
 +panel('backup','<p class="import-help">支持知星完整备份、单份计划 JSON 和课表 JSON。恢复全部数据前会保存当前数据的恢复副本。</p>'+file('timetable-backup-file','.json,application/json')+button('backup-parse','读取备份'))
 +panel('ai','<p class="import-help">复制提示词并连同课表发给你使用的 AI；把返回的 JSON 粘贴或上传到这里。</p>'+button('prompt','复制 AI 提示词')+'<details><summary>查看提示词</summary><textarea readonly>'+e(prompt)+'</textarea></details><textarea id="timetable-ai-input" placeholder="粘贴 AI 返回的 JSON"></textarea>'+file('timetable-ai-file','.json,application/json')+button('ai-parse','校验并预览'))
 +'<div id="timetable-import-status" role="status" aria-live="polite"></div><div id="timetable-import-preview"></div></div>';
 modal.classList.add('open');modal.onclick=event=>{if(event.target===modal)close();};
 modal.querySelector('.modal').addEventListener('click',event=>{const tab=event.target.closest('[data-import-tab]'),action=event.target.closest('[data-import-action]');if(tab)select(tab.dataset.importTab);if(action)handle(action.dataset.importAction);});
 modal.onkeydown=onEscape;
 modal.querySelector('.modal').addEventListener('input',event=>{if(!event.target.closest('#timetable-import-preview'))invalidate();});
 modal.querySelector('.modal').addEventListener('change',onChange);
 $('timetable-html-input').addEventListener('paste',event=>{const html=event.clipboardData?.getData('text/html');if(html){event.preventDefault();event.target.value=html;invalidate();}});
 select('html');
}
function onEscape(event){if(event.key==='Escape')close();}
function close(){invalidate();$('timetable-import-modal')?.classList.remove('open');}
function select(key){if(!sources[key])return;invalidate();source=key;document.querySelectorAll('#timetable-import-modal .import-source-panel').forEach(node=>node.hidden=node.id!=='timetable-source-'+key);document.querySelectorAll('[data-import-tab]').forEach(node=>node.classList.toggle('active',node.dataset.importTab===key));status('');if(key==='academic'){bridgeReady=false;document.dispatchEvent(new CustomEvent('mindstellar-academic-ping'));setTimeout(()=>{if($('academic-bridge-status'))$('academic-bridge-status').textContent=bridgeReady?'教务助手已连接，等待读取课表。':'尚未连接教务助手，请先安装并允许访问文件网址。';},250);}}
async function parse(task){invalidate();const token=revision;status('正在解析…');try{const result=await task();if(token!==revision)return;pending=result;preview();}catch(error){if(token===revision){pending=null;status(userFacingError(error),true);}}}
function parseHTML(text){
 if(!/<table[\s>]/i.test(text))return parseImportRows(text.trim().split(/\r?\n/).map(line=>line.split('\t')));
 const doc=new DOMParser().parseFromString(text,'text/html');const tables=[...doc.querySelectorAll('table')].filter(t=>!t.querySelector('table'));
 const results=[],failures=[];
 for(const table of tables){try{
  const grid=[];
  [...table.rows].forEach((row,i)=>{grid[i]??=[];let col=0;[...row.cells].forEach(cell=>{while(grid[i][col]!==undefined)col++;const clone=cell.cloneNode(true);clone.querySelectorAll('br').forEach(n=>n.replaceWith('\n'));clone.querySelectorAll('p,div').forEach(n=>n.append('\n'));const text=clone.textContent.trim();const rs=Math.min(cell.rowSpan||1,100),cs=Math.min(cell.colSpan||1,20);for(let r=0;r<rs;r++){grid[i+r]??=[];for(let c=0;c<cs;c++)grid[i+r][col+c]=r===0?text:'';}col+=cs;});});
  if(grid.some(row=>row.some(v=>['课程名称','课程名','课程','标题'].includes(v))))results.push(parseImportRows(grid));
  else if(grid.some(row=>row.filter(v=>/^(?:星期|周)[一二三四五六日天]$/.test(v)).length>=2))results.push(parseImportGrid(grid));
  else results.push(parseHtmlTimetable(table.outerHTML));
 }catch(error){failures.push(userFacingError(error));}}
 if(results.length!==1)throw new Error(results.length?'识别到多份课表，请只粘贴需要导入的一份表格':failures[0]||'没有找到课表表格');return results[0];
}

async function onChange(event){const node=event.target;try{
 if(node.id==='timetable-html-file'||node.id==='timetable-ai-file'){invalidate();const token=revision;const text=await limitedFile(node.files[0]).text();if(token!==revision)return;$(node.id==='timetable-html-file'?'timetable-html-input':'timetable-ai-input').value=text;status('文件已载入，请解析并预览。');}
 if(node.id==='timetable-excel-file')await parse(async()=>{workbook=null;$('excel-options').innerHTML='';const token=revision,book=new ExcelJS.Workbook();await book.xlsx.load(await limitedFile(node.files[0]).arrayBuffer());if(token!==revision)return null;workbook=book;$('excel-options').innerHTML='<label>工作表<select id="excel-sheet">'+workbook.worksheets.map((s,i)=>'<option value="'+i+'">'+e(s.name)+'</option>').join('')+'</select></label><label>表头在第几行<input id="excel-header" type="number" min="1" value="1"></label><div id="excel-mapping"></div>';mappingUI();status('选择表头并检查字段匹配，再点击解析 Excel。');return null;});
 if(node.id==='excel-sheet'||node.id==='excel-header'){invalidate();mappingUI();}
 if(node.id==='academic-file')await parse(async()=>({timetable:parseAcademic(JSON.parse(await limitedFile(node.files[0]).text()))}));
 }catch(error){invalidate();status(userFacingError(error),true);}}
function limitedFile(file){if(!file)throw new Error('请先选择文件');if(file.size>30*1024*1024)throw new Error('文件超过 30 MB，请先拆分');return file;}
function rows(){const sheet=workbook?.worksheets[Number($('excel-sheet')?.value||0)];if(!sheet)throw new Error('请先选择 Excel 文件');if(sheet.rowCount>10000||sheet.columnCount>100)throw new Error('表格过大，请只保留课表工作表');const result=[];sheet.eachRow({includeEmpty:true},row=>{result.push(Array.from({length:sheet.columnCount},(_,i)=>{const cell=row.getCell(i+1);const value=cell.value;if(value&&typeof value==='object'&&'formula'in value)throw new Error('请将公式转换为数值后再导入');if(value&&typeof value==='object'&&value.richText)return value.richText.map(v=>v.text).join('');return value??'';}));});return result;}
function mappingUI(){const data=rows();const headerInput=$('excel-header');if(headerInput.value==='1'){const index=data.findIndex(row=>row.some(v=>['课程名称','标题','课程'].includes(String(v))));if(index>=0)headerInput.value=index+1;}const header=data[Number(headerInput.value)-1]||[];const mapping=inferImportMapping(header);$('excel-mapping').innerHTML=Object.entries(IMPORT_FIELDS).map(([key,label])=>'<label>'+label+'<select data-map="'+key+'"><option value="-1">未匹配</option>'+header.map((v,i)=>'<option value="'+i+'" '+(mapping[key]===i?'selected':'')+'>'+e(v||'第 '+(i+1)+' 列')+'</option>').join('')+'</select></label>').join('');}
function preview(){if(!pending)return;const area=$('timetable-import-preview');if(pending.backup){const b=pending.backup;area.innerHTML='<div class="import-preview"><strong>备份预览</strong><p>'+b.plans.length+' 份计划'+(b.data?' · '+(b.data.tasks?.length||0)+' 条任务 · '+(b.data.sessions?.length||0)+' 条学习记录':'')+'</p>'+b.plans.map((p,i)=>'<label><input type="checkbox" data-backup-plan="'+i+'" checked> '+e(p.name)+' · '+p.cards.length+' 张时间卡</label>').join('')+(b.plans.length?button('backup-plans','作为新计划导入所选课表'):'')+(b.data?button('backup-restore','恢复全部数据（覆盖）'):'')+'</div>';status('确认后才会保存。');return;}
 const timetable=pending.timetable;const plan=bridge().getState().timetable?.plans?.find(p=>p.id===targetId);const max=Math.max(...timetable.courses.map(c=>c.endPeriod));
 area.innerHTML='<div class="import-preview"><strong>预览 · '+timetable.courses.length+' 条课程</strong><p>目标：'+e(plan?.name||'新计划')+'</p><label>学期名称<input id="import-name" value="'+e(timetable.semester.name)+'"></label><label>第 1 周开始日期<input id="import-date" type="date" value="'+e(plan?.startDate||timetable.semester.startDate)+'"></label><div class="import-table-wrap"><table><thead><tr><th>课程</th><th>星期 / 节次</th><th>周次</th><th>教师 / 地点</th><th>时间</th></tr></thead><tbody>'+timetable.courses.map(c=>'<tr><td>'+e(c.courseName)+'</td><td>周'+('一二三四五六日'[c.weekday-1])+' / '+c.startPeriod+'-'+c.endPeriod+'</td><td>'+e(c.weeks.join(','))+'</td><td>'+e(c.teacher)+'<br>'+e(c.location)+'</td><td>'+e(c.startTime&&c.endTime?c.startTime+'–'+c.endTime:'按下方节次映射')+'</td></tr>').join('')+'</tbody></table></div>'
 +'<details '+(timetable.courses.some(c=>!c.startTime||!c.endTime)?'open':'')+'><summary>节次与上课时间（请核对）</summary><p class="import-help">优先使用文件中的时间；缺少时间时使用以下映射。空白项必须补全。</p><div class="import-periods">'+Array.from({length:max},(_,i)=>'<label>第 '+(i+1)+' 节<input type="time" data-period-start="'+i+'" value="'+e(plan?.timeline?.[i]?.startTime||'')+'"><input type="time" data-period-end="'+i+'" value="'+e(plan?.timeline?.[i]?.endTime||'')+'"></label>').join('')+'</div></details><div id="import-conflicts" class="import-help"></div><div class="import-preview-actions">'+button('append','追加到当前计划')+button('replace-semester','替换当前计划课程')+button('new','导入为新计划')+button('close','取消')+'</div></div>';status('请核对课程、周次和时间；确认前不会修改数据。');conflicts();}
function importOptions(){const date=$('import-date').value;if(date&&!parseDate(date))throw new Error('学期日期无效');const periods=[...document.querySelectorAll('[data-period-start]')].map((node,i)=>({startTime:node.value,endTime:document.querySelector('[data-period-end="'+i+'"]').value}));return {planId:targetId,startDate:date,periods};}
function conflicts(){if(!pending?.timetable)return;try{const next=applyImportToPlan(bridge().getState(),pending.timetable,'append',importOptions());const cards=next.timetable.plans.find(p=>p.id===next.timetable.selectedPlanId).cards;let n=0;for(let i=0;i<cards.length;i++)for(let j=i+1;j<cards.length;j++){const a=cards[i],b=cards[j];if(a.weekdays.some(d=>b.weekdays.includes(d))&&a.weekRule.weeks.some(w=>b.weekRule.weeks.includes(w))&&a.startTime<b.endTime&&b.startTime<a.endTime)n++;}$('import-conflicts').textContent=n?'发现 '+n+' 组时间冲突，确认后仍可导入。':'未发现时间冲突。';}catch(error){$('import-conflicts').textContent=userFacingError(error);}}
function commit(next){
 const old=bridge().getState();bridge().replaceState(next);
 try{window.v1EnsureState?.();window.renderAll();bridge().save();}
 catch(error){bridge().replaceState(old);window.v1EnsureState?.();window.renderAll();throw new Error('导入未保存，原数据已保留：'+userFacingError(error));}
 close();window.v1RenderNavigation?.();window.toast('导入完成');
}

function confirm(mode){if(mode==='cancel'){close();return;}if(!pending?.timetable)return;try{const options=importOptions();if(!options.startDate)throw new Error('请填写第 1 周开始日期，以便显示正确日期');pending.timetable.semester.name=$('import-name').value.trim()||'导入学期';const next=applyImportToPlan(bridge().getState(),pending.timetable,mode,options);if(mode==='replace-semester'&&!window.confirm('替换当前计划的全部课程时间卡？通用安排和其他计划将保留。'))return;commit(next);}catch(error){status(userFacingError(error),true);}}
function download(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function handle(action){try{
 if(['append','replace-semester','new'].includes(action)){confirm(action);return;}
 if(action==='close'){close();return;}
 if(action==='html-parse')await parse(async()=>({timetable:parseHTML($('timetable-html-input').value)}));
 if(action==='ai-parse')await parse(async()=>({timetable:parseAIJson($('timetable-ai-input').value)}));
 if(action==='pdf-parse')await parse(async()=>({timetable:await parsePdfFile(limitedFile($('timetable-pdf-input').files[0]),undefined,pdfjs)}));
 if(action==='backup-parse')await parse(async()=>{const backup=readImportBackup(await limitedFile($('timetable-backup-file').files[0]).text());return backup.timetable?{timetable:backup.timetable}:{backup};});
 if(action==='excel-parse')await parse(async()=>{const sheet=workbook?.getWorksheet('完整数据');if(sheet&&$('excel-sheet')?.selectedOptions[0]?.textContent==='完整数据'){const parts=[];sheet.eachRow((row,i)=>{if(i>1)parts.push(row.getCell(2).text);});return {backup:{plans:[validateImportPlan(JSON.parse(parts.join('')))]}};}return {timetable:parseImportRows(rows(),{headerRow:Number($('excel-header').value)-1,mapping:Object.fromEntries([...document.querySelectorAll('[data-map]')].map(n=>[n.dataset.map,Number(n.value)])),name:workbook.worksheets[Number($('excel-sheet').value)].name})};});
 if(action==='template'){const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('课程');sheet.addRow(Object.values(IMPORT_FIELDS));sheet.addRow(['高等数学','周二','1-2','1-16单周','张老师','A101','08:00','09:40','','']);sheet.columns.forEach(c=>c.width=18);download(new Blob([await book.xlsx.writeBuffer()]),'知星课表导入模板.xlsx');}
 if(action==='prompt'){try{await navigator.clipboard.writeText(prompt);}catch{const area=$('timetable-source-ai').querySelector('textarea[readonly]');area.closest('details').open=true;area.focus();area.select();if(!document.execCommand('copy'))throw new Error('请手动复制已选中的提示词');}status('提示词已复制。');}
 if(action==='backup-plans'){const selected=[...document.querySelectorAll('[data-backup-plan]:checked')].map(n=>pending.backup.plans[Number(n.dataset.backupPlan)]);if(!selected.length)throw new Error('请至少选择一份计划');const next=structuredClone(bridge().getState());next.timetable=normalizeWorkspace(next.timetable);for(const p of selected){const plan=createPlan({...p,id:'backup-'+crypto.randomUUID()});next.timetable.plans.push(plan);next.timetable.selectedPlanId=plan.id;}commit(next);}
 if(action==='backup-restore'){if(!pending?.backup?.data)return;if(!window.confirm('恢复全部数据将覆盖当前任务、学习记录和课表。继续吗？'))return;const old=bridge().getState();localStorage.setItem('mindstellar-before-import',JSON.stringify(old));download(new Blob([JSON.stringify(old,null,2)],{type:'application/json'}),'知星-导入前备份.json');const defaults=bridge().getDefaults(),data=pending.backup.data;commit({...defaults,...data,goals:{...defaults.goals,...data.goals},streak:{...defaults.streak,...data.streak}});}
 if(action==='academic-open'){const url=new URL($('academic-url').value);if(!['https:','http:'].includes(url.protocol))throw new Error('请输入 http 或 https 教务网址');window.open(url.href,'_blank','noopener');status('请在教务网站登录并打开课表，再点击浏览器中的知星教务助手读取课表。');}
 }catch(error){status(userFacingError(error),true);}}
function parseAcademic(payload){if(payload?.schema!=='mindstellar.academic.capture.v1'||!Array.isArray(payload.tables))throw new Error('不是教务助手生成的课表文件');const candidates=[];for(const table of payload.tables){try{candidates.push(parseHTML(table));}catch{}}if(candidates.length!==1)throw new Error(candidates.length?'读取到多份课表，请在助手中选择具体课表后重试':'尚未识别此学校的课表格式，请使用 HTML 或 AI 导入，并提供样本进行适配');return candidates[0];}
export function initializeImportCenter(){
 globalThis.pdfjsWorker={WorkerMessageHandler};globalThis.pdfjsLib=pdfjs;
 Object.assign(window,{openTimetableImportModal:open,selectTimetableImportSource:select,parseTimetableHtmlInput:()=>handle('html-parse'),parseTimetableAiInput:()=>handle('ai-parse'),parseTimetablePdfInput:()=>handle('pdf-parse'),confirmTimetableImport:confirm,copyTimetablePrompt:()=>handle('prompt'),importBackup:event=>{const file=event.target.files[0];if(!file)return;open();select('backup');parse(async()=>{const backup=readImportBackup(await limitedFile(file).text());return backup.timetable?{timetable:backup.timetable}:{backup};});}});
 document.addEventListener('mindstellar-academic-ready',()=>{bridgeReady=true;});
 document.addEventListener('mindstellar-academic-result',event=>{if(!$('timetable-import-modal')?.classList.contains('open')||source!=='academic')return;parse(async()=>({timetable:parseAcademic(event.detail)}));});
 const style=document.createElement('style');style.textContent='.import-heading{display:flex;justify-content:space-between;align-items:center}.import-source-tabs{flex-wrap:wrap}.import-modal .import-source-tabs .btn.active{background:var(--accent)!important;color:var(--bg-card)!important;border-color:var(--accent)!important}.import-modal{box-sizing:border-box}.import-source-panel label,.import-preview label{display:grid;gap:5px;margin:8px 0;font-size:13px}.import-modal input:not([type=checkbox]),.import-modal select{box-sizing:border-box;max-width:100%;padding:8px;border:1px solid var(--border);border-radius:9px;background:var(--bg-card);color:var(--text)}.import-modal textarea{box-sizing:border-box;width:100%}.import-table-wrap{max-height:260px;overflow:auto;margin:12px 0}.import-table-wrap table{width:100%;border-collapse:collapse;font-size:12px}.import-table-wrap td,.import-table-wrap th{padding:8px;border-bottom:1px solid var(--border);text-align:left;min-width:75px}.import-periods,#excel-mapping{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px}.import-preview-actions button{flex:1}.import-help{overflow-wrap:anywhere}';document.head.append(style);
 document.addEventListener('input',event=>{if(event.target.matches('[data-period-start],[data-period-end]'))conflicts();});
}
