import {createStudyTimer,startStudyTimer,syncStudyTimer,pauseStudyTimer,endStudyTimer,restoreStudyTimer,isStudyMode,canRecordStudy} from './study-timer-domain.mjs';
import {createFlow,transitionFlow,summarizeFlow,flowQuote,reserveFlowDraft,settleFlowDraft} from './flow-domain.mjs';
import {createFlowWorkspaceUI,DEFAULT_FLOW_RULES} from './flow-workspace-ui.mjs';
import {experienceIcon as icon} from './experience-ui.mjs';

export function initializeStudyTimer(api,bridge,{now=()=>Date.now(),monitorFactory}={}){
 let timer=createStudyTimer(),interval=null,busy=false,persistedAt=0,lastSeq=0,monitorStatus=null,greyKey='',lastFailure=null,checkpoint=Promise.resolve(),destroyed=false;
 let saved=api.getState().activeStudySession;
 try{if(saved){const restored=restoreStudyTimer(saved,now());if(restored){timer=restored;if(timer.flow&&timer.flow.status!=='ended')timer.flow=transitionFlow(timer.flow,{type:'disconnect',now:timer.flow.lastAt});}}}catch{api.toast('上次计时数据无法自动恢复，请在心流恢复中核对冻结记录。');}
 bridge.setTimer(timer);
 let kind=timer.flow?'flow':timer.mode.startsWith('break')?'rest':'study',customKind=kind;
 const modeHost=document.querySelector('.pomo-mode'),kinds=document.createElement('div');kinds.className='study-kind-tabs';kinds.innerHTML='<button type="button" data-study-kind="study">学习</button><button type="button" data-study-kind="rest">休息</button><button type="button" data-study-kind="flow">心流</button>';modeHost.before(kinds);
 const challengeHost=document.createElement('div');challengeHost.className='flow-challenge-host';modeHost.after(challengeHost);
 const flowStatus=document.createElement('p');flowStatus.className='flow-session-status';flowStatus.setAttribute('role','status');document.querySelector('.pomodoro').append(flowStatus);
 let observations=Promise.resolve(),noticeQueue=Promise.resolve(),noticeSignature='';
 let monitor=null,pendingStart=null;
 const onStatus=status=>{observations=observations.catch(()=>{}).then(()=>handleMonitor(status));return observations;};
 const plugins=()=>window.MindStellarExperience?.plugins;
 const flowEnabled=()=>monitorFactory||api.getState().settings?.plugins?.['flow-focus']?.enabled===true;
 async function getMonitor(){
  if(monitor)return monitor;
  if(monitorFactory)return monitor=monitorFactory({onStatus});
  const runtime=plugins().getRuntime('flow-focus')||await plugins().ensure('flow-focus');
  return monitor=runtime.createMonitor({onStatus});
 }
 const ui=createFlowWorkspaceUI({api,onStart:options=>{
  pendingStart=beginFlow(options).finally(()=>{pendingStart=null;});
  return pendingStart;
 },onOrdinary:startOrdinaryFocus,onCancel:()=>selectKind('study'),challengeHost,onRuleChange:updateRules,onReview:reviewOffscreen,onRecover:recoverFlow,getTimer:()=>timer,getStatus:()=>monitorStatus});
 const preferences=()=>api.getState().studyTimerPreferences||{};
 const rules=()=>api.getState().flowSettings?.rules??structuredClone(DEFAULT_FLOW_RULES);
 function updateBridge(){bridge.setTimer(timer);}
 function flowEvent(type,data={},at=now()){
  if(!timer.flow)return;
  const ended=timer.endedAt?Date.parse(timer.endedAt):Infinity;
  timer.flow=transitionFlow(timer.flow,{type,...data,now:Math.max(timer.flow.lastAt,Math.floor(Math.min(at,ended)))});
  if(timer.flow.disqualified&&lastFailure!==timer.flow.failureReason){lastFailure=timer.flow.failureReason;api.toast('本次心流资格已取消，普通学习仍保留。');}
 }
 function saveCheckpoint(force=false){
  if(!timer.sourceId||destroyed)return Promise.resolve();
  const time=now();if(!force&&time-persistedAt<5000)return checkpoint;persistedAt=time;
  if(timer.status==='logging'){
   const editor=bridge.readLogDraft?.();
   if(editor){timer.logEditor=editor;timer.logDraft=editor.text;}
   else if(document.querySelector('#log-modal.open'))timer.logDraft=document.getElementById('log-textarea')?.value??timer.logDraft??'';
  }
  const snapshot=structuredClone(timer);
  checkpoint=checkpoint.catch(()=>{}).then(()=>api.commit(draft=>{if(draft.sessions?.some(s=>s.id===snapshot.sourceId))return;draft.activeStudySession=snapshot;},{kind:force?'timer-action':'timer-checkpoint'}));
  checkpoint.catch(()=>api.toast('计时暂未保存，请保持页面打开并检查存储空间。'));return checkpoint;
 }
 function currentSeconds(){return timer.mode==='free'?timer.elapsedSeconds:timer.remaining;}
 function draw(){
  updateBridge();bridge.render();
  const start=document.getElementById('pomo-start'),pause=document.getElementById('pomo-pause'),stop=document.getElementById('pomo-stop');
  start.style.display=timer.running||timer.status==='logging'||timer.status==='ended'?'none':'';start.innerHTML=icon('play')+'<span>'+(timer.status==='paused'?'继续':'开始')+'</span>';
  pause.style.display=timer.running?'':'none';pause.innerHTML=icon('pause')+'<span>暂停</span>';stop.style.display=timer.sourceId&&timer.status!=='logging'?'':'none';stop.innerHTML=icon('stop')+'<span>结束</span>';
  const challenge=kind==='flow'&&!timer.flow&&!timer.sourceId;challengeHost.hidden=!challenge;modeHost.hidden=kind==='flow';modeHost.style.display=kind==='flow'?'none':'';
  for(const el of document.querySelectorAll('.pomodoro .countdown-dial,.pomodoro .pomo-current-task,.pomodoro .pomo-controls'))el.style.display=challenge?'none':'';
  for(const b of modeHost.querySelectorAll('button'))b.disabled=Boolean(timer.sourceId);for(const b of kinds.querySelectorAll('button')){b.disabled=Boolean(timer.sourceId);b.setAttribute('aria-pressed',String(b.dataset.studyKind===kind));}
  const toggle=document.getElementById('flow-toggle'),threshold=api.getState().flowSettings?.thresholdMinutes||30;
  const unavailable=!isStudyMode(timer.mode)||(timer.mode!=='free'&&timer.remaining<threshold*60);
  if(toggle)toggle.hidden=true;
  if(timer.flow){const f=timer.flow;let summary;try{summary=summarizeFlow(f,Math.max(f.lastAt,now()));}catch{summary={seconds:0};}
   const segment=f.segments[f.currentSegment??-1];const accrued=(segment?.intervals||[]).reduce((n,r)=>n+r.end-r.start,0)+(f.open?Math.max(0,now()-f.open.start):0);
   flowStatus.textContent=f.cancelled?'设备故障：投入将在结束时解冻':f.disqualified?'本次心流资格已取消':f.pendingReview?'离屏时间待确认':f.monitor==='disconnected'?'设备监测中断，心流暂不累计':f.monitor==='grey'?'待确认当前内容，心流暂不累计':f.activeViolation?'请在15秒内返回允许的学习内容':summary.qualified?`已达标 · 心流 ${Math.floor(summary.seconds/60)} 分钟 · 结束学习时结算`:`心流 ${Math.floor(accrued/60000)} / ${f.thresholdMinutes} 分钟`;
  }else flowStatus.textContent='';
  syncNotice();
 }
 function syncNotice(){
  const f=timer.flow,target=monitorStatus?.current;if(!f||!monitor||!monitorStatus?.active||!target?.eventId||!monitor.presentation)return;
  const phase=f.disqualified||f.cancelled||f.status==='ended'?'ended':!timer.running||f.pendingReview||f.connected===false?'paused':'active';
  const value={sessionId:timer.sourceId,eventId:target.eventId,deadline:f.activeViolation?.deadline??null,phase},signature=JSON.stringify(value);
  if(signature===noticeSignature)return;noticeSignature=signature;
  noticeQueue=noticeQueue.catch(()=>{}).then(()=>monitor.presentation(value)).catch(()=>{if(noticeSignature===signature)noticeSignature='';});
 }
 function renderModes(){
  const rows=kind==='rest'?[['break10','休息10分钟'],['break20','长休20分钟'],['custom','自定义休息']]:[['focus30','专注30分钟'],['focus60','深度60分钟'],['free','自由学习'],['custom','自定义学习']];
  modeHost.innerHTML=rows.map(([mode,label])=>`<button type="button" data-mode="${mode}" ${mode==='custom'?'id="btn-custom"':''} class="${timer.mode===mode||mode==='custom'&&timer.mode==='break-custom'?'active':''}" aria-pressed="${timer.mode===mode||mode==='custom'&&timer.mode==='break-custom'}">${label}</button>`).join('');draw();
 }
 async function changeMode(mode){
  if(timer.sourceId){api.toast('请先结束并保存当前学习或休息');return;}
  if(mode==='custom'){openCustom();return;}
  const selectedTaskId=timer.selectedTaskId,selectedSkillNodes=timer.selectedSkillNodes;timer=createStudyTimer({mode});Object.assign(timer,{selectedTaskId,selectedSkillNodes});kind=mode.startsWith('break')?'rest':'study';updateBridge();renderModes();
 }
 function selectKind(next){if(busy||timer.sourceId)return;if(next==='flow'){if(!flowEnabled()){api.workspace.settings('plugins');void plugins()?.focusFlowCard();return;}kind='flow';ui.openConfig();draw();}else changeMode(next==='rest'?'break10':'focus30');}
 kinds.addEventListener('click',ev=>{const b=ev.target.closest('[data-study-kind]');if(!b||b.disabled)return;selectKind(b.dataset.studyKind);});
 modeHost.addEventListener('click',ev=>{const b=ev.target.closest('[data-mode]');if(b&&!b.disabled)changeMode(b.dataset.mode);});
 const durationDialog=document.getElementById('custom-duration-modal');
 const durationForm=durationDialog.querySelector('form');
 const submitDuration=event=>{event.preventDefault();void confirmCustom();};
 const focusMode=()=>modeHost.querySelector('[data-mode=custom]')?.focus({preventScroll:true});
 const preventPendingClose=event=>{if(savingDuration)event.preventDefault();};
 durationForm?.addEventListener('submit',submitDuration);
 durationDialog.addEventListener('close',focusMode);
 durationDialog.addEventListener('cancel',preventPendingClose);
 let savingDuration=false;
 function openCustom(){if(timer.sourceId){api.toast('请先结束并保存当前计时');return;}customKind=kind;const modal=document.getElementById('custom-duration-modal');modal.querySelector('h3').textContent=kind==='rest'?'自定义休息时长':'自定义专注时长';const input=document.getElementById('custom-duration-input');input.value=String(preferences()[kind==='rest'?'restMinutes':'studyMinutes']||(kind==='rest'?10:30));if(typeof modal.showModal==='function'){if(!modal.open)modal.showModal();}else modal.classList.add('open');input.focus();input.select();}
 async function confirmCustom(){
  if(timer.sourceId||savingDuration)return;const value=Number(document.getElementById('custom-duration-input').value);if(!Number.isInteger(value)||value<1||value>180){api.toast('请输入1到180之间的整数分钟');return;}
  savingDuration=true;
  const message=durationForm?.querySelector('[role=status]');
  if(message)message.textContent='';
  for(const button of durationForm?.querySelectorAll('button')||[])button.disabled=true;
  try{await api.commit(draft=>{draft.studyTimerPreferences={...draft.studyTimerPreferences,[customKind==='rest'?'restMinutes':'studyMinutes']:value};});
   const selectedTaskId=timer.selectedTaskId,selectedSkillNodes=timer.selectedSkillNodes;timer=createStudyTimer({mode:customKind==='rest'?'break-custom':'custom',durationSeconds:value*60});Object.assign(timer,{selectedTaskId,selectedSkillNodes});kind=customKind;if(durationDialog.open)durationDialog.close();else durationDialog.classList.remove('open');updateBridge();renderModes();
  }catch{if(message)message.textContent='时长未保存，请重试。';else api.toast('自定义时长未保存，请重试');}
  finally{savingDuration=false;for(const button of durationForm?.querySelectorAll('button')||[])button.disabled=false;}
 }
 async function start(){
  if(busy||timer.running||['ended','logging'].includes(timer.status))return;
  if(timer.selectedSkillNodes.length&&!api.skillTreeService?.readSnapshot?.()?.data){api.toast('技能树正在载入，请稍后重试');return;}
  busy=true;try{
   timer.sourceId ||= crypto.randomUUID();timer.startedAt ||= new Date(now()).toISOString();bridge.capture?.(timer);
   startStudyTimer(timer,now());if(timer.flow?.status==='paused')flowEvent('resume');draw();await saveCheckpoint(true);
  }catch{pauseStudyTimer(timer,now());api.toast('计时未能保存，请检查存储空间后重试');draw();}finally{busy=false;}
 }
 async function pause(){
  if(busy||!timer.running)return;busy=true;
  try{const at=now();syncStudyTimer(timer,at);
   if(timer.flow&&timer.flow.status==='active'){
    if(timer.pauseCount>=2&&!timer.flow.disqualified){if(!window.confirm('这是本次学习的第三次暂停。继续暂停将因频繁暂停取消本次心流专注，投入按失败结算。仍要暂停吗？'))return;}
    flowEvent('pause',{confirmed:true},at);
   }
   pauseStudyTimer(timer,at);draw();await saveCheckpoint(true);
  }catch(error){api.toast(error.message||'暂停未保存，请重试');}finally{busy=false;draw();}
 }
 function subtractExcludedIntervals(){
  const excluded=timer.flow?.excludedStudyIntervals||[];if(!excluded.length)return;
  let rows=timer.intervals;
  for(const gap of excluded)rows=rows.flatMap(row=>{if(gap.end<=row.start||gap.start>=row.end)return [row];const parts=[];if(gap.start>row.start)parts.push({start:row.start,end:gap.start});if(gap.end<row.end)parts.push({start:gap.end,end:row.end});return parts;});
  timer.intervals=rows;timer.elapsedMs=rows.reduce((n,r)=>n+r.end-r.start,0);syncStudyTimer(timer,now());
 }
 async function finish(){
  if(busy||!timer.sourceId)return;busy=true;
  try{
   const at=now();endStudyTimer(timer,at);
   if(timer.flow){
    if(timer.flow.pendingReview){if(timer.flow.pendingReview.end===null)flowEvent('offscreen-return',{},at);await saveCheckpoint(true);ui.showReview();return;}
    if(timer.flow.connected===false&&!timer.flow.cancelled&&!timer.flow.disqualified){await saveCheckpoint(true);ui.showRecovery();return;}
    if(timer.flow.status!=='ended')flowEvent('end',{},at);
   }
   subtractExcludedIntervals();await saveCheckpoint(true);await monitor?.stop().catch(()=>{});
   if(canRecordStudy(timer)){await bridge.persistCompleted();await reset();api.toast('学习已记录，可在记录中补充日志');}
   else {
    if(timer.flow)await api.commit(draft=>{settleFlowDraft(draft,timer.flow,{sourceId:timer.sourceId,baseSP:0,effectiveSeconds:timer.elapsedMs/1000,now:now()});draft.activeStudySession=null;});
    if(timer.mode==='free')api.toast('本次学习不足 15 分钟，未计入有效学习时长');else if(timer.mode.startsWith('break'))api.toast('休息结束');
    await reset();
   }
  }catch{api.toast('学习记录未能保存，请检查存储空间后再次点击结束；本次计时已保留');}finally{busy=false;draw();}
 }
 async function reset(){
  await checkpoint.catch(()=>{});const sourceId=timer.sourceId;
  await api.commit(draft=>{if(!draft.activeStudySession||draft.activeStudySession.sourceId===sourceId)draft.activeStudySession=null;});
  const mode=timer.mode,planned=timer.plannedSeconds,selectedTaskId=timer.selectedTaskId,selectedSkillNodes=timer.selectedSkillNodes;timer=createStudyTimer({mode,durationSeconds:planned});Object.assign(timer,{selectedTaskId,selectedSkillNodes});lastSeq=0;greyKey='';lastFailure=null;monitorStatus=null;document.getElementById('log-textarea').value='';document.getElementById('log-modal')?.classList.remove('open');updateBridge();renderModes();
 }
 async function waitReady(){for(let i=0;i<12;i++){const status=await monitor.poll();if(status.ready)return status;await new Promise(r=>setTimeout(r,500));}throw Object.assign(Error('尚未收到设备监测数据。请返回可监测的学习页面后重试，或改用普通专注。'),{code:'flow_connection'});}
 async function startOrdinaryFocus(durationMinutes){
  if(busy||timer.sourceId)return;
  const {selectedTaskId,selectedSkillNodes}=timer;
  timer=createStudyTimer({mode:'custom',durationSeconds:durationMinutes*60});
  Object.assign(timer,{selectedTaskId,selectedSkillNodes});kind='study';renderModes();await start();
 }
 async function beginFlow({thresholdMinutes,stake,authorize=false}){
  if(busy||timer.flow)throw Error('本次计时已开启心流或正在保存。');
  const fresh=!timer.sourceId&&kind==='flow';
  if(!fresh){syncStudyTimer(timer,now());if(!isStudyMode(timer.mode))throw Error('休息计时不能开启心流。');if(timer.mode!=='free'&&timer.remaining<thresholdMinutes*60)throw Error('剩余学习时间不足所选心流时长。');}
  const quote=flowQuote(stake,thresholdMinutes);if((api.getState().sp||0)<quote.reserve)throw Error('SP不足以冻结最大损失，请减少投入。');
  busy=true;let startedMonitor=false;
  try{
   await getMonitor();
   await monitor.permission?.(authorize);
   const sourceId=timer.sourceId||crypto.randomUUID();
   await monitor.start({sessionId:sourceId,rules:rules()});startedMonitor=true;await waitReady();
   const next=fresh?Object.assign(createStudyTimer({mode:'free'}),{selectedTaskId:timer.selectedTaskId,selectedSkillNodes:timer.selectedSkillNodes}):structuredClone(timer);
   syncStudyTimer(next,now());if(next.mode!=='free'&&next.remaining<thresholdMinutes*60)throw Error('剩余学习时间不足所选心流时长。');
   const at=now();const flow=createFlow({id:sourceId,thresholdMinutes,stake,now:at,pauseCount:next.pauseCount});
   next.sourceId=sourceId;
   if(!next.running){next.startedAt ||= new Date(at).toISOString();bridge.capture?.(next);startStudyTimer(next,at);}
   const snapshot={...next,flow};
   await api.commit(draft=>{reserveFlowDraft(draft,flow,{sourceId,now:at});draft.activeStudySession=snapshot;draft.flowSettings={...draft.flowSettings,thresholdMinutes,rules:rules()};});
   timer=snapshot;lastSeq=0;draw();
  }catch(error){if(startedMonitor)await monitor?.stop().catch(()=>{});throw error;}finally{busy=false;draw();}
  await monitor.poll();
 }
 async function updateRules(next){
  let normalized=next.map(r=>({kind:r.kind,value:String(r.value).trim().toLowerCase(),classification:r.classification}));
  for(const row of normalized){if(!['website','application'].includes(row.kind)||!['allow','block','grey'].includes(row.classification)||!row.value||row.value.length>2048)throw Error('名单条目无效');if(row.kind==='website'){let url;try{url=new URL(row.value.includes('://')?row.value:'https://'+row.value);}catch{throw Error('请输入有效域名或网站路径');}if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw Error('请输入有效域名或网站路径');row.value=url.hostname.toLowerCase()+(url.pathname==='/'?'':url.pathname);}else if(!/^[\w .-]+\.exe$/i.test(row.value))throw Error('请输入应用程序名，例如 code.exe');}
  normalized=[...new Map(normalized.map(row=>[row.kind+':'+row.value,row])).values()];
  await api.commit(draft=>{draft.flowSettings={...draft.flowSettings,rules:normalized};});if(monitorStatus?.active)await monitor.rules(normalized);greyKey='';
 }
 async function handleMonitor(status){
  monitorStatus=status;if(!timer.flow||timer.flow.status==='ended'||destroyed)return;
  try{
   const events=(status.events||[]).filter(ev=>ev.seq>lastSeq);
   for(const ev of events){lastSeq=Math.max(lastSeq,ev.seq);
    if(ev.type==='choice'&&ev.sessionId===timer.sourceId&&ev.rule){const row=ev.rule;if(['website','application'].includes(row.kind)&&['allow','block'].includes(row.classification))await api.commit(draft=>{draft.flowSettings={...draft.flowSettings,rules:[...rules().filter(r=>!(r.kind===row.kind&&r.value===row.value)),row]};});ui.closeGrey();greyKey='';}
    if(ev.type==='return'&&ev.sessionId===timer.sourceId){ui.closeGrey();greyKey='';}
    if(!timer.running)continue;
    if(['locked','suspend'].includes(ev.type)&&!timer.flow.pendingReview)flowEvent('offscreen',{},ev.at);
    if(['unlocked','resume'].includes(ev.type)&&timer.flow.pendingReview){flowEvent('offscreen-return',{},ev.at);ui.showReview();}
   }
   if(timer.flow.pendingReview){if(status.native?.locked===false&&timer.flow.pendingReview.end!==null)ui.showReview();draw();await saveCheckpoint();return;}
   if(!status.ready){if(timer.flow.connected!==false)flowEvent('disconnect');draw();await saveCheckpoint();return;}
   if(timer.flow.connected===false)flowEvent('reconnect');
   if(timer.running&&!timer.flow.disqualified&&!timer.flow.cancelled){
    const target=status.current;
    if(target?.classification==='grey'){
     flowEvent('grey');const key=target.kind+':'+target.value;
     if(key!==greyKey){greyKey=key;const rows=rules();let value=target.value;if(target.kind==='website'){const url=new URL(value.includes('://')?value:'https://'+value);value=url.hostname.toLowerCase()+(url.pathname==='/'?'':url.pathname.replace(/\/$/,''));}if(!rows.some(r=>r.kind===target.kind&&r.value===value)){await api.commit(draft=>{draft.flowSettings={...draft.flowSettings,rules:[...rows,{kind:target.kind,value,classification:'grey'}]};});}ui.showGrey({...target,value});}
    }else if(target?.classification==='block'){flowEvent('violation',{eventId:target.eventId||target.kind+':'+target.value},Number.isFinite(target.enteredAt)?Math.min(now(),target.enteredAt):now());ui.closeGrey();}
    else if(target?.classification==='allow'){
     if(timer.flow.activeViolation)flowEvent('corrected');
     else if(ui.hasPendingGrey())flowEvent('grey');
     else{flowEvent('allow');greyKey='';}
    }
    else flowEvent('disconnect');
   }
   draw();await saveCheckpoint();
  }catch{api.toast('监测状态暂时无法同步，心流已暂停累计。');if(timer.flow&&timer.flow.status!=='ended')try{flowEvent('disconnect');}catch{}}
 }
 async function reviewOffscreen(rating){flowEvent('review',{rating});await saveCheckpoint(true);draw();if(timer.status==='ended')setTimeout(()=>finish(),0);}
 async function recoverFlow(action){
  if(action==='retry'){if(!flowEnabled())throw Error('请先在插件市场安装并启用心流专注，或选择故障结束并解冻。');await getMonitor();await monitor.permission?.(true);await monitor.start({sessionId:timer.sourceId,rules:rules()});lastSeq=0;try{await waitReady();}catch(error){await monitor?.stop().catch(()=>{});throw error;}if(timer.flow.connected===false)flowEvent('reconnect');await saveCheckpoint(true);draw();if(timer.status==='ended')setTimeout(()=>finish(),0);}
  else{if(!monitorStatus?.reason&&!timer.flow?.pendingRecovery&&timer.flow?.connected!==false)throw Error('未检测到监测故障，请先尝试重新连接。');flowEvent('fault-confirmed');await saveCheckpoint(true);await monitor?.stop().catch(()=>{});draw();if(timer.status==='ended')setTimeout(()=>finish(),0);}
 }
 async function releaseFlowMonitor(){
  await pendingStart?.catch(()=>{});
  await monitor?.stop().catch(()=>{});
  monitor?.dispose();monitor=null;
  await observations.catch(()=>{});
  if(timer.flow&&timer.flow.status!=='ended'&&!timer.flow.cancelled&&!timer.flow.disqualified){
   flowEvent('disconnect');flowEvent('fault-confirmed');ui.closeGrey();await saveCheckpoint(true);
  }else if(!timer.sourceId&&kind==='flow')await changeMode('focus30');
  draw();
 }
 function toggleFlow(){if(timer.flow?.connected===false&&!timer.flow.cancelled){ui.showRecovery();return;}if(!timer.sourceId)selectKind('flow');else if(timer.flow)api.toast('心流已开启，可暂停或结束学习');}
 function tick(){if(destroyed)return;if(timer.running){const was=timer.running;syncStudyTimer(timer,now());if(timer.flow&&!timer.flow.pendingReview&&timer.flow.status!=='ended'){try{flowEvent('tick');}catch{}}draw();saveCheckpoint();if(was&&!timer.running){bridge.beep?.();finish();}}}
 function ruleChoice(ev){const row=ev.detail?.rule;if(!row||!['allow','block'].includes(row.classification)||row.kind!=='website'||typeof row.value!=='string'||!timer.flow||!monitorStatus?.active)return;updateRules([...rules().filter(r=>!(r.kind===row.kind&&r.value===row.value)),row]).catch(()=>api.toast('名单未保存，请在设置中重试'));}
 window.addEventListener('mindstellar-flow-rule-choice',ruleChoice);
 renderModes();interval=setInterval(tick,500);
 document.getElementById('log-modal')?.classList.remove('open');
 if(timer.status==='logging'||timer.status==='ended'&&timer.sourceId)queueMicrotask(()=>finish());else if(saved&&timer.flow)queueMicrotask(()=>ui.showRecovery());
 function mountSettings(host){if(!flowEnabled()||!host||host.querySelector('[data-flow-settings-entry]'))return;const button=document.createElement('button');button.type='button';button.className='btn';button.dataset.flowSettingsEntry='';button.innerHTML=icon('shield')+'<span>心流名单</span>';button.title='管理心流黑白灰名单';button.setAttribute('aria-label','管理心流名单');button.onclick=ui.openRules;host.append(button);}
 return {start,pause,releaseFlowMonitor,stop:finish,setMode:changeMode,openCustom,confirmCustom,reset,tick,toggleFlow,openRules:ui.openRules,mountSettings,refresh:draw,snapshot:()=>structuredClone(timer),flush:()=>saveCheckpoint(true),
  dispose(){durationForm?.removeEventListener('submit',submitDuration);durationDialog.removeEventListener('close',focusMode);durationDialog.removeEventListener('cancel',preventPendingClose);destroyed=true;clearInterval(interval);monitor?.dispose();ui.dispose();window.removeEventListener('mindstellar-flow-rule-choice',ruleChoice);kinds.remove();flowStatus.remove();challengeHost.remove();}};
}
