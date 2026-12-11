import {searchUniversities} from './university-search.mjs';
import {normalizeAcademicUrl,AcademicUrlError} from './academic-url.mjs';
import {openBrowserInstall,initializeBrowserConnection,isAndroid} from './browser-install.mjs';
import {parseAcademicCapture,ACADEMIC_SCHOOLS} from './academic-adapters.mjs';
import {planAcademicImport} from './academic-sync.mjs';
import {decorateImportPreview,showImportChanges,openImportCourseEditor,saveImportCourseEditor} from './academic-preview.mjs';
import {icon} from './timetable-presentation.mjs';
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
const received=new Map();
let pending=null,revision=0,workbook=null,source='html',targetId=null,bridgeReady=false,directorySchools=[],searchRevision=0;
const prompt=`请将我提供的课表图片、PDF 或网页转换为严格 JSON，不要猜测看不清的内容。格式：{"schema":"mindstellar.timetable.v1","semester":{"name":"学期名称","startDate":"YYYY-MM-DD"},"courses":[{"courseName":"课程名","weekday":1,"startPeriod":1,"endPeriod":2,"weeks":[1,2,3],"weekType":"all","teacher":"","location":"","startTime":"08:00","endTime":"09:40","className":"","note":""}]}。weekday 为周一至周日的 1-7。完整列出实际教学周次，单周只列奇数，双周只列偶数；不同星期/时间拆成不同课程。时间不明确时 startTime/endTime 留空；学期开始日期不明确时留空。仅返回一个 JSON 对象。`;
function status(text,bad=false){const node=$('timetable-import-status');if(node){node.textContent=text;node.className=bad?'import-error':'import-help';}}
function invalidate(){revision++;pending=null;if($('timetable-import-preview'))$('timetable-import-preview').innerHTML='';}
function panel(key,body){return '<section id="timetable-source-'+key+'" class="import-source-panel" hidden>'+body+'</section>';}
const actionIcon=action=>action==='close'?'close':action==='new'?'plus':action==='replace-semester'?'trash':['append','edit-save'].includes(action)?'save':action==='academic-open'?'academic':action==='browser-install'?'import':'file';
const button=(action,text)=>'<button type="button" class="btn" data-import-action="'+action+'" title="'+e(text)+'">'+icon(actionIcon(action))+text+'</button>';
function file(id,accept){return '<input id="'+id+'" type="file" accept="'+accept+'">';}
function open(){
 received.clear();
 window.closeTimetableSettings?.();
 invalidate();workbook=null;targetId=bridge().getState().timetable?.selectedPlanId;
 let modal=$('timetable-import-modal');if(!modal){modal=document.createElement('div');modal.id='timetable-import-modal';modal.className='modal-backdrop';document.body.append(modal);}
 modal.innerHTML='<div class="modal import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title"><div class="import-heading"><div><div class="eyebrow">IMPORT TIMETABLE</div><h3 id="import-title">导入课表</h3></div>'+button('close','关闭')+'</div><div class="import-source-tabs">'+Object.entries(sources).map(([key,label])=>'<button class="btn" data-import-tab="'+key+'">'+label+'</button>').join('')+'</div>'
 +panel('academic','<p class="import-help">'+(isAndroid()?'登录后进入个人课表，点击「读取课表页面」。':'登录教务课表页面，使用知星Browser读取后回到此处预览。')+'</p><label>搜索全国高校<input id="academic-school-search" type="search" placeholder="校名、省份或学校标识码"></label><div id="academic-search-status" role="status"></div><label>学校<select id="academic-school"><option value="">其他学校（通用表格或文件）</option>'+ACADEMIC_SCHOOLS.map(s=>'<option value="'+e(s.id)+'">'+e(s.name)+'</option>').join('')+'</select></label><label id="academic-entry-label" hidden>入口<select id="academic-entry"></select></label><div id="academic-support" class="import-help"></div><label>学校教务网址<input id="academic-url" type="url" placeholder="https://学校教务系统网址"></label>'+(window.__mindstellarAcademic?'<label>浏览器<select id="academic-browser"><option value="chrome">Chrome</option><option value="edge">Edge</option></select></label>':'')+button('academic-open','打开教务网站')+'<div id="academic-bridge-status" class="import-help"></div>'+(isAndroid()?'':button('browser-install','安装知星Browser'))+'<label>选择课表文件'+file('academic-file','.json,.html,.htm,.pdf,.xlsx')+'</label>')
 +panel('excel','<p class="import-help">支持 .xlsx。选择工作表与表头行，再检查字段匹配；旧版 .xls 请先另存为 .xlsx。</p>'+file('timetable-excel-file','.xlsx')+'<div>'+button('template','下载 Excel 模板')+'</div><div id="excel-options"></div>'+button('excel-parse','解析 Excel'))
 +panel('html','<p class="import-help">上传保存的课表 HTML，或从教务网页复制课表表格后粘贴。只提取表格数据。</p><textarea id="timetable-html-input" placeholder="粘贴课表表格或 HTML"></textarea>'+file('timetable-html-file','.html,.htm,text/html')+button('html-parse','解析 HTML'))
 +panel('pdf','<p class="import-help">支持含文字的课表 PDF。扫描图片型 PDF 请交给 AI 识别，再使用 AI（提示词）导入。</p>'+file('timetable-pdf-input','.pdf,application/pdf')+button('pdf-parse','解析 PDF'))
 +panel('backup','<p class="import-help">支持知星完整备份、单份计划 JSON 和课表 JSON。恢复全部数据前会保存当前数据的恢复副本。</p>'+file('timetable-backup-file','.json,application/json')+button('backup-parse','读取备份'))
 +panel('ai','<p class="import-help">复制提示词并连同课表发给你使用的 AI；把返回的 JSON 粘贴或上传到这里。</p>'+button('prompt','复制 AI 提示词')+'<details><summary>查看提示词</summary><textarea readonly>'+e(prompt)+'</textarea></details><textarea id="timetable-ai-input" placeholder="粘贴 AI 返回的 JSON"></textarea>'+file('timetable-ai-file','.json,application/json')+button('ai-parse','校验并预览'))
 +(isAndroid()&&window.__mindstellarTimetableFiles?button('pick-file','选择课表文件'):'')+'<label>选择或拖入课表文件'+file('timetable-any-file','.json,.html,.htm,.pdf,.xlsx')+'</label>'
 +'<div id="timetable-import-status" role="status" aria-live="polite"></div><div id="timetable-import-preview"></div></div>';
 modal.classList.add('open');modal.onclick=event=>{if(event.target===modal)close();};
 modal.querySelector('.modal').addEventListener('click',event=>{const tab=event.target.closest('[data-import-tab]'),action=event.target.closest('[data-import-action]');if(tab)select(tab.dataset.importTab);if(action)handle(action.dataset.importAction);});
 modal.onkeydown=onEscape;
 modal.querySelector('.modal').addEventListener('input',event=>{if(!event.target.closest('#timetable-import-preview'))invalidate();});
 modal.querySelector('.modal').addEventListener('change',onChange);
 let searchTimer;$('academic-school-search').oninput=()=>{clearTimeout(searchTimer);const ticket=++searchRevision;searchTimer=setTimeout(async()=>{try{const result=await searchUniversities($('academic-school-search').value);if(ticket!==searchRevision)return;directorySchools=result.items;$('academic-school').innerHTML='<option value="">请选择学校</option>'+result.items.map(s=>'<option value="'+e(s.code)+'">'+e(s.name)+' · '+e(s.province)+'</option>').join('');$('academic-search-status').textContent='找到 '+result.total+' 所学校'+(result.total>result.items.length?'，请缩小搜索范围':'');}catch{if(ticket===searchRevision)$('academic-search-status').textContent='目录暂不可用，仍可粘贴网址或选择课表文件。';}},250);};
 $('timetable-html-input').addEventListener('paste',event=>{const html=event.clipboardData?.getData('text/html');if(html){event.preventDefault();event.target.value=html;invalidate();}});
 modal.addEventListener('dragover',event=>event.preventDefault());
 modal.addEventListener('drop',event=>{event.preventDefault();if(event.dataTransfer?.files?.length===1)importTimetableFile(event.dataTransfer.files[0]);else status('请一次选择一份课表文件。',true);});
 select(isAndroid()?'backup':'academic');
}
function onEscape(event){if(event.key==='Escape')close();}
function receiver(active){document.dispatchEvent(new CustomEvent('mindstellar-academic-ping',{detail:{active}}));}
function close(){searchRevision++;invalidate();$('timetable-import-modal')?.classList.remove('open');receiver(false);}
function select(key){if(!sources[key])return;received.clear();receiver(key==='academic');invalidate();source=key;document.querySelectorAll('#timetable-import-modal .import-source-panel').forEach(node=>node.hidden=node.id!=='timetable-source-'+key);document.querySelectorAll('[data-import-tab]').forEach(node=>node.classList.toggle('active',node.dataset.importTab===key));status('');if(key==='academic'&&!isAndroid()){bridgeReady=false;document.dispatchEvent(new CustomEvent('mindstellar-academic-ping'));setTimeout(()=>{if($('academic-bridge-status'))$('academic-bridge-status').textContent=bridgeReady?'教务助手已连接，等待读取课表。':'尚未连接知星Browser。可检查扩展连接，或导入课表文件。';},250);}}
async function parse(task){invalidate();const token=revision;status('正在解析…');try{const result=await task();if(token!==revision)return;pending=result;if(pending?.timetable){pending.originalTimetable=structuredClone(pending.timetable);pending.source??={id:'file:'+source+':'+pending.timetable.semester.name,label:sources[source]};pending.courseRefs??=pending.timetable.courses.map(c=>({group:c.courseName}));}preview();return {ok:true};}catch(error){if(token===revision){pending=null;status(userFacingError(error),true);}return {ok:false,error:userFacingError(error)};}}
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
 if(node.id==='timetable-any-file'){if(node.files[0])await importTimetableFile(node.files[0]);return;}
 if(node.id==='academic-entry'){$('academic-url').value=node.value;}
 if(node.id==='academic-school'&&directorySchools.some(s=>s.code===node.value)){
 const school=directorySchools.find(s=>s.code===node.value),verified=school.endpoints.filter(e=>e.manualConfirmed||['official_navigation','manual_verified','verified','official_verified'].includes(e.verificationStatus)).sort((a,b)=>Number(b.kind==='login')-Number(a.kind==='login'));
 $('academic-entry-label').hidden=!verified.length;
 $('academic-entry').innerHTML=verified.map(v=>'<option value="'+e(v.url)+'">'+e((v.kind==='academic_office'?'教务处官网':'教务登录')+' · '+(v.label||v.scope||v.url))+'</option>').join('');
 $('academic-url').value=verified[0]?.url||'';
 $('academic-support').textContent=verified.length?'有已核验入口；读取能力以实际导入结果为准。':'已收录学校身份，教务入口待核验。可粘贴学校提供的网址或选择课表文件。';return;
 }
 if(node.id==='academic-school'){const school=ACADEMIC_SCHOOLS.find(s=>s.id===node.value);$('academic-url').value=school?school.origin+school.route:'';$('academic-support').textContent=school?school.scope+' · '+(school.verification.fullWorkflow?'网页链路已验证（Chrome）':'真实读取已核对，回传待验证')+' · '+school.verification.date:'可尝试通用表格读取，或导入课表文件。';}
 if(node.id==='timetable-html-file'||node.id==='timetable-ai-file'){invalidate();const token=revision;const text=await limitedFile(node.files[0]).text();if(token!==revision)return;$(node.id==='timetable-html-file'?'timetable-html-input':'timetable-ai-input').value=text;status('文件已载入，请解析并预览。');}
 if(node.id==='timetable-excel-file')await parse(async()=>{workbook=null;$('excel-options').innerHTML='';const token=revision,book=new ExcelJS.Workbook();await book.xlsx.load(await limitedFile(node.files[0]).arrayBuffer());if(token!==revision)return null;workbook=book;$('excel-options').innerHTML='<label>工作表<select id="excel-sheet">'+workbook.worksheets.map((s,i)=>'<option value="'+i+'">'+e(s.name)+'</option>').join('')+'</select></label><label>表头在第几行<input id="excel-header" type="number" min="1" value="1"></label><div id="excel-mapping"></div>';mappingUI();status('选择表头并检查字段匹配，再点击解析 Excel。');return null;});
 if(node.id==='excel-sheet'||node.id==='excel-header'){invalidate();mappingUI();}
 if(node.id==='academic-file'&&node.files[0])await importTimetableFile(node.files[0]);
 }catch(error){invalidate();status(userFacingError(error),true);}}
function limitedFile(file){if(!file)throw new Error('请先选择文件');if(file.size>30*1024*1024)throw new Error('文件超过 30 MB，请先拆分');return file;}
function rows(){const sheet=workbook?.worksheets[Number($('excel-sheet')?.value||0)];if(!sheet)throw new Error('请先选择 Excel 文件');if(sheet.rowCount>10000||sheet.columnCount>100)throw new Error('表格过大，请只保留课表工作表');const result=[];sheet.eachRow({includeEmpty:true},row=>{result.push(Array.from({length:sheet.columnCount},(_,i)=>{const cell=row.getCell(i+1);const value=cell.value;if(value&&typeof value==='object'&&'formula'in value)throw new Error('请将公式转换为数值后再导入');if(value&&typeof value==='object'&&value.richText)return value.richText.map(v=>v.text).join('');return value??'';}));});return result;}
function mappingUI(){const data=rows();const headerInput=$('excel-header');if(headerInput.value==='1'){const index=data.findIndex(row=>row.some(v=>['课程名称','标题','课程'].includes(String(v))));if(index>=0)headerInput.value=index+1;}const header=data[Number(headerInput.value)-1]||[];const mapping=inferImportMapping(header);$('excel-mapping').innerHTML=Object.entries(IMPORT_FIELDS).map(([key,label])=>'<label>'+label+'<select data-map="'+key+'"><option value="-1">未匹配</option>'+header.map((v,i)=>'<option value="'+i+'" '+(mapping[key]===i?'selected':'')+'>'+e(v||'第 '+(i+1)+' 列')+'</option>').join('')+'</select></label>').join('');}
function preview(){if(!pending)return;const area=$('timetable-import-preview');if(pending.backup){const b=pending.backup;area.innerHTML='<div class="import-preview"><strong>备份预览</strong><p>'+b.plans.length+' 份计划'+(b.data?' · '+(b.data.tasks?.length||0)+' 条任务 · '+(b.data.sessions?.length||0)+' 条学习记录':'')+'</p>'+b.plans.map((p,i)=>'<label><input type="checkbox" data-backup-plan="'+i+'" checked> '+e(p.name)+' · '+p.cards.length+' 张时间卡</label>').join('')+(b.plans.length?button('backup-plans','作为新计划导入所选课表'):'')+(b.data?button('backup-restore','恢复全部数据（覆盖）'):'')+'</div>';status('确认后才会保存。');return;}
 const timetable=pending.timetable;const plan=bridge().getState().timetable?.plans?.find(p=>p.id===targetId);const max=Math.max(...timetable.courses.map(c=>c.endPeriod));
 area.innerHTML='<div class="import-preview"><strong>预览 · '+timetable.courses.length+' 条课程</strong><p>目标：'+e(plan?.name||'新计划')+'</p><label>学期名称<input id="import-name" value="'+e(pending.previewOptions?.name??timetable.semester.name)+'"></label><label>第 1 周开始日期<input id="import-date" type="date" value="'+e(pending.previewOptions?.startDate??(plan?.importSources?.some(s=>s.source.id===pending.source?.id)?plan.startDate:(timetable.semester.startDate||plan?.startDate||'')))+'"></label><div class="import-table-wrap"><table><thead><tr><th>课程</th><th>星期 / 节次</th><th>周次</th><th>教师 / 地点</th><th>时间</th></tr></thead><tbody>'+timetable.courses.map(c=>'<tr><td>'+e(c.courseName)+'</td><td>周'+('一二三四五六日'[c.weekday-1])+' / '+c.startPeriod+'-'+c.endPeriod+'</td><td>'+e(c.weeks.join(','))+'</td><td>'+e(c.teacher)+'<br>'+e(c.location)+'</td><td>'+e(c.startTime&&c.endTime?c.startTime+'–'+c.endTime:'按下方节次映射')+'</td></tr>').join('')+'</tbody></table></div>'
 +'<details '+(timetable.courses.some(c=>!c.startTime||!c.endTime)?'open':'')+'><summary>节次与上课时间（请核对）</summary><p class="import-help">优先使用文件中的时间；缺少时间时使用以下映射。空白项必须补全。</p><div class="import-periods">'+Array.from({length:max},(_,i)=>'<label>第 '+(i+1)+' 节<input type="time" data-period-start="'+i+'" value="'+e(pending.previewOptions?.periods?.[i]?.startTime??pending.periods?.find(p=>p.index===i+1)?.startTime??plan?.timeline?.[i]?.startTime??'')+'"><input type="time" data-period-end="'+i+'" value="'+e(pending.previewOptions?.periods?.[i]?.endTime??pending.periods?.find(p=>p.index===i+1)?.endTime??plan?.timeline?.[i]?.endTime??'')+'"></label>').join('')+'</div></details><div id="import-conflicts" class="import-help"></div><div class="import-preview-actions">'+button('append',plan?.importSources?.some(s=>s.source.id===pending.source?.id)?'确认更新此来源':'确认导入')+button('replace-semester','替换当前计划课程')+button('new','导入为新计划')+button('close','取消')+'</div></div>';decorateImportPreview(pending);if($('import-ack'))$('import-ack').checked=Boolean(pending.previewOptions?.ack);status('请核对课程、周次和时间；确认前不会修改数据。');conflicts();}
function importOptions(){const date=$('import-date').value;if(date&&!parseDate(date))throw new Error('学期日期无效');const periods=[...document.querySelectorAll('[data-period-start]')].map((node,i)=>({startTime:node.value,endTime:document.querySelector('[data-period-end="'+i+'"]').value}));return {planId:targetId,startDate:date,periods};}
function conflicts(){if(!pending?.timetable)return;try{const result=planAcademicImport(bridge().getState(),pending,'append',importOptions());showImportChanges(result);const next=result.next;const cards=next.timetable.plans.find(p=>p.id===next.timetable.selectedPlanId).cards;let n=0;for(let i=0;i<cards.length;i++)for(let j=i+1;j<cards.length;j++){const a=cards[i],b=cards[j];if(a.weekdays.some(d=>b.weekdays.includes(d))&&a.weekRule.weeks.some(w=>b.weekRule.weeks.includes(w))&&a.startTime<b.endTime&&b.startTime<a.endTime)n++;}$('import-conflicts').textContent=n?'发现 '+n+' 组时间冲突，确认后仍可导入。':'未发现时间冲突。';}catch(error){$('import-conflicts').textContent=userFacingError(error);}}
function commit(next){
 const old=bridge().getState();bridge().replaceState(next);
 try{window.v1EnsureState?.();window.renderAll();bridge().save();}
 catch(error){bridge().replaceState(old);window.v1EnsureState?.();window.renderAll();throw new Error('导入未保存，原数据已保留：'+userFacingError(error));}
 close();window.v1RenderNavigation?.();window.toast('导入完成');
}

function confirm(mode){if(mode==='cancel'){close();return;}if(!pending?.timetable)return;try{if($('academic-editor')?.querySelector('[data-edit-index]'))throw new Error('请先保存或取消课程纠正');if($('import-ack')&&!$('import-ack').checked)throw new Error('请先核对缺失信息及多教室安排');const options=importOptions();if(!options.startDate)throw new Error('请填写第 1 周开始日期，以便显示正确日期');pending.timetable.semester.name=$('import-name').value.trim()||'导入学期';const result=planAcademicImport(bridge().getState(),pending,mode,options);showImportChanges(result);if(mode==='replace-semester'){const count=bridge().getState().timetable.plans.find(p=>p.id===targetId)?.cards.filter(c=>c.type==='course').length||0;if(!window.confirm('将删除当前计划的 '+count+' 条课程（含手动修改），导入 '+pending.timetable.courses.length+' 条课程。通用安排和其他计划保留。'))return;}else if(result.counts.removed&&!window.confirm('学校已移除 '+result.counts.removed+' 门课程，将删除这些课程对应的时间卡。已手动修改的课程会保留。继续吗？'))return;commit(result.next);}catch(error){status(userFacingError(error),true);}}
function download(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function handle(action){try{
 if(/^edit-\d+$/.test(action)){openImportCourseEditor(pending,Number(action.slice(5)));return;}
 if(action==='edit-save'){const draft={...importOptions(),name:$('import-name').value,ack:$('import-ack')?.checked};saveImportCourseEditor(pending);pending.previewOptions=draft;preview();return;}
 if(action==='edit-cancel'){$('academic-editor').innerHTML='';return;}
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
 if(action==='browser-install')openBrowserInstall();
 if(action==='pick-file'){const f=await window.__mindstellarTimetableFiles?.pick();if(f)await importTimetableFile(f);return;}
 if(action==='academic-open'){const url=normalizeAcademicUrl($('academic-url').value);$('academic-url').value=url;if(window.__mindstellarSchoolBrowser){
   const ticket=revision,button=document.querySelector('[data-import-action="academic-open"]');button.disabled=true;
   try{
    const result=await window.__mindstellarSchoolBrowser.open({url});
    if(ticket!==revision||source!=='academic')return;
    if(result.payload)await parse(async()=>parseAcademic(result.payload));else status('已返回教务导入。');
   }finally{button.disabled=false;}
   return;
  }if(window.__mindstellarAcademic?.open){const result=await window.__mindstellarAcademic.open({url,browser:$('academic-browser')?.value||'chrome'});if(!result.ok)throw new AcademicUrlError(result.message||'浏览器启动失败，请检查安装后重试。');status('已打开教务网站，请保留浏览器中的知星接收页。');return;}const tab=window.open(url,'_blank');if(!tab)throw new AcademicUrlError('浏览器未能打开教务网站，请允许弹出窗口后重试，或复制网址自行打开。');tab.opener=null;status('已打开教务网站。登录并打开课表后，点击知星Browser读取课表。');}
 }catch(error){status(error instanceof AcademicUrlError?error.message:userFacingError(error),true);}}
function parseAcademic(payload){if(payload?.schema==='mindstellar.academic.capture.v2')return parseAcademicCapture(payload);if(payload?.schema!=='mindstellar.academic.capture.v1'||!Array.isArray(payload.tables))throw new Error('不是教务助手生成的课表文件');const candidates=[];for(const table of payload.tables){try{candidates.push(parseHTML(table));}catch{}}if(candidates.length!==1)throw new Error(candidates.length?'读取到多份课表，请在助手中选择具体课表后重试':'尚未识别此学校的课表格式，请使用 HTML 或 AI 导入，并提供样本进行适配');return {timetable:candidates[0]};}
export async function importTimetableFile(input){
 open();
 const ext=String(input?.name||'').split('.').pop().toLowerCase();
 if(!['json','html','htm','pdf','xlsx'].includes(ext)){status('不支持此文件，请选择 JSON、HTML、PDF 或 XLSX 课表。',true);return;}
 if(ext==='xlsx'){select('excel');await onChange({target:{id:'timetable-excel-file',files:[input]}});return;}
 select(ext==='json'?'backup':ext==='pdf'?'pdf':'html');
 return parse(async()=>{
  const f=limitedFile(input);
  if(ext==='pdf')return {timetable:await parsePdfFile(f,undefined,pdfjs)};
  const text=await f.text();
  if(ext==='html'||ext==='htm')return {timetable:parseHTML(text)};
  const data=JSON.parse(text);
  if(/^mindstellar\.academic\.capture\./.test(data.schema||''))return parseAcademic(data);
  const backup=readImportBackup(text);return backup.timetable?{timetable:backup.timetable}:{backup};
 });
}
export function initializeImportCenter(){
 if(window.__mindstellarImportCenterReady)return;
 window.__mindstellarImportCenterReady=true;
 initializeBrowserConnection();
 window.__mindstellarAcademic?.onResult(async message=>{if(!$('timetable-import-modal')?.classList.contains('open')||source!=='academic')return {ok:false,error:'请先打开时间表的教务导入预览。'};return await parse(async()=>parseAcademic(message.payload??message))??{ok:false,error:'导入已取消，请重试。'};});
 globalThis.pdfjsWorker={WorkerMessageHandler};globalThis.pdfjsLib=pdfjs;
 Object.assign(window,{importTimetableFile,openTimetableImportModal:open,selectTimetableImportSource:select,parseTimetableHtmlInput:()=>handle('html-parse'),parseTimetableAiInput:()=>handle('ai-parse'),parseTimetablePdfInput:()=>handle('pdf-parse'),confirmTimetableImport:confirm,copyTimetablePrompt:()=>handle('prompt'),importBackup:event=>{const file=event.target.files[0];if(!file)return;open();select('backup');parse(async()=>{const backup=readImportBackup(await limitedFile(file).text());return backup.timetable?{timetable:backup.timetable}:{backup};});}});
 document.addEventListener('mindstellar-academic-ready',()=>{bridgeReady=true;});
 document.addEventListener('mindstellar-academic-result',async event=>{
  const {requestId,payload}=event.detail||{};
  const ack=result=>{if(requestId)document.dispatchEvent(new CustomEvent('mindstellar-academic-ack',{detail:{requestId,...result}}));};
  if(!$('timetable-import-modal')?.classList.contains('open')||source!=='academic'){ack({ok:false,error:'接收页已关闭或已切换，请重新打开教务导入。'});return;}
  if(requestId&&received.has(requestId)){ack(await received.get(requestId));return;}
  const task=parse(async()=>parseAcademic(payload??event.detail)).then(result=>result??{ok:false,error:'导入已取消或已切换，请重试。'});
  if(requestId){received.set(requestId,task);if(received.size>100)received.delete(received.keys().next().value);}
  const result=await task;if(requestId&&!result.ok)received.delete(requestId);ack(result);
 });
 const style=document.createElement('style');style.textContent='.import-heading{display:flex;justify-content:space-between;align-items:center}.import-source-tabs{flex-wrap:wrap}.import-modal .import-source-tabs .btn.active{background:var(--accent)!important;color:var(--bg-card)!important;border-color:var(--accent)!important}.import-modal{box-sizing:border-box}.import-source-panel label,.import-preview label{display:grid;gap:5px;margin:8px 0;font-size:13px}.import-modal input:not([type=checkbox]),.import-modal select{box-sizing:border-box;max-width:100%;padding:8px;border:1px solid var(--border);border-radius:9px;background:var(--bg-card);color:var(--text)}.import-modal textarea{box-sizing:border-box;width:100%}.import-table-wrap{max-height:260px;overflow:auto;margin:12px 0}.import-table-wrap table{width:100%;border-collapse:collapse;font-size:12px}.import-table-wrap td,.import-table-wrap th{padding:8px;border-bottom:1px solid var(--border);text-align:left;min-width:75px}.import-periods,#excel-mapping{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px}.import-preview-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.import-preview-actions .btn{display:flex;align-items:center;justify-content:center;gap:6px}.import-preview .import-ack{display:flex;align-items:flex-start;gap:8px}.import-ack input{flex:none;margin-top:3px}.import-help{overflow-wrap:anywhere}';document.head.append(style);
 document.addEventListener('input',event=>{if(event.target.matches('[data-period-start],[data-period-end],#import-date'))conflicts();});
}
