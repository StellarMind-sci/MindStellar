import { projectTimetable, compactWeeks } from './timetable-layout.mjs';
import { cardColor } from './timetable-image.mjs';
import {visibleCardFields,isCardFieldVisible,occurrenceDetails} from './timetable-card-display.mjs';

export const DAYS=['周一','周二','周三','周四','周五','周六','周日'];
const ICONS={
  save:'<path d="M5 3h12l4 4v14H3V3zM7 3v6h10V3M7 21v-8h10v8"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01"/>',
  academic:'<path d="m2 9 10-5 10 5-10 5zM6 11v6c4 3 8 3 12 0v-6M22 9v8"/>',
  cards:'<rect x="5" y="5" width="15" height="16" rx="2"/><path d="M15 2H4a2 2 0 0 0-2 2v12M8 10h9M8 14h9M8 18h5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  import:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  export:'<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  clockGear:'<path d="M11 19a8 8 0 1 1 8-9M11 5v6l-3 2"/><path d="m17 12 1.2 1.2 1.8-.1.4 1.8 1.4 1.1-.9 1.6.2 1.8-1.8.5-1.1 1.4-1.6-.9-1.8.2-.5-1.8-1.4-1.1.9-1.6-.2-1.8 1.8-.5z"/><circle cx="17.2" cy="17.2" r="1.6"/>',
  left:'<path d="m14 5-7 7 7 7"/>',right:'<path d="m10 5 7 7-7 7"/>',
  up:'<path d="m5 14 7-7 7 7"/>',down:'<path d="m5 10 7 7 7-7"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:'<path d="m3 3 18 18M9.8 5.2A12 12 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3.1 3.9M6.2 6.2A20 20 0 0 0 2 12s3.5 7 10 7a12 12 0 0 0 5.2-1.2M10 10a3 3 0 0 0 4 4"/>',
  folder:'<path d="M3 7V4h6l2 3h10v13H3zM3 10h18"/>',
  edit:'<path d="m16 3 5 5-12 12-6 1 1-6zM14 5l5 5"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 8a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4M12 16v.01"/>',
  share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.5 10.5 7-4m-7 7 7 4"/>',
  file:'<path d="M14 3H5v18h14V8zM14 3v5h5M8 12h8M8 16h6"/>',
  spark:'<path d="m12 3 2.6 6.4L21 12l-6.4 2.6L12 21l-2.6-6.4L3 12l6.4-2.6z"/>',
  qq:'<ellipse cx="12" cy="13" rx="6" ry="8"/><path d="M8 9h.01M16 9h.01M10 12h4M6 13l-3 4m15-4 3 4M7 21H4m13 0h3"/>',
  wechat:'<path d="M14 14c-1 1-3 2-5 2l-4 2 1-4C0 8 5 3 11 4c4 0 7 2 7 5"/><path d="M22 15c0-3-3-5-6-5s-6 2-6 5 3 5 6 5l4 2-1-3c2-1 3-2 3-4M7 9h.01M12 9h.01M14 14h.01M18 14h.01"/>',
  star:'<path d="m12 3 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/>',
  moments:'<circle cx="12" cy="12" r="9"/><path d="m12 3 4 7-4 2M20 8h-8l-2 4M20 17l-4-7M12 21l4-7-4-2M4 17h8l2-4M4 7l4 7"/>',
  general:'<path d="m12 3 9 9-9 9-9-9z"/>'
};
export function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
export function icon(name){return '<svg class="tt-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICONS[name]||ICONS.general)+'</svg>';}
export function button(action,label,attributes='',className=''){return '<button type="button" class="timetable-v2-button '+className+'" data-v2-action="'+action+'" '+attributes+'>'+label+'</button>';}
export function iconButton(action,name,label,attributes='',className=''){return '<button type="button" class="tt-icon-button '+className+'" data-v2-action="'+action+'" aria-label="'+escapeHtml(label)+'" title="'+escapeHtml(label)+'" '+attributes+'>'+icon(name)+'</button>';}
export function cardLines(card){
  return visibleCardFields(card).filter(field=>field.key!=='title').map(field=>field.value);
}
function occurrenceCard(item){
  const card=item.card,left=item.lane/item.laneCount*100,width=100/item.laneCount;
  const subtitle=occurrenceDetails(item).map(line=>'<small>'+escapeHtml(line)+'</small>').join('');
  const label=card.title+' · '+card.startTime+'–'+card.endTime+(item.ghost?' · 非本周，下次 '+item.nextDate:'');
  const title=isCardFieldVisible(card,'title')?'<strong>'+escapeHtml(card.title)+'</strong>':'';
  return '<button type="button" class="timetable-v2-card'+(item.ghost?' is-ghost':'')+'" data-v2-action="show-detail" data-card-id="'+escapeHtml(card.id)+'" aria-label="'+escapeHtml(label)+'" title="'+escapeHtml(label)+'" style="--card-color:'+cardColor(isCardFieldVisible(card,'color')?card.color:'#c5ccc2')+';top:'+item.top+'px;height:'+item.height+'px;left:calc('+left+'% + 5px);width:calc('+width+'% - 10px)"><span class="tt-card-content">'+title+subtitle+(!title&&!subtitle?icon('cards'):'')+'</span></button>';
}
export function renderGrid(plan,week){
  const projection=projectTimetable(plan,week);
  const head='<thead><tr><th class="tt-time-head">'+button('open-timeline',icon('clock')+'<span>时间</span>','aria-label="设置时间轴" title="设置时间轴"','tt-time-corner')+'</th>'+projection.days.map(day=>'<th class="'+(day.today?'is-today':'')+'">'+DAYS[day.weekday-1]+'<small>'+day.date.slice(5).replace('-','/')+'</small></th>').join('')+'</tr></thead>';
  const gaps=projection.gaps.map(gap=>'<span class="tt-gap-band" style="top:'+gap.top+'px;height:'+gap.height+'px"></span>').join('');
  const bands=gaps+projection.timeline.map(slot=>'<span class="tt-slot-band" style="top:'+((slot.startMinute-projection.originMinute)*projection.pixelsPerMinute)+'px;height:'+((slot.endMinute-slot.startMinute)*projection.pixelsPerMinute)+'px"></span>').join('');
  const time='<th scope="row"><div class="tt-day-track tt-time-track" style="height:'+projection.height+'px">'+gaps+projection.gaps.filter(gap=>gap.labelVisible).map(gap=>'<span class="tt-gap-label" style="top:'+(gap.top+gap.height/2-17)+'px">空档<small>'+gap.startTime+'–'+gap.endTime+'</small></span>').join('')+projection.labels.map(slot=>'<span class="tt-slot-label'+(slot.shifted?' tt-slot-callout':'')+'" style="top:'+slot.top+'px;height:'+slot.height+'px"><b>'+slot.number+'</b><small>'+slot.startTime+'–'+slot.endTime+'</small>'+(plan.timelineMode==='blocks'?'<em>'+escapeHtml(slot.label)+'</em>':'')+'</span>').join('')+'<svg class="tt-label-leaders" viewBox="0 0 12 '+projection.height+'" preserveAspectRatio="none" aria-hidden="true">'+projection.labels.filter(slot=>slot.shifted).map(slot=>'<path d="M0 '+(slot.top+slot.height/2)+' L10 '+slot.anchor+' H12"/>').join('')+'</svg></div></th>';
  const cells=projection.days.map(day=>'<td><div class="tt-day-track" style="height:'+projection.height+'px">'+bands+projection.occurrences.filter(item=>item.weekday===day.weekday).map(occurrenceCard).join('')+'</div></td>').join('');
  const invalid=projection.unscheduledCards.length?'<div class="tt-notice">'+icon('help')+'有 '+projection.unscheduledCards.length+' 张时间卡需要补全时间或星期。'+button('manage-cards','查看并补全时间')+'</div>':'';
  const empty=projection.occurrences.length?'':'<p class="tt-hint tt-week-empty">本周暂无安排'+(plan.cards.length?'，可切换周次或查看时间卡设置。':'，点击右上角“＋”添加时间卡。')+'</p>';
  return invalid+'<div class="tt-grid-scroll"><table class="timetable-v2-grid" aria-label="每周时间表"><colgroup><col class="tt-time-col">'+projection.days.map(()=>'<col>').join('')+'</colgroup>'+head+'<tbody><tr>'+time+cells+'</tr></tbody></table></div>'+empty;
}
export function renderMobileSchedule(plan,week,weekday,view='agenda'){
  const projection=projectTimetable(plan,week);
  const selected=projection.days.find(day=>day.weekday===weekday)||projection.days[0];
  const tabs='<div class="mobile-schedule-mode" role="group" aria-label="课表视图">'+['agenda','week'].map(mode=>button('mobile-view',mode==='agenda'?'日程':'周视图','data-view="'+mode+'" aria-pressed="'+(view===mode)+'"')).join('')+'</div>';
  if(view==='week')return tabs+renderGrid(plan,week);
  const days='<div class="mobile-schedule-days" role="group" aria-label="选择日期">'+projection.days.map(day=>button('mobile-day','<span>'+DAYS[day.weekday-1].slice(1)+'</span><strong>'+Number(day.date.slice(-2))+'</strong>','data-day="'+day.weekday+'" aria-label="'+day.date+' '+DAYS[day.weekday-1]+'" aria-pressed="'+(day.weekday===selected.weekday)+'"',day.today?'is-today':'')).join('')+'</div>';
  const items=projection.occurrences.filter(item=>item.weekday===selected.weekday&&!item.ghost).sort((a,b)=>a.startMinute-b.startMinute);
  const cards=items.map(item=>'<button type="button" class="mobile-agenda-card" data-v2-action="show-detail" data-card-id="'+escapeHtml(item.card.id)+'" style="--card-color:'+cardColor(item.card.color)+'"><span class="mobile-agenda-time"><strong>'+item.card.startTime+'</strong><small>'+item.card.endTime+'</small></span><span class="mobile-agenda-content"><strong>'+escapeHtml(item.card.title)+'</strong>'+cardLines(item.card).map(line=>'<small>'+escapeHtml(line)+'</small>').join('')+'</span>'+icon('right')+'</button>').join('');
  const invalid=projection.unscheduledCards.length?'<p class="tt-notice">有 '+projection.unscheduledCards.length+' 张时间卡尚未排入日程。'+button('manage-cards','补全时间')+'</p>':'';
  return tabs+days+'<h2 class="mobile-agenda-date">'+selected.date.replaceAll('-',' / ')+'</h2><div class="mobile-agenda-list">'+(cards||'<div class="mobile-agenda-empty">'+icon('calendar')+'<p>这一天暂无安排</p>'+button('new-general-card',icon('plus')+'添加安排')+'</div>')+'</div>'+invalid;
}
export function renderPlanner(plan,data,menuMarkup='',weekEditorOpen=false){
  const week=plan?Math.max(1,Math.min(plan.weekCount,Number(data.currentWeek)||1)):1,max=plan?.weekCount||1,today=new Date();
  const dateLabel=today.getFullYear()+'年'+(today.getMonth()+1)+'月'+today.getDate()+'日 '+DAYS[(today.getDay()+6)%7];
  const editor=weekEditorOpen?'<input class="tt-week-input" data-v2-week-input type="number" min="1" max="'+max+'" value="'+week+'" aria-label="输入周数">':'<button type="button" class="tt-week-label" data-v2-action="edit-week" title="点击输入周数" '+(!plan?'disabled':'')+'>第 '+week+' 周</button>';
  const body=plan?renderMobileSchedule(plan,week,data.mobileDay||((today.getDay()+6)%7+1),data.mobileView):'<section class="timetable-v2-empty"><div class="tt-empty-icon">'+icon('calendar')+'</div><h2>创建你的第一张时间表</h2><p>添加课程或通用安排，也可以先导入旧课表。</p>'+button('new-plan',icon('plus')+'创建时间表')+'</section>';
  return '<div class="timetable-v2 timetable-v3"><section class="tt-planner"><header class="timetable-v2-toolbar"><button type="button" class="tt-identity" data-v2-action="title-manage" aria-label="打开时间表管理"><span class="tt-brand-icon">'+icon('calendar')+'</span><span><span class="tt-plan-title" role="heading" aria-level="1">'+escapeHtml(plan?.name||'我的时间表')+'</span><span class="tt-subtitle">时间表</span></span></button><div class="tt-week">'+iconButton('previous-week','left','上一周',week<=1?'disabled':'','tt-week-arrow')+'<div class="tt-week-center">'+editor+'<input class="tt-week-range" type="range" min="1" max="'+max+'" value="'+week+'" data-v2-week-progress aria-label="拖动选择周数" style="--fill:'+(max>1?(week-1)/(max-1)*100:0)+'%" '+(!plan?'disabled':'')+'><time class="tt-today">今天 · '+dateLabel+'</time></div>'+iconButton('next-week','right','下一周',week>=max?'disabled':'','tt-week-arrow')+'</div><div class="timetable-v2-actions">'+iconButton('open-create-menu','plus','创建','aria-expanded="'+(data.surface==='create')+'"')+iconButton('open-import-menu','import','导入','aria-expanded="'+(data.surface==='import')+'"')+iconButton('open-timetable-settings','clockGear','时间表设置')+menuMarkup+'</div></header>'+body+'</section></div>';
}
