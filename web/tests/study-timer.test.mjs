import test from 'node:test';
import assert from 'node:assert/strict';
import {createStudyTimer,startStudyTimer,syncStudyTimer,pauseStudyTimer,endStudyTimer,restoreStudyTimer,isStudyMode,canRecordStudy} from '../modules/study-timer-domain.mjs';

test('free learning starts at zero and excludes paused time at exact 899/900 second boundary',()=>{
 const timer=createStudyTimer({mode:'free'});
 startStudyTimer(timer,1000);syncStudyTimer(timer,900000);
 assert.equal(timer.elapsedSeconds,899);assert.equal(canRecordStudy(timer),false);
 pauseStudyTimer(timer,900000);syncStudyTimer(timer,999000);assert.equal(timer.elapsedSeconds,899);
 startStudyTimer(timer,1000000);endStudyTimer(timer,1001000);
 assert.equal(timer.elapsedSeconds,900);assert.equal(canRecordStudy(timer),true);
 assert.equal(timer.intervals.length,2);assert.equal(timer.duration-timer.remaining,900);
});
test('countdown caps at its actual end, not the late wakeup or log-save timestamp',()=>{
 const timer=createStudyTimer({mode:'custom',durationSeconds:60});
 startStudyTimer(timer,1000);syncStudyTimer(timer,120000);
 assert.equal(timer.elapsedSeconds,60);assert.equal(timer.remaining,0);
 assert.equal(timer.intervals[0].end,61000);assert.equal(timer.running,false);
 assert.equal(canRecordStudy(timer),true);
});
test('custom rest runs but never counts as learning',()=>{
 const timer=createStudyTimer({mode:'break-custom',durationSeconds:900});startStudyTimer(timer,1000);endStudyTimer(timer,901000);
 assert.equal(isStudyMode(timer.mode),false);assert.equal(canRecordStudy(timer),false);
});
test('serializable running timer resumes wall clock without duplicate intervals',()=>{
 const timer=createStudyTimer({mode:'free'});startStudyTimer(timer,1000);syncStudyTimer(timer,6000);
 const restored=restoreStudyTimer(JSON.parse(JSON.stringify(timer)),11000);
 assert.equal(restored.elapsedSeconds,10);pauseStudyTimer(restored,16000);
 assert.equal(restored.elapsedSeconds,15);assert.deepEqual(restored.intervals,[{start:1000,end:16000}]);
});
test('invalid mode, invalid bounds and backwards timestamps cannot manufacture duration',()=>{
 assert.throws(()=>createStudyTimer({mode:'wat'}));assert.throws(()=>createStudyTimer({mode:'custom',durationSeconds:NaN}));
 assert.throws(()=>createStudyTimer({mode:'custom',durationSeconds:60.5}));
 const timer=createStudyTimer({mode:'free'});startStudyTimer(timer,5000);syncStudyTimer(timer,3000);assert.equal(timer.elapsedSeconds,0);
 syncStudyTimer(timer,6000);assert.equal(timer.elapsedSeconds,1);
});
test('repeated start/stop cannot duplicate interval time; pauses count only when running',()=>{
 const timer=createStudyTimer({mode:'free'});startStudyTimer(timer,1000);startStudyTimer(timer,2000);
 pauseStudyTimer(timer,4000);pauseStudyTimer(timer,5000);assert.equal(timer.pauseCount,1);
 endStudyTimer(timer,9000);endStudyTimer(timer,10000);assert.equal(timer.elapsedSeconds,3);
});
