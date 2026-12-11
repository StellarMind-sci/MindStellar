import {userFacingError} from './ai-advisor-errors.mjs';
import {experienceIcon as icon,escapeExperience as e} from './experience-ui.mjs';
import {learningStyles} from './learning-experience-styles.mjs';
import {SHARE_TARGETS} from './timetable-share.mjs';
import {brandIcon} from './timetable-brand-icons.mjs';
import {isStudyMode} from './study-timer-domain.mjs';

function dateKey(value){const d=new Date(value);return Number.isNaN(d.getTime())?'':d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function localTime(value){const d=new Date(value);return Number.isNaN(d.getTime())?'':String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}
export function selectLearningLogs(state,range,today){
 const monday=new Date(today+'T12:00:00');monday.setDate(monday.getDate()-(monday.getDay()+6)%7);const start=dateKey(monday);
 return (state.sessions||[]).filter(s=>s&&isStudyMode(s.mode)&&dateKey(s.startAt)&&(range==='all'||(range==='week'?dateKey(s.startAt)>=start&&dateKey(s.startAt)<=today:dateKey(s.startAt)===today))).sort((a,b)=>new Date(b.startAt)-new Date(a.startAt));
}
function wrap(ctx,value,width){const lines=[];for(const paragraph of String(value??'').split('\n')){let line='';for(const char of paragraph){if(ctx.measureText(line+char).width>width&&line){lines.push(line);line='';}line+=char;}lines.push(line);}return lines;}
export function buildLearningLogFile(state,range,today,format='png',doc=globalThis.document){
 const sessions=selectLearningLogs(state,range,today),label={today:'今日',week:'本周',all:'全部'}[range]||'今日',filename='知星-学习日志-'+label+'-'+today;
 const tasks=(state.tasks||[]).filter(t=>sessions.some(s=>s.taskId===t.id)).map(({id,title,subject})=>({id,title,subject}));
 const titleOf=s=>tasks.find(t=>t.id===s.taskId)?.title||'未关联任务';
 if(format==='json')return {filename:filename+'.json',blob:new Blob([JSON.stringify({kind:'mindstellar.learning-logs',version:1,range,label,exportedAt:new Date().toISOString(),sessions,tasks},null,2)],{type:'application/json'}),count:sessions.length};
 const lines=sessions.map(s=>dateKey(s.startAt)+' '+localTime(s.startAt)+' · '+titleOf(s)+' · '+Math.round(s.durationSec/60)+' 分钟 · 专注度 '+(s.focus||0)+'/5\n'+(s.log||'未填写日志'));
 if(format==='txt')return {filename:filename+'.txt',blob:new Blob(['学习日志 · '+label+' · '+today+'\n共 '+sessions.length+' 条\n\n'+lines.join('\n\n')],{type:'text/plain'}),count:sessions.length};
 if(format!=='png')throw new Error('不支持的日志格式');
 const canvas=doc.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw new Error('当前环境无法生成图片');
 canvas.width=1000;ctx.font='19px "Microsoft YaHei",sans-serif';
 const rows=sessions.map(s=>({s,title:wrap(ctx,titleOf(s),865),note:wrap(ctx,s.log||'未填写日志',865)}));
 const height=200+rows.reduce((n,row)=>n+95+(row.title.length+row.note.length)*29,0)+(rows.length?0:100);
 if(height>20000)throw new Error('日志过长，请缩小范围，或在分享面板中选择文字 / JSON 导出完整内容');
 canvas.height=height;ctx.fillStyle='#fffdf5';ctx.fillRect(0,0,1000,height);ctx.textBaseline='top';
 ctx.fillStyle='#405c45';ctx.font='600 32px "Microsoft YaHei",sans-serif';ctx.fillText('学习日志',48,40);
 ctx.fillStyle='#8b967f';ctx.font='17px "Microsoft YaHei",sans-serif';ctx.fillText(label+' · '+today+' · '+sessions.length+' 条记录',48,89);
 let y=142;
 if(!rows.length){ctx.fillText('当前范围尚无学习记录',48,y);}
 for(const {s,title,note} of rows){const h=75+(title.length+note.length)*29;ctx.fillStyle='#f1f4e9';ctx.fillRect(36,y,928,h);ctx.fillStyle='#47604c';ctx.font='600 19px "Microsoft YaHei",sans-serif';let cy=y+21;for(const line of title){ctx.fillText(line,56,cy);cy+=29;}ctx.font='15px "Microsoft YaHei",sans-serif';ctx.fillStyle='#8e9a85';ctx.fillText(dateKey(s.startAt)+' '+localTime(s.startAt)+'  ·  '+Math.round(s.durationSec/60)+' 分钟  ·  专注度 '+(s.focus||0)+'/5',56,cy);cy+=32;ctx.font='19px "Microsoft YaHei",sans-serif';ctx.fillStyle='#66725f';for(const line of note){ctx.fillText(line,56,cy);cy+=29;}y+=h+20;}
 ctx.fillStyle='#929d85';ctx.font='14px "Microsoft YaHei",sans-serif';ctx.fillText('知星 MindStellar · 学习记录',48,height-36);
 const binary=atob(canvas.toDataURL('image/png').split(',')[1]),bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
 return {filename:filename+'.png',blob:new Blob([bytes],{type:'image/png'}),count:sessions.length};
}

export function initializeLearningExperience(api){
 if(!document.getElementById('learning-experience-style')){const style=document.createElement('style');style.id='learning-experience-style';style.textContent=learningStyles;document.head.appendChild(style);}
 document.querySelectorAll('[data-learning-icon]').forEach(node=>node.innerHTML=icon(node.dataset.learningIcon));
 let dialog,previewUrl,format='png',target='qq-friend',payload,logLimit=50,lastLogRange='';
 const current=()=>buildLearningLogFile(api.getState(),api.getLogRange(),api.today(),format);
 const status=message=>{if(dialog?.open)dialog.querySelector('[data-log-status]').textContent=message;else api.toast(message);};
 function updateTimer(timer){
  const free=timer.mode==='free',rest=timer.mode.startsWith('break');
  const pct=free?Math.min(100,(timer.elapsedSeconds||0)/900*100):timer.duration>0?Math.max(0,Math.min(100,timer.remaining/timer.duration*100)):0;
  const dial=document.querySelector('[data-countdown-progress]');if(!dial)return;
  dial.dataset.timerMode=timer.mode;
  dial.setAttribute('aria-label',free?'有效学习门槛进度':'倒计时剩余比例');
  dial.setAttribute('aria-valuenow',String(Math.round(pct)));dial.setAttribute('aria-valuetext',free?'已学习 '+Math.floor((timer.elapsedSeconds||0)/60)+' 分钟':'剩余 '+Math.ceil(timer.remaining/60)+' 分钟');
  dial.querySelector('[data-countdown-arc]').style.strokeDashoffset=String(100-pct);dial.classList.toggle('is-rest',rest);
  document.getElementById('countdown-caption').textContent=timer.status==='logging'?'等待保存':timer.running?(rest?'休息中':free?'自由学习':'专注学习'):timer.status==='paused'?'已暂停':rest?'准备休息':'准备学习';
  document.getElementById('countdown-meta').textContent=free?((timer.elapsedSeconds||0)>=900?'已达到有效学习时长':'满15分钟计入有效学习'):rest?'休息 · 不计入学习时长':'学习 · 倒计时';
  for(const [id,key] of [['pomo-start','play'],['pomo-pause','pause'],['pomo-stop','stop']]){const button=document.getElementById(id),text=button.textContent.trim();button.innerHTML=icon(key)+'<span>'+e(text)+'</span>';}
 }
 function renderLogs(){
  const host=document.getElementById('log-list'),state=api.getState(),rows=selectLearningLogs(state,api.getLogRange(),api.today());if(!host)return;
  if(lastLogRange!==api.getLogRange()){logLimit=50;lastLogRange=api.getLogRange();}
  host.innerHTML=rows.length?'<div class="learning-log-count">'+rows.length+' 条记录'+(rows.length>logLimit?' · 已显示 '+logLimit+' 条':'')+'</div>'+rows.slice(0,logLimit).map(s=>{const task=state.tasks.find(t=>t.id===s.taskId);return '<article class="learning-log-row" tabindex="-1" data-session-id="'+e(s.id)+'"><header><h3>'+e(task?.title||'未关联任务')+'</h3>'+(s.flow?.qualified?'<button type="button" class="flow-log-badge" data-flow-log="'+e(s.id)+'" aria-label="心流专注 '+Math.floor(s.flow.seconds/60)+' 分钟" title="心流专注 '+Math.floor(s.flow.seconds/60)+' 分钟">'+icon('sparkles')+'</button>':'')+'<button class="experience-icon-button" data-edit-log="'+e(s.id)+'" aria-label="编辑学习记录" title="编辑">'+icon('edit')+'</button></header><div class="learning-log-meta"><span>'+icon('clock')+' '+e(dateKey(s.startAt)+' '+localTime(s.startAt))+'</span><span>'+Math.round(s.durationSec/60)+' 分钟</span><span>专注 '+e(s.focus||0)+'/5</span>'+(task?.subject?'<span>'+e(task.subject)+'</span>':'')+(s.manual?'<span>补录</span>':'')+(s.pendingSkillAllocation?'<span>能力待重新分配</span>':'')+(s.skillNodes||[]).map(id=>'<span>'+e(state.skillTree?.nodes?.find(n=>n.id===id)?.title||id)+'</span>').join('')+'</div><p>'+e(s.log||'未填写日志')+'</p></article>';}).join(''):'<div class="empty-state"><span class="learning-empty-icon">'+icon('book')+'</span>每一段专注，都值得被记住<br>结束计时后，在这里回看学习记录。</div>';
  if(rows.length>logLimit){const more=document.createElement('button');more.type='button';more.className='action';more.dataset.moreLogs='';more.textContent='显示更多记录';host.append(more);}
 }
 function revealLog(id){const rows=selectLearningLogs(api.getState(),api.getLogRange(),api.today()),index=rows.findIndex(s=>s.id===id);if(index<0)return false;lastLogRange=api.getLogRange();logLimit=Math.max(logLimit,Math.ceil((index+1)/50)*50);renderLogs();return [...document.querySelectorAll('[data-session-id]')].find(n=>n.dataset.sessionId===id)||false;}
 function renderDialog(){
  if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}
  let failure='';try{payload=current();}catch(error){payload=null;failure=userFacingError(error);}
  const restriction=target==='qq-zone'||target==='wechat-moments';
  dialog.innerHTML='<header><h2 class="experience-title">'+icon('share')+'分享学习日志</h2><button class="experience-icon-button" data-log-action="close" aria-label="关闭">'+icon('close')+'</button></header><div class="log-export-destinations">'+SHARE_TARGETS.map(t=>'<button data-log-target="'+t.id+'" aria-pressed="'+(target===t.id)+'">'+brandIcon(t.id)+'<span>'+t.label+'</span></button>').join('')+'</div><div class="log-export-formats">'+[['png','图片'],['txt','文字'],['json','JSON']].map(([id,label])=>'<button data-log-format="'+id+'" aria-pressed="'+(format===id)+'">'+label+'</button>').join('')+'</div><p class="log-export-help">当前'+({today:'今日',week:'本周',all:'全部'}[api.getLogRange()])+'范围 · '+(payload?.count??'—')+' 条。导出包含日志正文，请确认后再分享。</p><div class="log-export-preview" '+(format==='png'&&payload?'':'hidden')+'><img alt="当前范围学习日志预览"></div><p class="log-export-help">'+e(payload?.filename||'')+'</p><div class="log-export-actions"><button data-log-action="share" '+(!payload||restriction&&format!=='png'?'disabled':'')+'>'+icon('share')+'系统分享</button><button data-log-action="save" '+(!payload?'disabled':'')+'>'+icon('folder')+'另存为…</button></div><p class="log-export-help">'+e(SHARE_TARGETS.find(t=>t.id===target).help)+(restriction&&format!=='png'?' 此目的地请使用图片；文字和 JSON 可另存为。':'')+'</p><p data-log-status role="status">'+e(failure)+'</p>';
  if(payload&&format==='png'){previewUrl=URL.createObjectURL(payload.blob);dialog.querySelector('.log-export-preview img').src=previewUrl;}
 }
 function openShare(){
  if(!dialog){dialog=document.createElement('dialog');dialog.id='learning-share-dialog';dialog.className='experience-dialog';document.body.appendChild(dialog);dialog.addEventListener('click',async event=>{const button=event.target.closest('button');if(!button)return;try{if(button.dataset.logTarget){target=button.dataset.logTarget;renderDialog();}else if(button.dataset.logFormat){format=button.dataset.logFormat;renderDialog();}else if(button.dataset.logAction==='close')dialog.close();else if(payload&&button.dataset.logAction==='save'){const result=await api.saveFile(payload);status(result.message);}else if(payload&&button.dataset.logAction==='share'){const result=await api.shareFile(payload);status(result.message);}}catch(error){status('操作未完成：'+userFacingError(error));}});dialog.addEventListener('close',()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;payload=null;});}
  format='png';renderDialog();dialog.showModal();
 }
 document.getElementById('log-share').addEventListener('click',openShare);
 document.getElementById('log-save').addEventListener('click',async()=>{try{const file=buildLearningLogFile(api.getState(),api.getLogRange(),api.today(),'png');const result=await api.saveFile(file);api.toast(result.message);}catch(error){api.toast(userFacingError(error));}});
 document.getElementById('log-list').addEventListener('click',event=>{const button=event.target.closest('[data-edit-log]');if(button)api.editLog(button.dataset.editLog);const badge=event.target.closest('[data-flow-log]');if(badge)api.toast(badge.title);if(event.target.closest('[data-more-logs]')){logLimit+=50;renderLogs();}});
 return {updateTimer,renderLogs,openShare,revealLog};
}
