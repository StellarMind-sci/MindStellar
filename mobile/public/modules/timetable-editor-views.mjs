import {DAYS,escapeHtml as e,icon,button,iconButton} from './timetable-presentation.mjs';
import {compactWeeks} from './timetable-layout.mjs';
import {cardColor} from './timetable-image.mjs';
import {SHARE_TARGETS} from './timetable-share.mjs';
import {isCardFieldVisible} from './timetable-card-display.mjs';
import {brandIcon} from './timetable-brand-icons.mjs';

const attr=(name,value)=>name+'="'+e(value)+'"';
const input=(label,name,value,type='text',extra='',control='')=>'<div class="tt-field"><div class="tt-field-label"><label for="tt-input-'+name+'">'+label+'</label>'+control+'</div><input id="tt-input-'+name+'" type="'+type+'" name="'+name+'" value="'+e(value)+'" '+extra+'></div>';
export function heading(title,description='',action=''){
 const redundant=['时间表管理','时间卡设置','时间表资料','编辑时间卡','新建时间卡','时间轴设置','分享这张时间表','使用帮助'].includes(title);
 if(redundant&&!action)return '';
 return '<div class="timetable-v2-heading">'+(!redundant&&title?'<h3>'+e(title)+'</h3>':'')+action+'</div>';
}
function eye(card,key,label){const visible=isCardFieldVisible(card,key);return iconButton('toggle-display',visible?'eye':'eyeOff',(visible?'隐藏':'显示')+label,'data-display-field="'+key+'" aria-pressed="'+visible+'"','tt-eye '+(visible?'is-visible':''));}
export function plansView(data){
  const rows=data.plans.map((plan,index)=>'<article class="tt-plan-row '+(data.selectedPlanId===plan.id?'selected':'')+'" data-plan-row="'+e(plan.id)+'" draggable="true"><button class="tt-plan-select" data-v2-action="select-plan" '+attr('data-plan-id',plan.id)+'>'+icon(plan.icon)+' '+e(plan.name)+'<small>'+plan.cards.length+' 张时间卡 · '+plan.weekCount+' 周'+(data.selectedPlanId===plan.id?' · 正在查看':'')+'</small></button><div class="tt-row-actions">'+iconButton('plan-up','up','上移时间表',attr('data-plan-id',plan.id)+(index===0?' disabled':''))+iconButton('plan-down','down','下移时间表',attr('data-plan-id',plan.id)+(index===data.plans.length-1?' disabled':''))+iconButton('edit-plan','edit','编辑时间表',attr('data-plan-id',plan.id))+iconButton('share-plan','share','分享与导出',attr('data-plan-id',plan.id))+iconButton('delete-plan','trash','删除时间表',attr('data-plan-id',plan.id))+'</div></article>').join('');
  const legacy=data.courses.length?'<section class="tt-section"><h4>原有课表仍完整保留</h4><p class="tt-hint">可复制为新的时间表。只含节次的旧课程需要补全钟点时间；原始资料不会被覆盖。</p>'+(data.semesters.length?data.semesters:[{id:'legacy',name:'旧课表'}]).map(s=>button('copy-legacy','复制 '+e(s.name||'旧学期'),attr('data-semester-id',s.id))).join(' ')+'</section>':'';
  return heading('时间表管理','选择时间表后，其时间轴、时间卡与分享内容会一起切换。',iconButton('new-plan','plus','添加时间表'))+'<div class="tt-plan-list">'+(rows||'<p class="tt-hint">还没有时间表，请点击右上角“＋”。</p>')+'</div>'+legacy;
}
export function planEditor(plan){
 return heading('时间表资料','设定名称、日期与周数；取消不会保存。')+'<div class="tt-form">'+input('名称','plan-name',plan.name)+ '<label class="tt-field">模板<select name="plan-template"><option value="general" '+(plan.template==='general'?'selected':'')+'>通用时间表</option><option value="study" '+(plan.template==='study'?'selected':'')+'>学习时间表</option></select></label>'+input('开始日期','plan-startDate',plan.startDate,'date')+input('结束日期（可选）','plan-endDate',plan.endDate,'date')+input('周数','plan-weekCount',plan.weekCount,'number','min="1" max="52"')+'<label class="tt-field">每周起始日<select name="plan-weekStartsOn"><option value="1">周一</option><option value="7" '+(plan.weekStartsOn===7?'selected':'')+'>周日</option></select></label></div>';
}
export function cardsView(plan){
 if(!plan)return heading('时间卡设置','请先创建时间表。',iconButton('new-plan','plus','添加时间表'));
 return heading(plan.name+' · 时间卡','这里列出全部时间卡，包括非本周和已结束的安排。点击查看详情、编辑或设置卡面信息。',iconButton('new-general-card','plus','添加时间卡'))+'<div class="timetable-v2-card-list">'+plan.cards.map(card=>'<button class="timetable-v2-card-tile" data-v2-action="show-detail" '+attr('data-card-id',card.id)+' style="--card-color:'+cardColor(card.color)+'"><strong>'+e(card.title)+'</strong><small>'+card.weekdays.map(day=>DAYS[day-1]).join('、')+' · '+e(card.startTime&&card.endTime?card.startTime+'–'+card.endTime:'待补全时间')+'</small><small>'+(card.type==='course'?'课程':'通用安排')+'</small></button>').join('')+'</div>'+(plan.cards.length?'':'<p class="tt-hint">还没有时间卡，点击右上角“＋”添加。</p>');
}
export function detailView(card){
 const fields=[['类型',card.type==='course'?'课程':'通用安排'],['时间',card.startTime&&card.endTime?card.startTime+'–'+card.endTime:'待补全时间'],['星期',card.weekdays.map(day=>DAYS[day-1]).join('、')],['周次',compactWeeks(card.weekRule.weeks)],['地点',card.location],['教师',card.teacher],['班级',card.className],['参与者',card.participants],['备注',card.note]];
 return heading(card.title,'时间卡详情',iconButton('edit-card','edit','编辑时间卡',attr('data-card-id',card.id)))+'<dl class="tt-detail">'+fields.filter(([,v])=>v).map(([label,value])=>'<dt>'+label+'</dt><dd>'+e(value)+'</dd>').join('')+'</dl>';
}
export function cardEditor(card,plan){
 const course=card.type==='course';
 const field=(label,key,type='text',extra='')=>input(label,key,key==='category'?({study:'学习',general:'一般'}[card[key]]||card[key]):card[key],type,extra,eye(card,key,label));
 const fields=field(course?'课程名称':'标题','title')+field('类别','category')+field('颜色','color','color')+field(course?'教室':'地点','location')+(course?field('教师','teacher')+field('班级','className'):field('参与者','participants'));
 const check=(name,label,checked,extra='')=>'<label><input type="checkbox" name="'+name+'" '+(checked?'checked ':'')+extra+'>'+label+'</label>';
 const modes={all:'全选',odd:'单周',even:'双周',custom:'逐周选择'};
 return '<div class="tt-week-modes">'+['course','general'].map(type=>button('card-type',icon(type==='course'?'academic':'general')+(type==='course'?'课程时间卡':'通用时间卡'),attr('data-time-card-type',type),type===card.type?'active':'')).join('')+'</div><section class="tt-section"><div class="tt-form">'+fields+'<div class="tt-field full"><div class="tt-field-label"><label for="tt-input-note">备注</label>'+eye(card,'note','备注')+'</div><textarea id="tt-input-note" name="note">'+e(card.note)+'</textarea></div></div></section><section class="tt-section"><div class="tt-form">'+field('开始时间','startTime','text','inputmode="numeric" placeholder="0830 或 08:30"')+field('结束时间','endTime','text','inputmode="numeric" placeholder="0945 或 09:45"')+'</div><div class="tt-section-heading"><h4>星期</h4>'+eye(card,'weekdays','星期')+'</div><div class="tt-checks">'+DAYS.map((day,index)=>check('weekday',day,card.weekdays.includes(index+1),'value="'+(index+1)+'"')).join('')+'</div></section><section class="tt-section"><div class="tt-section-heading"><h4>'+(course?'教学周次':'适用周次')+'</h4>'+eye(card,'weeks','周次')+'</div><div class="tt-week-modes">'+Object.entries(modes).map(([mode,label])=>button('week-mode',label,attr('data-week-mode',mode),card.weekRule.mode===mode?'active':'')).join('')+'</div><div class="tt-week-grid">'+Array.from({length:plan.weekCount},(_,index)=>button('week-toggle',String(index+1),'data-week="'+(index+1)+'" aria-pressed="'+card.weekRule.weeks.includes(index+1)+'"',card.weekRule.weeks.includes(index+1)?'active':'')).join('')+'</div><p class="tt-hint">已选：'+e(compactWeeks(card.weekRule.weeks)||'未选择')+'</p><div class="tt-form">'+input('手动输入周次','weekText',card.weekText??compactWeeks(card.weekRule.weeks),'text','placeholder="1-8,10,12-16"')+'<div style="align-self:end">'+button('apply-weeks','应用周次')+'</div></div></section>';
}
export function timelineView(draft){
 const clock=(slot,index,field,label)=>'<label class="tt-clock-field"><input type="text" inputmode="numeric" data-timeline-field="'+field+'" value="'+e(slot[field])+'" aria-label="第 '+(index+1)+' 段'+label+'" placeholder="0830"><input type="time" data-clock-picker="'+field+'" value="'+e(/^\d{2}:\d{2}$/.test(slot[field])?slot[field]:'')+'" aria-label="选择第 '+(index+1)+' 段'+label+'"></label>';
 return heading('时间轴设置','直接输入 0830 或 08:30，也可使用时钟选择器；“＋”在当前行后插入，保存前不会改变原时间表。')+'<label class="tt-field">显示模式<select class="tt-timeline-mode" data-timeline-mode><option value="clock" '+(draft.mode==='clock'?'selected':'')+'>真实时钟</option><option value="blocks" '+(draft.mode==='blocks'?'selected':'')+'>命名区块</option></select></label><div class="tt-timeline-labels">序号 / 名称 / 开始 / 结束 / 隐藏</div>'+draft.rows.map((slot,index)=>'<div class="tt-timeline-row" data-timeline-index="'+index+'"><span>'+(index+1)+'</span><input data-timeline-field="label" value="'+e(slot.label)+'" aria-label="第 '+(index+1)+' 段名称">'+clock(slot,index,'startTime','开始时间')+clock(slot,index,'endTime','结束时间')+'<label title="隐藏时间段"><input type="checkbox" data-timeline-field="hidden" '+(slot.hidden?'checked':'')+' aria-label="隐藏第 '+(index+1)+' 段"></label><div class="tt-row-actions">'+iconButton('timeline-insert','plus','在此后插入时间段')+iconButton('timeline-delete','trash','删除此时间段',draft.rows.length===1?'disabled':'')+'</div></div>').join('');
}
export function shareView(plan,week,selected,format='png'){
 if(!plan)return '<p class="tt-hint">请先创建时间表。</p>';
 const formats=[['png','图片'],['pdf','PDF'],['xlsx','Excel'],['json','JSON']];
 return '<p class="tt-share-plan">'+e(plan.name)+' · 第 '+week+' 周</p><div class="tt-share-formats" aria-label="文件格式">'+formats.map(([key,label])=>button('share-format',label,'data-share-format="'+key+'" aria-pressed="'+(format===key)+'"',format===key?'active':'')).join('')+'</div><p class="tt-hint">'+(['png','pdf'].includes(format)?'导出当前周。':'导出完整时间表，包含隐藏字段。')+'</p><div data-share-status role="status">正在生成文件…</div><img id="timetable-share-preview" alt="当前周时间表预览" hidden><div class="tt-file-summary" data-file-summary hidden></div><div class="tt-week-modes">'+button('share-system',icon('share')+'保存或分享','disabled')+'</div>';

}
