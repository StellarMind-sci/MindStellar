import test from 'node:test';
import assert from 'node:assert/strict';
import {processReminders,validateRule} from '../modules/reminders-domain.mjs';
import {occurrencesBetween} from '../modules/reminders-schedule.mjs';
const rule=(extra={})=>({id:'r',title:'提醒',source:{type:'custom'},kind:'time',date:'2026-10-15',time:'09:00',triggers:[{anchor:'start',offsetMinutes:0}],...extra});
test('new rule created in current minute survives previous scheduler tick',()=>{const now=Date.parse('2026-10-15T09:00:35');const s={reminders:{lastTick:now-1000,rules:[rule({createdAt:now})]}};assert.equal(processReminders(s,now).length,1);assert.equal(processReminders(s,now+1000).length,0);});
test('ISO week parity and month end are supported',()=>{for(const [frequency,date,expected] of [['odd-weeks','2026-10-22',1],['even-weeks','2026-10-22',0],['month-end','2026-10-31',1]]){const r=rule({repeat:{frequency}});validateRule(r);const t=Date.parse(date+'T09:00:00');assert.equal(occurrencesBetween(r,{},t-1,t).length,expected);}});
test('cross-day end trigger uses end date',()=>{const r=rule({endDate:'2026-10-16',endTime:'08:00',triggers:[{anchor:'end',offsetMinutes:0}]});validateRule(r);const t=Date.parse('2026-10-16T08:00:00');assert.equal(occurrencesBetween(r,{},t-1,t).length,1);});
test('invalid timezone has actionable Chinese message',()=>{assert.throws(()=>validateRule(rule({timezone:'bad/zone'})),/时区.*设备/);});

test('ISO week parity follows ISO year across New Year',()=>{const r=rule({date:'2020-12-28',repeat:{frequency:'odd-weeks'}});for(const [date,expected] of [['2020-12-28',1],['2021-01-04',1],['2021-01-11',0]]){const t=Date.parse(date+'T09:00:00');assert.equal(occurrencesBetween(r,{},t-1,t).length,expected);}});
test('month end includes leap February and count cap',()=>{const r=rule({date:'2024-01-01',repeat:{frequency:'month-end',count:2}});const items=occurrencesBetween(r,{},Date.parse('2024-01-01'),Date.parse('2024-04-01'));assert.equal(items.length,2);assert.equal(new Date(items[1].at).getDate(),29);});
