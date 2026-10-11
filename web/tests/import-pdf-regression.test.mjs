import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePdfTimetableText} from '../modules/pdf-timetable-adapter.mjs';
test('PDF keeps single periods and odd weeks',()=>{const result=parsePdfTimetableText('周二 第9节 职业规划 | 张老师 | A101 | 第1-8单周');assert.equal(result.courses[0].startPeriod,9);assert.deepEqual(result.courses[0].weeks,[1,3,5,7]);});
