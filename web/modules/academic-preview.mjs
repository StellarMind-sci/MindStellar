import {escapeHtml as e,icon} from './timetable-presentation.mjs';
import {normalizeTimetable} from './timetable-codec.mjs';
import {parseWeekText} from './timetable-layout.mjs';
const $=id=>document.getElementById(id);
export function decorateImportPreview(input){
 const table=$('timetable-import-preview')?.querySelector('table');if(!table)return;
 table.querySelector('thead tr').insertAdjacentHTML('beforeend','<th>纠正</th>');
 [...table.querySelectorAll('tbody tr')].forEach((row,i)=>row.insertAdjacentHTML('beforeend','<td><button type="button" class="btn" data-import-action="edit-'+i+'" aria-label="纠正第 '+(i+1)+' 条课程" title="纠正课程">'+icon('edit')+'</button></td>'));
 table.parentElement.insertAdjacentHTML('afterend','<div id="academic-editor"></div><div id="academic-diff" aria-live="polite"></div>');
 const messages=input.warnings||[];
 if(messages.length)$('academic-diff').insertAdjacentHTML('beforebegin','<details open><summary>需核对 '+messages.length+' 项</summary><ul>'+messages.map(w=>'<li>'+e(w)+'</li>').join('')+'</ul></details><label class="import-ack"><input type="checkbox" id="import-ack">已核对缺失信息及多教室安排</label>');
}
function cardText(c){return c.title+' · 周'+c.weekdays.join(',')+' · '+c.startTime+'–'+c.endTime+' · '+c.weekRule.weeks.join(',')+'周 · '+(c.location||'地点未提供')+(c.teacher?' · '+c.teacher:'')+(c.note?' · '+c.note:'');}
export function showImportChanges(result){
 const node=$('academic-diff');if(!node)return;
 const n=result.counts,labels={added:'新增',updated:'更新',removed:'删除',protected:'保护手动修改',replace:'替换'};
 node.innerHTML='<p>新增 '+n.added+' · 更新 '+n.updated+' · 删除 '+n.removed+' · 未变 '+n.unchanged+' · 保护 '+n.protected+'</p>'+
 (result.changes.length?'<details><summary>查看影响明细</summary>'+result.changes.map(c=>'<div class="import-change"><strong>'+labels[c.kind]+' · '+e(c.title)+'</strong>'+(c.before.length?'<p>当前：'+c.before.map(cardText).map(e).join('<br>')+'</p>':'')+(c.after.length?'<p>学校：'+c.after.map(cardText).map(e).join('<br>')+'</p>':'')+'</div>').join('')+'</details>':'');
}
const fields={courseName:'课程名称',weekday:'星期（1–7）',startPeriod:'开始节次',endPeriod:'结束节次',weeks:'教学周（如 1-4,6,8）',teacher:'教师',location:'教室',startTime:'开始时间',endTime:'结束时间',note:'备注'};
export function openImportCourseEditor(input,index){
 const course=input.timetable.courses[index];if(!course)throw new Error('课程不存在，请重新解析');
 $('academic-editor').innerHTML='<fieldset data-edit-index="'+index+'"><legend>纠正课程</legend><div class="import-periods">'+Object.entries(fields).map(([key,label])=>'<label>'+label+'<input data-course-field="'+key+'" type="'+(['startTime','endTime'].includes(key)?'time':['weekday','startPeriod','endPeriod'].includes(key)?'number':'text')+'" value="'+e(key==='weeks'?course.weeks.join(','):course[key])+'"></label>').join('')+'</div><button type="button" class="btn" data-import-action="edit-save">'+icon('save')+'保存纠正</button><button type="button" class="btn" data-import-action="edit-cancel">'+icon('close')+'取消纠正</button></fieldset>';
 $('academic-editor').scrollIntoView({block:'nearest'});
}
export function saveImportCourseEditor(input){
 const edit=$('academic-editor').querySelector('[data-edit-index]');if(!edit)return;
 const index=Number(edit.dataset.editIndex),next=structuredClone(input.timetable);
 for(const node of edit.querySelectorAll('[data-course-field]')){
  const key=node.dataset.courseField;
  next.courses[index][key]=key==='weeks'?parseWeekText(node.value,52):['weekday','startPeriod','endPeriod'].includes(key)?Number(node.value):node.value;
 }
 input.timetable=normalizeTimetable(next);
}
