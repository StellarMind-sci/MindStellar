import test from 'node:test';
import assert from 'node:assert/strict';
import * as report from '../modules/report-experience.mjs';

const stamp = text => new Date(text).getTime();
const start=stamp('2026-11-07T23:40:00'),midnight=stamp('2026-11-08T00:00:00'),end=stamp('2026-11-08T00:20:00');
const session = () => ({id:'one',mode:'free',startAt:new Date(start).toISOString(),endAt:new Date(end).toISOString(),durationSec:1800,
  studyIntervals:[{start,end:midnight},{start:midnight+10*60_000,end}],
  flow:{qualified:true,seconds:1800,thresholdMinutes:30,source:'monitored',intervals:[{start,end:midnight,source:'monitored'},{start:midnight+10*60_000,end,source:'monitored'}]}});

test('free study joins ordinary totals without changing start-day accounting or counting rest',()=>{
  const state={sessions:[session(),{...session(),id:'rest',mode:'break-custom'},{id:'old',mode:'focus30',startAt:'2026-11-07T10:00:00',durationSec:600}]};
  const result=report.aggregateReportRange(state,{start:'2026-11-07',end:'2026-11-08'});
  assert.equal(result.totalMin,40);assert.equal(result.sessionCount,2);
  assert.equal(result.daily[0].minutes,40);assert.equal(result.daily[1].minutes,0);
});

test('qualified flow clips across local midnight even if the session started outside report range',()=>{
  const state={sessions:[session()]},before=JSON.stringify(state);
  const first=report.aggregateReportRange(state,{start:'2026-11-07',end:'2026-11-07'});
  const second=report.aggregateReportRange(state,{start:'2026-11-08',end:'2026-11-08'});
  assert.equal(first.daily[0].flowMinutes,20);assert.equal(second.daily[0].flowMinutes,10);
  assert.equal(first.flowMinutes,20);assert.equal(second.flowMinutes,10);
  assert.equal(second.totalMin,0);
  assert.equal(JSON.stringify(state),before);
});

test('timeline stores exact gaps and provenance without constructing intervals for legacy sessions',()=>{
  assert.equal(typeof report.projectReportTimeline,'function');
  const result=report.projectReportTimeline([session(),{id:'legacy',mode:'custom',startAt:'2026-11-08T10:00:00',durationSec:3600}],'2026-11-08');
  assert.deepEqual(result.flowIntervals.map(({start,end,source})=>({start,end,source})),[{start:midnight+10*60_000,end,source:'monitored'}]);
  assert.deepEqual(result.studyIntervals.map(({start,end})=>({start,end})),[{start:midnight+10*60_000,end}]);
  assert.equal(result.legacyCount,1);
});

test('malformed, disqualified and legacy flow metadata never manufactures a flow series',()=>{
  const variants=[undefined,{qualified:true}, {...session().flow,qualified:false}, {...session().flow,seconds:Infinity},
    {...session().flow,intervals:[{start:NaN,end,source:'monitored'}]},
    {...session().flow,intervals:[{start:end,end:start,source:'monitored'}]},
    {...session().flow,intervals:[{start,end,source:'unknown'}]},
    {...session().flow,intervals:[{start,end,source:'monitored'},{start,end,source:'monitored'}]},
    {...session().flow,seconds:2000}];
  for(const flow of variants) {
    const result=report.aggregateReportRange({sessions:[{...session(),flow}]},{start:'2026-11-07',end:'2026-11-08'});
    assert.equal(result.flowMinutes,0);
  }
});

test('flow must fit the real effective study intervals and total duration',()=>{
  const altered={...session(),flow:{...session().flow,seconds:2400,intervals:[{start,end,source:'monitored'}]}};
  assert.equal(report.aggregateReportRange({sessions:[altered]},{start:'2026-11-07',end:'2026-11-08'}).flowMinutes,0);
  assert.deepEqual(report.projectReportTimeline([{...session(),studyIntervals:[{start,end:start-1}]}],'2026-11-08').studyIntervals,[]);
});

test('timeline renders separate exact spans with keyboard inspection and escaped labels',()=>{
  assert.equal(typeof report.renderReportTimeline,'function');
  const timeline=report.projectReportTimeline([{...session(),id:'<script>alert(1)</script>'}],'2026-11-07');
  const html=report.renderReportTimeline(timeline);
  assert.ok(html.includes('data-report-flow-span'));
  assert.ok(html.includes('tabindex="0"'));
  assert.ok(html.includes('00:00'));
  assert.equal(html.includes('<script>'),false);
  assert.ok(html.includes('data-report-timeline-detail'));
});

test('report UI renders pink trend and timeline, inspects intervals and changes selected date',()=>{
  const prior=globalThis.document,output={textContent:''},timeline={outerHTML:''};
  const area={innerHTML:'',querySelector:selector=>selector==='[data-report-timeline-detail]'?output:timeline,contains:()=>true};
  const elements={'report-period':{value:'week'},'report-anchor':{value:'2026-11-07'},'report-render-area':area};
  globalThis.document={getElementById:id=>elements[id],createElement:()=>({}),head:{append(){}}};
  try {
    const experience=report.initializeReportExperience({getState:()=>({sessions:[session()]}),today:()=> '2026-11-08'});
    experience.render();
    assert.ok(area.innerHTML.includes('data-flow-line'));
    assert.ok(area.innerHTML.includes('data-report-flow-span'));
    assert.equal(typeof area.onclick,'function');
    area.onclick({target:{closest:()=>({dataset:{timelineLabel:'心流 23:40–00:00 · 20 分钟 · 设备监测'}})}});
    assert.equal(output.textContent,'心流 23:40–00:00 · 20 分钟 · 设备监测');
    area.onchange({target:{matches:()=>true,value:'2026-11-08'}});
    assert.ok(timeline.outerHTML.includes('value="2026-11-08"'));
    assert.ok(timeline.outerHTML.includes('00:10–00:20'));
  } finally {globalThis.document=prior;}
});
