import test from 'node:test';
import assert from 'node:assert/strict';
import {projectLearningHeatmap,learningHeatmapHTML} from '../modules/learning-heatmap.mjs';
import {createReportModel} from '../modules/report-experience.mjs';
test('shared annual projection includes real study and completed tasks, never fills absent or future activity',()=>{
 const state={sessions:[{mode:'focus25',startAt:'2026-11-22T10:00:00',durationSec:1800},{mode:'break',startAt:'2026-11-22T10:00:00',durationSec:600},{mode:'free',startAt:'2026-11-23T10:00:00',durationSec:3600},{mode:'custom',startAt:'2026-11-22T10:00:00',durationSec:-1}],tasks:[{completed:true,completedAt:'2026-11-21T12:00:00'},{completed:false,completedAt:'2026-11-20T12:00:00'}]};
 const before=JSON.stringify(state),data=projectLearningHeatmap(state,'2026-11-22');assert.equal(data.activeDays,2);assert.equal(data.totalMinutes,30);assert.equal(data.cells.filter(x=>!x.padding).length,365);assert.equal(data.cells.length%7,0);assert.equal(data.weeks,53);assert.equal(JSON.stringify(state),before);
 assert.equal(createReportModel(state,{today:'2026-11-22',anchor:'2026-11-22'}).heatmap,learningHeatmapHTML(state,'2026-11-22'));
 assert.equal(projectLearningHeatmap({},'2024-03-01').activeDays,0);assert.match(learningHeatmapHTML({},'2026-11-22'),/暂无学习记录/);
});
