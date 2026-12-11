import { clampSelectedWeek } from './timetable-workspace.mjs';

export const PIXELS_PER_MINUTE = 1.7;

export function normalizeClock(value) {
  let text = String(value ?? '').trim().replace('：', ':');
  if (/^\d{3,4}$/.test(text)) text = text.slice(0, -2) + ':' + text.slice(-2);
  if (!/^\d{1,2}:\d{2}$/.test(text)) throw new Error('请输入时间，例如 08:30 或 0830');
  const [hour, minute] = text.split(':').map(Number);
  if (hour > 23 || minute > 59) throw new Error('时间须在 00:00 到 23:59 之间');
  return String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0');
}
export function clockMinutes(value) {
  const [hour, minute] = normalizeClock(value).split(':').map(Number);
  return hour * 60 + minute;
}
export function minuteClock(value) {
  return String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
}
export function parseWeekText(value, maximum = 20) {
  const text = String(value ?? '').trim().replace(/[，、]/g, ',');
  if (!text) throw new Error('请至少选择一周');
  const count = clampSelectedWeek(maximum, 52), weeks = new Set();
  for (const item of text.split(',')) {
    const match = item.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) throw new Error('周次格式示例：1-8,10,12-16');
    const from = Number(match[1]), to = Number(match[2] || match[1]);
    if (from < 1 || to > count || from > to) throw new Error('周次须在 1 到 ' + count + ' 之间，范围从小到大');
    for (let week = from; week <= to; week++) weeks.add(week);
  }
  return [...weeks].sort((a,b) => a-b);
}
export function compactWeeks(weeks = []) {
  const sorted = [...new Set(weeks)].sort((a,b) => a-b), ranges = [];
  for (let i=0; i<sorted.length; i++) {
    const start = sorted[i]; let end = start;
    while (sorted[i+1] === end+1) end = sorted[++i];
    ranges.push(start === end ? String(start) : start + '-' + end);
  }
  return ranges.join(', ');
}
export function dateKey(date) {
  return date.getFullYear() + '-' + String(date.getMonth()+1).padStart(2,'0') + '-' + String(date.getDate()).padStart(2,'0');
}
export function parseDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return null;
  const [year,month,day] = value.split('-').map(Number), date = new Date(year,month-1,day,12);
  return dateKey(date) === value ? date : null;
}
function baseDate(plan, today) {
  const date = parseDate(plan.startDate) || new Date(today.getFullYear(),today.getMonth(),today.getDate(),12);
  const first = plan.weekStartsOn === 7 ? 0 : 1;
  date.setDate(date.getDate() - ((date.getDay()-first+7)%7));
  return date;
}
export function weekDate(plan, week, weekday, today = new Date()) {
  const date = baseDate(plan,today);
  const first = plan.weekStartsOn === 7 ? 7 : 1;
  date.setDate(date.getDate() + (week-1)*7 + (weekday-first+7)%7);
  return dateKey(date);
}
export function currentPlanWeek(plan, today = new Date()) {
  if (!parseDate(plan.startDate)) return 1;
  const start = baseDate(plan,today);
  const civil = date => Date.UTC(date.getFullYear(),date.getMonth(),date.getDate());
  return clampSelectedWeek(Math.floor((civil(today)-civil(start))/604800000)+1,plan.weekCount);
}
function timeOrNull(value) { try { return clockMinutes(value); } catch { return null; } }

export function effectiveTimeline(plan) {
  const source = Array.isArray(plan.timeline) ? plan.timeline : [];
  return source.map((slot,index) => {
    const startMinute = timeOrNull(slot.startTime);
    if (startMinute === null) return null;
    let endMinute = timeOrNull(slot.endTime);
    if (!slot.endTime) {
      const nextStart = source.slice(index+1).map(next => timeOrNull(next.startTime)).find(value => value !== null && value > startMinute);
      endMinute = Math.min(startMinute+45, nextStart ?? 1439, 1439);
    }
    if (endMinute === null || endMinute <= startMinute) return null;
    return { ...slot, index, number:index+1, startTime:minuteClock(startMinute), endTime:minuteClock(endMinute), startMinute,endMinute };
  }).filter(Boolean);
}
export function validateTimeline(timeline) {
  if (!Array.isArray(timeline) || !timeline.length) throw new Error('请至少保留一个时间段');
  let previousEnd = -1;
  for (const slot of timeline) {
    const start = clockMinutes(slot.startTime), end = clockMinutes(slot.endTime);
    if (end <= start) throw new Error('结束时间须晚于开始时间');
    if (start < previousEnd) throw new Error('时间段不能重叠，请按先后顺序排列');
    previousEnd = end;
  }
  return true;
}
function isSkipped(card,week,weekday,plan,today) {
  return (card.exceptions || []).some(exception => {
    if (exception?.action !== 'skip') return false;
    const sameWeek = Number(exception.week) === week || (exception.date && exception.date === weekDate(plan,week,weekday,today));
    const sameDay = (!exception.weekday && !exception.weekdays) || Number(exception.weekday) === weekday || exception.weekdays?.includes(weekday);
    return sameWeek && sameDay;
  });
}
function overlaps(a,b) {
  return a.weekday === b.weekday && a.startMinute < b.endMinute && b.startMinute < a.endMinute;
}
function assignLanes(items) {
  const commit = group => {
    const ends = [];
    for (const item of group) {
      let lane = ends.findIndex(end => end <= item.startMinute);
      if (lane < 0) lane = ends.length;
      ends[lane] = item.endMinute; item.lane = lane;
    }
    group.forEach(item => { item.laneCount = ends.length; });
  };
  for (let day=1;day<=7;day++) {
    const sorted = items.filter(item => item.weekday === day).sort((a,b) => a.startMinute-b.startMinute || b.endMinute-a.endMinute);
    let group=[],end=-1;
    for (const item of sorted) {
      if (item.startMinute >= end && group.length) { commit(group); group=[]; }
      group.push(item); end = Math.max(group.length===1 ? -1 : end,item.endMinute);
    }
    if (group.length) commit(group);
  }
}
export function projectTimetable(plan, requestedWeek, today = new Date()) {
  const week = clampSelectedWeek(requestedWeek,plan.weekCount), active=[],future=[],unscheduledCards=[];
  for (const card of plan.cards || []) {
    const startMinute=timeOrNull(card.startTime), endMinute=timeOrNull(card.endTime);
    if (startMinute === null || endMinute === null || endMinute <= startMinute || !card.weekdays?.length) { unscheduledCards.push(card); continue; }
    const weeks = [...new Set(card.weekRule?.weeks || [])].filter(w => w >= 1 && w <= plan.weekCount).sort((a,b)=>a-b);
    for (const weekday of card.weekdays) {
      const nextWeek = weeks.find(w => w >= week && !isSkipped(card,w,weekday,plan,today));
      if (!nextWeek) continue;
      const item = {card,cardId:card.id,key:card.id+'-'+weekday,weekday,startMinute,endMinute,ghost:nextWeek !== week,nextWeek,nextDate:weekDate(plan,nextWeek,weekday,today),lane:0,laneCount:1};
      (item.ghost ? future : active).push(item);
    }
  }
  assignLanes(active);
  const occurrences=[...active];
  future.sort((a,b)=>a.nextWeek-b.nextWeek || a.weekday-b.weekday || a.startMinute-b.startMinute);
  for (const item of future) if (!occurrences.some(other=>overlaps(item,other))) occurrences.push(item);
  const timeline=effectiveTimeline(plan).filter(slot=>!slot.hidden);
  const starts=[...timeline.map(slot=>slot.startMinute),...occurrences.map(item=>item.startMinute)];
  const ends=[...timeline.map(slot=>slot.endMinute),...occurrences.map(item=>item.endMinute)];
  const originMinute=starts.length ? Math.min(...starts) : 480;
  const endMinute=ends.length ? Math.max(...ends) : 1080;
  for (const item of occurrences) { item.top=(item.startMinute-originMinute)*PIXELS_PER_MINUTE; item.height=(item.endMinute-item.startMinute)*PIXELS_PER_MINUTE; }
  // Labels live on a separate rail; very short slots retain their true geometry.
  let labelEnd=0;
  const labels=[...timeline].sort((a,b)=>a.startMinute-b.startMinute).map(slot=>{
    const actualTop=(slot.startMinute-originMinute)*PIXELS_PER_MINUTE;
    const actualHeight=(slot.endMinute-slot.startMinute)*PIXELS_PER_MINUTE;
    const height=Math.max(plan.timelineMode==='blocks'?48:36,actualHeight);
    const anchor=actualTop+actualHeight/2;
    const top=Math.max(0,labelEnd,anchor-height/2);labelEnd=top+height;
    return {...slot,top,height,anchor,shifted:height!==actualHeight||top!==actualTop};
  });
  const gaps=[];let covered=originMinute;
  for(const slot of [...timeline].sort((a,b)=>a.startMinute-b.startMinute)){
    if(slot.startMinute>covered)gaps.push({startMinute:covered,endMinute:slot.startMinute});
    covered=Math.max(covered,slot.endMinute);
  }
  if(covered<endMinute&&timeline.length)gaps.push({startMinute:covered,endMinute});
  for(const gap of gaps){gap.startTime=minuteClock(gap.startMinute);gap.endTime=minuteClock(gap.endMinute);gap.top=(gap.startMinute-originMinute)*PIXELS_PER_MINUTE;gap.height=(gap.endMinute-gap.startMinute)*PIXELS_PER_MINUTE;gap.labelVisible=gap.height>=40&&!labels.some(label=>label.top<gap.top+gap.height/2+17&&label.top+label.height>gap.top+gap.height/2-17);}
  const dayOrder=plan.weekStartsOn===7 ? [7,1,2,3,4,5,6] : [1,2,3,4,5,6,7];
  return {week,originMinute,endMinute,height:Math.max((endMinute-originMinute)*PIXELS_PER_MINUTE,labelEnd),pixelsPerMinute:PIXELS_PER_MINUTE,timeline,labels,gaps,occurrences,unscheduledCards,days:dayOrder.map(weekday=>({weekday,date:weekDate(plan,week,weekday,today),today:weekDate(plan,week,weekday,today)===dateKey(today)}))};
}
