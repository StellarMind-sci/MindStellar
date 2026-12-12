import test from 'node:test';import assert from 'node:assert/strict';import {createReportModel} from '../modules/report-experience.mjs';
test('search preserves immutable annotation custom date range and equivalent previous interval',()=>{
 const model=createReportModel({sessions:[],tasks:[],dayRecords:{}},{period:'range',anchor:'2026-11-02',today:'2026-11-08',range:{start:'2026-11-02',end:'2026-11-05'}});
 assert.deepEqual([model.range.start,model.range.end],['2026-11-02','2026-11-05']);assert.deepEqual([model.previousRange.start,model.previousRange.end],['2026-10-29','2026-11-01']);assert.equal(model.cur.daily.length,4);
 assert.throws(()=>createReportModel({}, {period:'range',anchor:'2026-11-02',today:'2026-11-08',range:{start:'bad',end:'2026-11-05'}}),RangeError);
});
