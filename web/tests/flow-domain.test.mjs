import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlow, transitionFlow, summarizeFlow, flowQuote, reserveFlowDraft, settleFlowDraft} from '../modules/flow-domain.mjs';

const minute = 60_000;
const make = options => createFlow({id:'flow-1',now:0,...options});
const event = (flow,type,now,extra={}) => transitionFlow(flow,{type,now,...extra});
const finish = (minutes=30,options={}) => event(make(options),'end',minutes*minute);

test('quote uses exact integer percentage boundaries and reserves maximum loss',()=>{
  for(const [minutes,rate] of [[30,5],[32,5],[33,6],[60,15],[120,35],[165,50],[180,50]]) {
    const quote=flowQuote(103,minutes);
    assert.equal(quote.ratePercent,rate);
    assert.equal(quote.profit,Math.floor(103*rate/100));
    assert.equal(quote.loss,103+Math.floor(103*rate/100));
    assert.equal(quote.maxLoss,103+Math.floor(206*rate/100));
    assert.equal(quote.reserve,quote.maxLoss);
  }
  assert.equal(flowQuote(0,30).reserve,0);
});

test('threshold validates finite integer input and reversed clocks without changing original state',()=>{
  for(const bad of [NaN,Infinity,'30',29,181,30.2])assert.throws(()=>make({thresholdMinutes:bad}));
  for(const bad of [NaN,Infinity,-1,1.2,'20'])assert.throws(()=>flowQuote(bad,30));
  assert.throws(()=>make({now:NaN}));
  let flow=make();flow=event(flow,'tick',1000);
  assert.throws(()=>event(flow,'end',999));
  assert.throws(()=>event(flow,'tick',NaN));
  assert.throws(()=>event({...flow,segments:[{intervals:[{start:4,end:2}]}]},'tick',2000));
  assert.equal(flow.lastAt,1000);
  assert.equal(JSON.stringify(flow),JSON.stringify(JSON.parse(JSON.stringify(flow))));
});

test('selected threshold applies to every segment and earlier qualified intervals survive pauses',()=>{
  let flow=make({thresholdMinutes:30});
  flow=event(flow,'pause',20*minute);
  flow=event(flow,'resume',25*minute);
  flow=event(flow,'pause',55*minute);
  flow=event(flow,'resume',60*minute);
  flow=event(flow,'end',70*minute);
  const summary=summarizeFlow(flow,70*minute);
  assert.equal(summary.qualified,true);
  assert.equal(summary.seconds,1800);
  assert.deepEqual(summary.intervals,[{start:25*minute,end:55*minute,source:'monitored'}]);
  assert.equal(summary.pauseCount,2);
  assert.equal(summarizeFlow(finish(29),29*minute).qualified,false);
  assert.equal(summarizeFlow(finish(44,{thresholdMinutes:45}),44*minute).seconds,0);
});

test('third user pause requires confirmation; cancelling keeps segment then confirmed pause fails whole flow',()=>{
  let flow=make({pauseCount:2});
  flow=event(flow,'pause',30*minute);
  assert.equal(flow.pauseCount,2);
  assert.equal(flow.status,'active');
  assert.equal(flow.pauseConfirmationRequired,true);
  flow=event(flow,'cancel-pause',31*minute);
  assert.equal(summarizeFlow(flow,31*minute).seconds,1860);
  flow=event(flow,'pause',32*minute);
  flow=event(flow,'pause',33*minute,{confirmed:true});
  assert.equal(flow.status,'paused');
  assert.equal(flow.pauseCount,3);
  assert.equal(summarizeFlow(flow,33*minute).qualified,false);
  flow=event(flow,'resume',34*minute);
  assert.equal(summarizeFlow(event(flow,'end',70*minute),70*minute).seconds,0);
});

test('grey waiting excludes exact gap without resetting segment or increasing pauses',()=>{
  let flow=make();flow=event(flow,'grey',20*minute);
  flow=event(flow,'allow',25*minute);
  flow=event(flow,'end',35*minute);
  const summary=summarizeFlow(flow,35*minute);
  assert.equal(summary.seconds,1800);
  assert.deepEqual(summary.intervals,[{start:0,end:20*minute,source:'monitored'},{start:25*minute,end:35*minute,source:'monitored'}]);
  assert.equal(flow.pauseCount,0);
});

test('first violation gets fifteen seconds, duplicated observation dedupes, second event fails globally',()=>{
  let flow=make();flow=event(flow,'violation',30*minute,{eventId:'one'});
  flow=event(flow,'violation',30*minute+5000,{eventId:'one'});
  assert.equal(flow.violationCount,1);
  flow=event(flow,'corrected',30*minute+14_999);
  assert.equal(summarizeFlow(flow,31*minute).qualified,true);
  flow=event(flow,'violation',32*minute,{eventId:'two'});
  assert.equal(summarizeFlow(flow,32*minute).qualified,false);
  let timeout=event(make(),'violation',1000,{eventId:'one'});
  timeout=event(timeout,'corrected',16_000);
  assert.equal(timeout.disqualified,true);
});

test('grey change cannot erase first violation correction deadline',()=>{
  let flow=event(make(),'violation',1000,{eventId:'one'});
  flow=event(flow,'grey',2000);
  flow=event(flow,'allow',16_000);
  assert.equal(flow.disqualified,true);
});

test('offscreen fully immersed preserves exact self-rated span and excludes review waiting',()=>{
  let flow=make();flow=event(flow,'offscreen',20*minute);
  flow=event(flow,'offscreen-return',30*minute);
  assert.equal(summarizeFlow(flow,31*minute).pendingReview,true);
  flow=event(flow,'review',32*minute,{rating:'all'});
  flow=event(flow,'end',37*minute);
  const summary=summarizeFlow(flow,37*minute);
  assert.equal(summary.seconds,2100);
  assert.deepEqual(summary.intervals,[{start:0,end:20*minute,source:'monitored'},{start:20*minute,end:30*minute,source:'offscreen-self-rated'},{start:32*minute,end:37*minute,source:'monitored'}]);
  assert.equal(summary.source,'mixed');
});

test('partial self-rating keeps offscreen ordinary study but ends segment and keeps earlier qualification',()=>{
  let flow=event(make(),'offscreen',30*minute);
  flow=event(flow,'offscreen-return',40*minute);
  flow=event(flow,'review',41*minute,{rating:'partial'});
  flow=event(flow,'end',50*minute);
  const summary=summarizeFlow(flow,50*minute);
  assert.equal(summary.seconds,1800);
  assert.deepEqual(summary.excludedStudyIntervals,[]);
  assert.equal(flow.pauseCount,0);
});

test('none self-rating excludes only offscreen study and fails full flow with aggravated loss',()=>{
  let flow=event(make({stake:100}),'offscreen',30*minute);
  flow=event(flow,'offscreen-return',40*minute);
  flow=event(flow,'review',41*minute,{rating:'none'});
  flow=event(flow,'end',45*minute);
  assert.deepEqual(summarizeFlow(flow,45*minute).excludedStudyIntervals,[{start:30*minute,end:40*minute}]);
  const draft={sp:1000};reserveFlowDraft(draft,flow,{now:45*minute});
  const settled=settleFlowDraft(draft,flow,{baseSP:100,effectiveSeconds:2100,now:45*minute});
  assert.equal(settled.stakeDelta,-110);
  assert.equal(draft.sp,890);
});

test('disconnect excludes unknown interval and reliable flow survives; confirmed fault refunds without income',()=>{
  let flow=event(make({stake:100}),'disconnect',20*minute);
  flow=event(flow,'reconnect',25*minute);
  flow=event(flow,'end',35*minute);
  assert.equal(summarizeFlow(flow,35*minute).seconds,1800);
  const draft={sp:1000};reserveFlowDraft(draft,flow,{now:35*minute});
  flow=event(flow,'fault-confirmed',35*minute);
  const settled=settleFlowDraft(draft,flow,{baseSP:100,effectiveSeconds:2100,now:35*minute});
  assert.equal(settled.stakeDelta,0);
  assert.equal(settled.bonusSP,0);
  assert.equal(draft.sp,1000);
});

test('pending review or disconnected recovery cannot settle speculative losses',()=>{
  let flow=event(make({stake:10}),'offscreen',10*minute);
  flow=event(flow,'end',20*minute);
  const draft={sp:100};reserveFlowDraft(draft,flow,{now:20*minute});
  assert.throws(()=>settleFlowDraft(draft,flow,{baseSP:1,effectiveSeconds:1200,now:20*minute}));
  let lost=event(make(),'disconnect',10*minute);lost=event(lost,'end',20*minute);
  assert.throws(()=>settleFlowDraft({sp:100},lost,{baseSP:1,effectiveSeconds:1200,now:20*minute}));
});

test('ledger reserves max loss once then settles profit and proportional flow bonus exactly once',()=>{
  const flow=finish(30,{stake:103}),draft={sp:1000};
  const first=reserveFlowDraft(draft,flow,{sourceId:'study-1',now:30*minute});
  assert.equal(first.reserve,113);assert.equal(draft.sp,887);
  reserveFlowDraft(draft,flow,{sourceId:'study-1',now:30*minute});assert.equal(draft.sp,887);
  const settlement=settleFlowDraft(draft,flow,{sourceId:'study-1',baseSP:101,effectiveSeconds:2400,now:30*minute});
  assert.equal(settlement.bonusSP,15);assert.equal(settlement.stakeDelta,5);assert.equal(draft.sp,1020);
  const snapshot=JSON.stringify(draft);
  assert.deepEqual(settleFlowDraft(draft,flow,{sourceId:'study-1',baseSP:999,effectiveSeconds:2400,now:30*minute}),settlement);
  assert.equal(JSON.stringify(draft),snapshot);
  assert.equal(draft.spHistory.filter(row=>row.kind==='flow-bonus').length,1);
  assert.equal(draft.spHistory.filter(row=>row.kind==='flow-stake').length,1);
});

test('normal failure releases excess reserve and zero stake never adds penalty',()=>{
  const flow=finish(10,{stake:103}),draft={sp:1000};reserveFlowDraft(draft,flow,{now:10*minute});
  assert.equal(settleFlowDraft(draft,flow,{baseSP:100,effectiveSeconds:600,now:10*minute}).stakeDelta,-108);
  assert.equal(draft.sp,892);
  const noStake={sp:0};settleFlowDraft(noStake,finish(10),{baseSP:20,effectiveSeconds:600,now:10*minute});assert.equal(noStake.sp,0);
});

test('insufficient funds, missing reserve, ledger collision and malformed totals leave draft unchanged',()=>{
  const flow=finish(30,{stake:100}),draft={sp:109};
  assert.throws(()=>reserveFlowDraft(draft,flow,{now:30*minute}));assert.deepEqual(draft,{sp:109});
  assert.throws(()=>settleFlowDraft(draft,flow,{baseSP:1,effectiveSeconds:1800,now:30*minute}));assert.deepEqual(draft,{sp:109});
  const funded={sp:1000};reserveFlowDraft(funded,flow,{sourceId:'one',now:30*minute});
  assert.throws(()=>reserveFlowDraft(funded,finish(30,{id:'different',stake:100}),{sourceId:'one',now:30*minute}));
  for(const bad of [NaN,-1,'10'])assert.throws(()=>settleFlowDraft(funded,flow,{sourceId:'one',baseSP:bad,effectiveSeconds:1800,now:30*minute}));
  assert.throws(()=>settleFlowDraft(funded,flow,{sourceId:'one',baseSP:100,effectiveSeconds:100,now:30*minute}));
});

test('explicit intervals feed persists exact ranges without auto-accrual or overlapping reward',()=>{
  let flow=make({manualIntervals:true});
  flow=event(flow,'interval',10*minute,{start:0,end:10*minute});
  flow=event(flow,'interval',40*minute,{start:20*minute,end:40*minute});
  assert.throws(()=>event(flow,'interval',41*minute,{start:30*minute,end:41*minute}));
  flow=event(flow,'end',50*minute);
  assert.equal(summarizeFlow(flow,50*minute).seconds,1800);
});

test('ending before offscreen review still joins fully self-rated interval to original segment',()=>{
  let flow=event(make(),'offscreen',20*minute);
  flow=event(flow,'end',30*minute);
  flow=event(flow,'review',31*minute,{rating:'all'});
  assert.equal(summarizeFlow(flow,31*minute).seconds,1800);
});

test('disconnect cannot turn an unobserved gap into violation timeout',()=>{
  let flow=event(make(),'violation',1000,{eventId:'one'});
  flow=event(flow,'disconnect',2000);
  flow=event(flow,'reconnect',10*minute);
  assert.equal(flow.disqualified,false);
  flow=event(flow,'corrected',10*minute+5000);
  assert.equal(flow.disqualified,false);
});

test('paused foreground observations cannot cancel earlier qualified learning',()=>{
  let flow=event(make(),'pause',30*minute);
  flow=event(flow,'violation',31*minute,{eventId:'one'});
  flow=event(flow,'tick',32*minute);
  assert.equal(flow.violationCount,0);
  assert.equal(summarizeFlow(flow,32*minute).qualified,true);
});

test('manual intervals cannot retroactively fill grey or paused gaps',()=>{
  let flow=make({manualIntervals:true});
  flow=event(flow,'grey',10*minute);flow=event(flow,'allow',20*minute);
  assert.throws(()=>event(flow,'interval',30*minute,{start:0,end:30*minute}));
});

test('one flow cannot settle again under an alternate source id',()=>{
  const flow=finish(),draft={sp:100};
  settleFlowDraft(draft,flow,{sourceId:'one',baseSP:100,effectiveSeconds:1800,now:30*minute});
  const before=JSON.stringify(draft);
  assert.throws(()=>settleFlowDraft(draft,flow,{sourceId:'two',baseSP:100,effectiveSeconds:1800,now:30*minute}));
  assert.equal(JSON.stringify(draft),before);
});

test('self-review does not reopen monitored accrual while helper remains disconnected',()=>{
  let flow=event(make(),'offscreen',10*minute);
  flow=event(flow,'disconnect',11*minute);
  flow=event(flow,'offscreen-return',20*minute);
  flow=event(flow,'review',21*minute,{rating:'all'});
  assert.equal(summarizeFlow(flow,40*minute).seconds,0);
  assert.equal(summarizeFlow(flow,40*minute).pendingRecovery,true);
});

test('timestamps outside JavaScript date range are rejected before account mutation',()=>{
  assert.throws(()=>make({now:Number.MAX_SAFE_INTEGER}));
  const flow=event(make({stake:10}),'tick',1000),draft={sp:100};
  assert.throws(()=>reserveFlowDraft(draft,flow,{now:999}));
  assert.deepEqual(draft,{sp:100});
});

test('terminal disconnected flow can resolve recovery without reopening any earning span',()=>{
  let flow=event(make(),'disconnect',30*minute);
  flow=event(flow,'end',35*minute);
  assert.equal(summarizeFlow(flow,35*minute).pendingRecovery,true);
  flow=event(flow,'reconnect',40*minute);
  assert.equal(flow.status,'ended');assert.equal(flow.open,null);
  const summary=summarizeFlow(flow,45*minute);
  assert.equal(summary.pendingRecovery,false);
  assert.equal(summary.seconds,1800);
  assert.deepEqual(summary.intervals,[{start:0,end:30*minute,source:'monitored'}]);
  const settled=settleFlowDraft({sp:0},flow,{baseSP:10,effectiveSeconds:2100,now:45*minute});
  assert.equal(settled.qualified,true);
  assert.throws(()=>event(flow,'reconnect',46*minute));
});
