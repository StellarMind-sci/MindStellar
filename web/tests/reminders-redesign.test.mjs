import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const ui=readFileSync(new URL('../modules/reminders-ui.mjs',import.meta.url),'utf8');
const css=readFileSync(new URL('../modules/reminders-styles.mjs',import.meta.url),'utf8');
test('dialog explicitly centers despite global margin reset',()=>assert.match(css,/margin:\s*auto/));
test('source change cannot restore an ID absent from its new options',()=>assert.match(ui,/list\.some\(.*selected/));
test('important event inline editor writes the existing shared keyDates collection',()=>{assert.match(ui,/renderImportantRows/);assert.match(ui,/state\.keyDates\.push/);assert.match(ui,/data-important-form/)});

import {repeatPreset,reminderError,timezoneOptions} from '../modules/reminders-ui-model.mjs';
test('repeat presets retain custom weekday and termination constraints',()=>{
 assert.equal(repeatPreset({frequency:'weekdays',weekdays:[1,2,3,4,5]}),'weekdays');
 assert.equal(repeatPreset({frequency:'weekdays',weekdays:[2,4]}),'custom');
 assert.equal(repeatPreset({frequency:'daily',count:3}),'custom');
 assert.equal(repeatPreset({frequency:'daily',until:'2027-01-01'}),'custom');
 assert.equal(repeatPreset({frequency:'yearly'}),'custom');
 for(const frequency of ['once','daily','odd-weeks','even-weeks','month-end']) assert.equal(repeatPreset({frequency}),frequency);
});
test('operational errors become actionable Chinese without raw implementation details',()=>{
 assert.match(reminderError(Error('disk full')),/存储空间/);
 assert.match(reminderError(Error('Invalid timezone')),/时区/);
 assert.equal(reminderError(Error('请选择开始日期')),'请选择开始日期');
 assert.doesNotMatch(reminderError(Error('TypeError: undefined at privateFunction')),/TypeError|privateFunction/);
});
test('timezone chooser has localized common cities and accepts only valid preserved zones',()=>{
 const zones=timezoneOptions('Invalid/Place');
 assert.equal(zones[''],'跟随设备'); assert.match(zones['Asia/Tokyo'],/东京/);
 assert.equal(zones['Invalid/Place'],undefined);
 assert.ok(Object.keys(zones).length>10);
});
