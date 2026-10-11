import {compactWeeks} from './timetable-layout.mjs';
const DAYS=['周一','周二','周三','周四','周五','周六','周日'];
export function isCardFieldVisible(card,key){
 const display=card.display||{};
 if(['title','color','location'].includes(key))return display[key]!==false;
 if(key==='startTime'||key==='endTime')return display[key]??display.time===true;
 return display[key]===true;
}
export function visibleCardFields(card){
 const fields=[];
 const add=(key,value)=>{if(value&&isCardFieldVisible(card,key))fields.push({key,value});};
 add('title',card.title);add('category',card.category);add('location',card.location?'@ '+card.location:'');
 add('teacher',card.teacher);add('className',card.className);add('participants',card.participants);
 add('weekdays',card.weekdays?.map(day=>DAYS[day-1]).join('、'));
 add('weeks','第 '+compactWeeks(card.weekRule?.weeks||[])+' 周');
 const start=isCardFieldVisible(card,'startTime'),end=isCardFieldVisible(card,'endTime');
 if(start&&end)fields.push({key:'time',value:card.startTime+'–'+card.endTime});
 else if(start)fields.push({key:'time',value:'开始 '+card.startTime});
 else if(end)fields.push({key:'time',value:'结束 '+card.endTime});
 add('note',card.note);return fields;
}

export function occurrenceDetails(item){
 const fields=visibleCardFields(item.card).filter(field=>field.key!=='title').map(field=>field.value);
 if(!item.ghost)return fields;
 const next='下次：'+(isCardFieldVisible(item.card,'weeks')?'第 '+item.nextWeek+' 周 · ':'')+item.nextDate.slice(5).replace('-','/');
 return ['非本周',next,...fields];
}
