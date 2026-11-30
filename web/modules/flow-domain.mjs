/** Pure flow accounting. All times are epoch milliseconds, supplied by the caller.
 * Transitions return a new JSON value. Draft ledger helpers mutate only their draft.
 * segments[].intervals stores exact trusted spans; open is the currently accruing
 * span. Grey/disconnection gaps keep a segment; a user pause/partial review ends it.
 * manualIntervals disables automatic spans and accepts `interval` events instead.
 */
const SOURCES = new Set(['monitored','offscreen-self-rated']);
const MODES = new Set(['ready','grey','violation','disconnected','offscreen','review']);
const fail = message => { throw new Error(message); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const integer = (value,min=0,max=Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value>=min && value<=max;
const timestamp = value => { if(!integer(value,0,8_640_000_000_000_000))fail('时间无效，请重新开始计时。');return value; };
const identifier = value => {if(typeof value!=='string'||!value.trim()||value.length>256)fail('记录标识无效。');return value;};
const copy = value => JSON.parse(JSON.stringify(value));
const sumSeconds = intervals => intervals.reduce((sum,row)=>sum+(row.end-row.start)/1000,0);

export function flowQuote(stake,minutes=30) {
  if(!integer(stake)||!integer(minutes,30,180))fail('心流时长需为 30–180 分钟，投入需为非负整数。');
  const ratePercent=Math.min(50,5+Math.floor((minutes-30)/3));
  // Integer percentage math avoids binary floating point rounding at floor edges.
  const profit=Math.floor(stake*ratePercent/100),maxLoss=stake+Math.floor(stake*ratePercent*2/100);
  if(!Number.isSafeInteger(maxLoss)||!Number.isSafeInteger(stake*ratePercent*2))fail('投入数值过大，请减少投入。');
  return {stake,thresholdMinutes:minutes,ratePercent,rate:ratePercent/100,profit,loss:stake+profit,maxLoss,reserve:maxLoss,successReturn:stake+profit};
}

export function createFlow({id,thresholdMinutes=30,stake=0,now,pauseCount=0,manualIntervals=false}={}) {
  identifier(id);timestamp(now);const quote=flowQuote(stake,thresholdMinutes);
  if(!integer(pauseCount)||typeof manualIntervals!=='boolean')fail('心流配置无效。');
  return {version:1,id,thresholdMinutes,stake,quote,createdAt:now,lastAt:now,status:'active',monitor:'ready',connected:true,
    pauseCount,pauseConfirmationRequired:false,disqualified:false,failureReason:null,aggravated:false,cancelled:false,
    violationCount:0,violationIds:[],activeViolation:null,pendingReview:null,excludedStudyIntervals:[],
    manualIntervals,segments:[{id:0,closed:false,intervals:[]}],currentSegment:0,open:manualIntervals?null:{start:now,source:'monitored'}};
}

function validateFlow(flow) {
  if(!object(flow)||flow.version!==1)fail('心流记录无效，请恢复有效记录。');
  identifier(flow.id);timestamp(flow.createdAt);timestamp(flow.lastAt);
  const quote=flowQuote(flow.stake,flow.thresholdMinutes);
  if(flow.lastAt<flow.createdAt||!object(flow.quote)||JSON.stringify(flow.quote)!==JSON.stringify(quote)||
    !['active','paused','ended'].includes(flow.status)||!MODES.has(flow.monitor)||
    !integer(flow.pauseCount)||!integer(flow.violationCount)||!Array.isArray(flow.violationIds)||
    flow.violationIds.length!==flow.violationCount||new Set(flow.violationIds).size!==flow.violationCount||
    !Array.isArray(flow.segments)||!flow.segments.length||!Array.isArray(flow.excludedStudyIntervals))fail('心流记录已损坏，请恢复有效记录。');
  for(const key of ['pauseConfirmationRequired','disqualified','aggravated','cancelled','manualIntervals','connected'])if(typeof flow[key]!=='boolean')fail('心流记录状态无效。');
  flow.violationIds.forEach(identifier);
  let end=flow.createdAt;
  for(const [index,segment] of flow.segments.entries()) {
    if(!object(segment)||segment.id!==index||typeof segment.closed!=='boolean'||!Array.isArray(segment.intervals))fail('心流区间无效。');
    for(const row of segment.intervals) {
      if(!object(row)||!SOURCES.has(row.source))fail('心流区间来源无效。');
      timestamp(row.start);timestamp(row.end);
      if(row.start<end||row.end<=row.start||row.end>flow.lastAt)fail('心流区间时间无效。');
      end=row.end;
    }
  }
  if(flow.currentSegment!==null&&(!integer(flow.currentSegment,0,flow.segments.length-1)||flow.segments[flow.currentSegment].closed))fail('心流连续段无效。');
  if(flow.open!==null) {
    if(!object(flow.open)||!SOURCES.has(flow.open.source))fail('心流起点无效。');
    timestamp(flow.open.start);
    if(flow.open.start<end||flow.open.start>flow.lastAt||flow.currentSegment===null||flow.status!=='active'||flow.monitor!=='ready'||!flow.connected||flow.disqualified||flow.cancelled||flow.manualIntervals)fail('心流起点状态无效。');
  }
  if(flow.activeViolation!==null) {
    if(!object(flow.activeViolation))fail('违规状态无效。');
    identifier(flow.activeViolation.eventId);timestamp(flow.activeViolation.startedAt);timestamp(flow.activeViolation.deadline);
    if(!integer(flow.activeViolation.suspendedMs)||flow.activeViolation.deadline!==flow.activeViolation.startedAt+15_000+flow.activeViolation.suspendedMs)fail('违规纠正时间无效。');
    if(flow.activeViolation.suspendedAt!==null)timestamp(flow.activeViolation.suspendedAt);
  }
  if(flow.pendingReview!==null) {
    if(!object(flow.pendingReview))fail('离屏区间无效。');
    timestamp(flow.pendingReview.start);
    if(!integer(flow.pendingReview.segment,0,flow.segments.length-1))fail('离屏连续段无效。');
    if(flow.pendingReview.start>flow.lastAt)fail('离屏区间无效。');
    if(flow.pendingReview.end!==null&&(timestamp(flow.pendingReview.end)<flow.pendingReview.start||flow.pendingReview.end>flow.lastAt))fail('离屏区间无效。');
  }
  for(const row of flow.excludedStudyIntervals) {
    timestamp(row.start);timestamp(row.end);if(row.end<row.start||row.end>flow.lastAt)fail('剔除学习区间无效。');
  }
  return flow;
}

function addInterval(flow,start,end,source='monitored') {
  if(end===start)return;
  if(flow.currentSegment===null)fail('当前没有连续心流段。');
  const intervals=flow.segments[flow.currentSegment].intervals,last=intervals.at(-1);
  if(last&&last.end===start&&last.source===source)last.end=end;
  else intervals.push({start,end,source});
}
function closeOpen(flow,now) {
  if(flow.open){addInterval(flow,flow.open.start,now,flow.open.source);flow.open=null;}
}
function newSegment(flow) {
  if(flow.currentSegment!==null)return;
  const id=flow.segments.length;flow.segments.push({id,closed:false,intervals:[]});flow.currentSegment=id;
}
function closeSegment(flow) {
  if(flow.currentSegment!==null)flow.segments[flow.currentSegment].closed=true;
  flow.currentSegment=null;
}
function openIfReady(flow,now) {
  if(flow.status==='active'&&flow.monitor==='ready'&&flow.connected&&!flow.disqualified&&!flow.cancelled&&!flow.pendingReview) {
    newSegment(flow);if(!flow.manualIntervals)flow.open={start:now,source:'monitored'};
  }
}
function disqualify(flow,reason) {
  flow.disqualified=true;flow.failureReason||=reason;flow.open=null;flow.activeViolation=null;
}
function suspendViolation(flow,now) {
  if(flow.activeViolation)flow.activeViolation.suspendedAt??=now;
}
function resumeViolation(flow,now) {
  const violation=flow.activeViolation;
  if(violation&&violation.suspendedAt!==null) {
    const gap=now-violation.suspendedAt;
    violation.suspendedMs+=gap;violation.deadline+=gap;violation.suspendedAt=null;
  }
}

export function transitionFlow(input,event) {
  validateFlow(input);
  if(!object(event)||typeof event.type!=='string')fail('心流操作无效。');
  const now=timestamp(event.now);if(now<input.lastAt)fail('时间发生倒退，请检查设备时间。');
  const flow=copy(input);
  const allowed=new Set(['tick','pause','cancel-pause','resume','grey','allow','violation','corrected','offscreen','offscreen-return','review','disconnect','reconnect','fault-confirmed','end','interval']);
  if(!allowed.has(event.type))fail('未知心流操作。');
  const resolvingEndedRecovery=event.type==='reconnect'&&flow.connected===false;
  if(flow.status==='ended'&&!resolvingEndedRecovery&&!['tick','review','offscreen-return','fault-confirmed','end'].includes(event.type))fail('本次心流已结束。');
  closeOpen(flow,now);flow.lastAt=now;
  if(flow.activeViolation&&flow.activeViolation.suspendedAt===null&&now>=flow.activeViolation.deadline)disqualify(flow,'violation-timeout');
  if(flow.status==='paused'&&['grey','allow','violation','offscreen'].includes(event.type))return flow;
  switch(event.type) {
    case 'tick':break;
    case 'pause':
      if(flow.status!=='active')fail('学习尚未运行。');
      if(flow.pauseCount>=2&&event.confirmed!==true){flow.pauseConfirmationRequired=true;break;}
      flow.pauseCount++;flow.pauseConfirmationRequired=false;flow.status='paused';closeSegment(flow);
      suspendViolation(flow,now);
      if(flow.pauseCount>=3)disqualify(flow,'third-pause');
      break;
    case 'cancel-pause':flow.pauseConfirmationRequired=false;break;
    case 'resume':
      if(flow.status!=='paused')fail('学习尚未暂停。');
      flow.status='active';break;
    case 'grey':
      if(!flow.pendingReview&&flow.connected)flow.monitor='grey';break;
    case 'allow':
      if(!flow.pendingReview&&flow.connected)flow.monitor=flow.activeViolation?'violation':'ready';break;
    case 'violation': {
      identifier(event.eventId);
      if(flow.violationIds.includes(event.eventId))break;
      flow.violationIds.push(event.eventId);flow.violationCount++;
      flow.monitor='violation';
      if(flow.violationCount>=2)disqualify(flow,'second-violation');
      else if(!flow.disqualified)flow.activeViolation={eventId:event.eventId,startedAt:now,deadline:now+15_000,suspendedMs:0,suspendedAt:null};
      break;
    }
    case 'corrected':
      flow.activeViolation=null;if(!flow.pendingReview&&flow.connected)flow.monitor='ready';break;
    case 'offscreen':
      if(flow.pendingReview||flow.status!=='active')fail('离屏自评尚未处理，请先完成确认。');
      newSegment(flow);flow.pendingReview={start:now,end:null,segment:flow.currentSegment};flow.monitor='offscreen';suspendViolation(flow,now);break;
    case 'offscreen-return':
      if(!flow.pendingReview)fail('没有待确认的离屏区间。');
      flow.pendingReview.end??=now;flow.monitor='review';break;
    case 'review': {
      if(!flow.pendingReview||!['all','partial','none'].includes(event.rating))fail('请选择有效的离屏自评。');
      const {start,end,segment}=flow.pendingReview,reviewEnd=end??now;
      if(event.rating==='all'&&!flow.disqualified&&!flow.cancelled) {
        const current=flow.currentSegment;flow.currentSegment=segment;
        addInterval(flow,start,reviewEnd,'offscreen-self-rated');flow.currentSegment=current;
      }
      if(event.rating==='partial')closeSegment(flow);
      if(event.rating==='none') {
        if(reviewEnd>start)flow.excludedStudyIntervals.push({start,end:reviewEnd});
        flow.aggravated=true;disqualify(flow,'offscreen-not-learning');closeSegment(flow);
      }
      flow.pendingReview=null;flow.monitor=!flow.connected?'disconnected':flow.activeViolation?'violation':'ready';break;
    }
    case 'disconnect':flow.connected=false;flow.monitor='disconnected';suspendViolation(flow,now);break;
    case 'reconnect':flow.connected=true;if(!flow.pendingReview)flow.monitor=flow.activeViolation?'violation':'ready';break;
    case 'fault-confirmed':
      flow.cancelled=true;flow.status='ended';flow.failureReason='monitor-fault';flow.open=null;flow.activeViolation=null;flow.pendingReview=null;closeSegment(flow);break;
    case 'end':
      if(flow.pendingReview)flow.pendingReview.end??=now;
      flow.status='ended';flow.pauseConfirmationRequired=false;closeSegment(flow);break;
    case 'interval': {
      const start=timestamp(event.start),end=timestamp(event.end),source=event.source??'monitored';
      if(!flow.manualIntervals||flow.status!=='active'||flow.monitor!=='ready'||flow.disqualified||flow.cancelled||!SOURCES.has(source)||end<=start||end>now||start<input.lastAt)fail('有效心流区间无效。');
      const last=flow.segments.flatMap(segment=>segment.intervals).at(-1);
      if(last&&start<last.end)fail('有效心流区间发生重叠。');
      addInterval(flow,start,end,source);break;
    }
  }
  if(flow.status==='active'&&!flow.pendingReview&&flow.connected)resumeViolation(flow,now);
  openIfReady(flow,now);validateFlow(flow);return flow;
}

export function summarizeFlow(input,now=input?.lastAt) {
  const flow=transitionFlow(input,{type:'tick',now});
  const intervals=flow.disqualified||flow.cancelled?[]:flow.segments.filter(segment=>sumSeconds(segment.intervals)>=flow.thresholdMinutes*60).flatMap(segment=>segment.intervals);
  const sources=new Set(intervals.map(row=>row.source));
  return {qualified:intervals.length>0,seconds:sumSeconds(intervals),intervals:copy(intervals),thresholdMinutes:flow.thresholdMinutes,
    source:sources.size>1?'mixed':sources.values().next().value??'monitored',status:flow.status,pauseCount:flow.pauseCount,
    pauseConfirmationRequired:flow.pauseConfirmationRequired,pendingReview:flow.pendingReview!==null,pendingRecovery:!flow.connected,
    disqualified:flow.disqualified,cancelled:flow.cancelled,failureReason:flow.failureReason,excludedStudyIntervals:copy(flow.excludedStudyIntervals)};
}

function draftLedger(draft) {
  if(!object(draft)||!integer(draft.sp??0)||draft.flowLedger!==undefined&&!Array.isArray(draft.flowLedger)||draft.spHistory!==undefined&&!Array.isArray(draft.spHistory))fail('SP 账户数据无效，请恢复有效记录。');
  const ledger=draft.flowLedger??[];
  if(ledger.some(row=>!object(row)||typeof row.sourceId!=='string')||new Set(ledger.map(row=>row.sourceId)).size!==ledger.length)fail('心流结算账本无效。');
  return ledger;
}
function ledgerEntry(ledger,sourceId,flow) {
  if(ledger.some(row=>row.flowId===flow.id&&row.sourceId!==sourceId))fail('此心流已绑定其他学习来源，请恢复原记录。');
  const entry=ledger.find(row=>row.sourceId===sourceId);
  if(entry&&(entry.flowId!==flow.id||JSON.stringify(entry.quote)!==JSON.stringify(flow.quote)))fail('此学习来源已用于其他心流，请恢复原记录。');
  return entry;
}
function history(draft,now,delta,kind,sourceId,reason) {
  draft.spHistory??=[];draft.spHistory.push({date:new Date(now).toISOString(),delta,reason,balance:draft.sp,sourceId,kind});
}

export function reserveFlowDraft(draft,flow,{sourceId=flow?.id,now=flow?.lastAt}={}) {
  validateFlow(flow);identifier(sourceId);timestamp(now);
  if(now<flow.lastAt)fail('时间发生倒退，请检查设备时间。');
  const ledger=draftLedger(draft),existing=ledgerEntry(ledger,sourceId,flow);
  if(existing)return copy(existing);
  const reserve=flow.quote.reserve;
  if((draft.sp??0)<reserve)fail('SP 不足以冻结最大损失，请减少投入。');
  const entry={sourceId,flowId:flow.id,quote:copy(flow.quote),reserve,reservedAt:now,settlement:null};
  draft.sp=(draft.sp??0)-reserve;draft.flowLedger??=[];draft.flowLedger.push(entry);
  if(reserve)history(draft,now,-reserve,'flow-reserve',sourceId,'心流投入冻结');
  return copy(entry);
}

export function settleFlowDraft(draft,flow,{sourceId=flow?.id,baseSP=0,effectiveSeconds,now=flow?.lastAt}={}) {
  validateFlow(flow);identifier(sourceId);timestamp(now);
  const ledger=draftLedger(draft),entry=ledgerEntry(ledger,sourceId,flow);
  if(entry?.settlement)return copy(entry.settlement);
  if(flow.status!=='ended')fail('请先结束学习再结算心流。');
  if(!integer(baseSP)||typeof effectiveSeconds!=='number'||!Number.isFinite(effectiveSeconds)||effectiveSeconds<0)fail('学习奖励或有效时长无效。');
  const summary=summarizeFlow(flow,now);
  if(!flow.cancelled&&(summary.pendingReview||summary.pendingRecovery))fail('请先处理离屏自评或监测故障，再结算心流。');
  if(summary.seconds>effectiveSeconds+1e-9)fail('心流时长不能超过有效学习时长。');
  if(flow.stake&&!entry)fail('未找到心流冻结记录，请恢复后重试。');
  if(entry&&(!integer(entry.reserve)||entry.reserve!==flow.quote.reserve))fail('心流冻结记录无效。');
  const stakeDelta=flow.cancelled?0:summary.qualified?flow.quote.profit:-(flow.aggravated?flow.quote.maxLoss:flow.quote.loss);
  const bonusSP=flow.cancelled||!summary.qualified||!effectiveSeconds?0:Math.floor(baseSP*summary.seconds/effectiveSeconds/5);
  const returnedReserve=(entry?.reserve??0)+stakeDelta;
  if(!integer(returnedReserve)||!integer(bonusSP)||!integer((draft.sp??0)+returnedReserve+bonusSP))fail('SP 结算数值无效。');
  const settlement={sourceId,flowId:flow.id,at:now,qualified:summary.qualified&&!flow.cancelled,seconds:summary.seconds,bonusSP,stakeDelta,returnedReserve,cancelled:flow.cancelled};
  // All validations precede the first write. The host commits this draft atomically
  // with the learning session and its ordinary SP award.
  draft.flowLedger??=[];
  const row=entry??{sourceId,flowId:flow.id,quote:copy(flow.quote),reserve:0,reservedAt:now,settlement:null};
  if(!entry)draft.flowLedger.push(row);
  draft.sp=(draft.sp??0)+returnedReserve;
  if(flow.stake)history(draft,now,returnedReserve,'flow-stake',sourceId,flow.cancelled?'心流故障解冻':summary.qualified?'心流投入返还与收益':'心流投入结算');
  draft.sp+=bonusSP;
  if(bonusSP)history(draft,now,bonusSP,'flow-bonus',sourceId,'合格心流奖励');
  row.settlement=settlement;
  return copy(settlement);
}
