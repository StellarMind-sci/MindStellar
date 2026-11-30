import {openShareDialog} from './share-dialog.mjs';
import {clampSelectedWeek,createPlan,movePlan,normalizeWeekRule,normalizeWorkspace,copyLegacySemesterToPlan} from './timetable-workspace.mjs';
import {normalizeClock,clockMinutes,minuteClock,parseWeekText,currentPlanWeek,effectiveTimeline,validateTimeline,dateKey,parseDate} from './timetable-layout.mjs';
import {escapeHtml as e,icon,button,iconButton,renderPlanner,renderGrid} from './timetable-presentation.mjs';
import {injectTimetableStyles} from './timetable-styles.mjs';
import {heading,plansView,planEditor,cardsView,detailView,cardEditor,timelineView,shareView} from './timetable-editor-views.mjs';
import {renderTimetableImage} from './timetable-image.mjs';
import {buildPlanExport,safeFilename,shareTimetableFile,blobAsBase64} from './timetable-share.mjs';
import {isCardFieldVisible} from './timetable-card-display.mjs';
import {saveTimetableFile} from './timetable-file-save.mjs';

let menu=null,surface=null,section='plans',editingCard=null,detailCardId=null,planDraft=null,timelineDraft=null,weekEditorOpen=false;
let error='',shareTarget='qq-friend',shareBlob=null,shareUrl=null,shareVersion=0,draggedPlanId=null;
let sharePlanId=null,shareReturn=null,shareFormat='png',sharePayload=null;
const clone=value=>JSON.parse(JSON.stringify(value));
const bridge=()=>window.__mindstellarPageBridge;
const app=()=>bridge()?.getState?.();
const page=()=>document.getElementById('page-timetable');
const drawer=()=>document.getElementById('timetable-v2-drawer');
const id=prefix=>prefix+'-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
function data(){return normalizeWorkspace(app()?.timetable||{});}
function plan(workspace=data()){return workspace.plans.find(item=>item.id===workspace.selectedPlanId)||null;}
// A transaction replaces only timetable data. Failed synchronous persistence restores the original reference.
function commit(change){
 const state=app();if(!state)throw new Error('页面数据尚未就绪');
 const previous=state.timetable,next=normalizeWorkspace(previous||{});change(next);
 state.timetable=normalizeWorkspace(next);
 try{bridge().save();}catch(failure){state.timetable=previous;throw new Error('保存失败，修改尚未保存：'+failure.message);}
 if(JSON.stringify(previous)!==JSON.stringify(state.timetable))window.MindStellarExperience?.advisor?.notifyEvent({type:'timetable.changed'});
}
function showError(failure){error=String(failure?.message||failure);const node=drawer()?.querySelector('[data-v2-error]');if(node)node.textContent=error;else window.alert(error);}
function discardShare(){shareVersion++;shareBlob=null;sharePayload=null;if(shareUrl)URL.revokeObjectURL(shareUrl);shareUrl=null;}
function resetDrafts(){editingCard=null;detailCardId=null;planDraft=null;timelineDraft=null;sharePlanId=null;shareReturn=null;error='';discardShare();}
function closeSurface(){surface=null;menu=null;resetDrafts();drawer()?.close();render();}
function openSettings(next='plans'){if(next==='share'){openUnifiedShare(plan());return;}resetDrafts();surface='settings';menu=null;section=next;render();}
function goBack(){
 if(editingCard){const existingId=editingCard.id;editingCard=null;detailCardId=existingId||null;error='';render();}
 else if(detailCardId){detailCardId=null;render();}
 else if(planDraft){planDraft=null;error='';render();}
 else if(section==='share'&&shareReturn){const destination=shareReturn;openSettings(destination);}
 else closeSurface();
}
function menuMarkup(){
 if(!menu)return '';
 const labels={academic:'教务导入',excel:'Excel 导入',html:'HTML 导入',pdf:'PDF 导入',backup:'数据备份导入',ai:'AI（提示词）导入'};
 const content=menu==='create'?button('new-plan',icon('calendar')+'新建时间表')+button('new-course-card',icon('academic')+'课程时间卡')+button('new-general-card',icon('general')+'通用时间卡'):Object.entries(labels).map(([source,label])=>button('import-source',icon(source==='ai'?'spark':source==='academic'?'academic':'file')+label,'data-import-source="'+source+'"')).join('');
 return '<div class="tt-menu" role="group" aria-label="'+(menu==='create'?'创建':'导入')+'">'+content+'</div>';
}
function ensureDrawer(){
 let node=drawer();if(node)return node;
 node=document.createElement('dialog');node.id='timetable-v2-drawer';node.setAttribute('aria-labelledby','timetable-v2-drawer-title');document.body.appendChild(node);
 node.addEventListener('click',onAction);node.addEventListener('change',onChange);
 node.addEventListener('cancel',event=>{event.preventDefault();closeSurface();});
 node.addEventListener('dragstart',event=>{const row=event.target.closest('[data-plan-row]');if(row){draggedPlanId=row.dataset.planRow;event.dataTransfer.effectAllowed='move';}});
 node.addEventListener('dragover',event=>{if(event.target.closest('[data-plan-row]'))event.preventDefault();});
 node.addEventListener('drop',event=>{const row=event.target.closest('[data-plan-row]');if(!row||!draggedPlanId)return;event.preventDefault();try{commit(next=>{const moved=movePlan(next,draggedPlanId,next.plans.findIndex(p=>p.id===row.dataset.planRow));next.plans=moved.plans;});draggedPlanId=null;render();}catch(failure){showError(failure);}});
 return node;
}
function renderDrawer(workspace){
  const node=ensureDrawer();if(!surface){if(node.open)node.close();return;}
 const viewKey=surface+':'+section+':'+(planDraft?'plan-'+planDraft.id:editingCard?'edit-'+editingCard.id:detailCardId?'detail-'+detailCardId:'list');
 const sameView=node.dataset.viewKey===viewKey,scrollTop=sameView?(node.querySelector('.tt-drawer-body')?.scrollTop||0):0;
 const focused=sameView&&node.contains(document.activeElement)?document.activeElement:null;
 const focusKeys=focused?['name','data-v2-action','data-week','data-week-mode','data-time-card-type','data-timetable-settings-section','data-card-id','data-plan-id','data-display-field','data-timeline-field','data-clock-picker'].filter(key=>focused.hasAttribute(key)).map(key=>[key,focused.getAttribute(key)]):[];
 const focusRow=focused?.closest('[data-timeline-index]')?.dataset.timelineIndex;
 node.dataset.viewKey=viewKey;
 const selected=plan(workspace),tabs=[{id:'plans',label:'时间表管理',icon:'calendar'},{id:'cards',label:'时间卡设置',icon:'cards'},{id:'reminders',label:'提醒',icon:'bell'},{id:'help',label:'帮助',icon:'help'},{id:'share',label:'分享',icon:'share'}];
 const sharing=sharePlanId?workspace.plans.find(item=>item.id===sharePlanId):selected;
 let body='',footer='',title=planDraft?'时间表资料':editingCard?(editingCard.id?'编辑时间卡':'新建时间卡'):detailCardId?'时间卡详情':(tabs.find(tab=>tab.id===section)?.label||'时间表设置');
 if(surface==='timeline'){title='时间轴设置';body=timelineView(timelineDraft);footer=button('close-control-surface','取消')+button('timeline-save','保存时间轴','','tt-primary');}
 else if(planDraft){body=planEditor(planDraft);footer=button('cancel-plan','取消')+button('save-plan','保存时间表','','tt-primary');}
 else if(editingCard){body=cardEditor(editingCard,selected);footer=button('cancel-card','取消')+button('save-card','保存时间卡','','tt-primary');}
 else if(detailCardId){const card=selected?.cards.find(c=>c.id===detailCardId);body=card?detailView(card):heading('时间卡不存在');footer=button('back-cards','返回时间卡')+(card?button('remind-card',icon('bell')+'添加提醒','data-card-id="'+e(card.id)+'"')+button('delete-card','删除时间卡','data-card-id="'+e(card.id)+'"')+button('edit-card','编辑时间卡','data-card-id="'+e(card.id)+'"','tt-primary'):'');}
 else if(section==='plans')body=plansView(workspace);
 else if(section==='cards')body=cardsView(selected);
 else if(section==='reminders')body=heading('课表提醒')+'<p class="tt-hint">在时间卡详情中添加关联提醒，或在提醒中心统一管理。</p>'+button('reminder-center',icon('bell')+'打开提醒中心');
 else if(section==='help')body=heading('使用帮助')+'<section class="tt-section"><h4>切换与管理</h4><p class="tt-hint">点击时间表标题进入管理；顶部箭头、周数输入和进度条切换周次。时间列的时钟图标可编辑时间轴。</p>'+button('today-week','回到本周')+'</section><section class="tt-section"><h4>时间卡显示</h4><p class="tt-hint">时间卡按真实持续时长显示。浅灰卡片表示非本周、但未来还会发生的安排；已结束卡片仍可在时间卡设置中找到。重叠的本周安排并排显示。</p></section><section class="tt-section"><h4>备份和导入</h4><p class="tt-hint">JSON 导出用于备份当前时间表；HTML、PDF 和 AI 使用原有课程导入器。导入完成后，到时间表管理复制旧课表，再补全缺少的钟点时间。</p></section>';
 else body=shareView(sharing,clampSelectedWeek(workspace.currentWeek,sharing?.weekCount),shareTarget,shareFormat);
 const nav=surface==='settings'?'<nav class="timetable-v2-settings-tabs" aria-label="设置分类">'+tabs.map(tab=>button('settings-section',icon(tab.icon)+tab.label,'data-timetable-settings-section="'+tab.id+'" aria-pressed="'+(section===tab.id)+'"',section===tab.id?'active':'')).join('')+'</nav>':'';
 node.innerHTML='<div class="tt-drawer-header"><div class="tt-drawer-leading">'+iconButton('drawer-back','left','返回')+'<h2 id="timetable-v2-drawer-title">'+icon('clockGear')+title+'</h2></div>'+iconButton('close-control-surface','close','关闭设置')+'</div>'+nav+'<div data-v2-error role="alert">'+e(error)+'</div><div class="tt-drawer-body">'+body+'</div>'+(footer?'<footer class="tt-footer">'+footer+'</footer>':'');
  if(!node.open)node.showModal();
 const content=node.querySelector('.tt-drawer-body');content.scrollTop=scrollTop;
 const restored=focusKeys.length?[...node.querySelectorAll('button,input,select,textarea')].find(candidate=>focusKeys.every(([key,value])=>candidate.getAttribute(key)===value)&&(focusRow===undefined||candidate.closest('[data-timeline-index]')?.dataset.timelineIndex===focusRow)):null;
 if(restored)restored.focus({preventScroll:true});
 else if(!sameView)(content.querySelector('input,select,textarea,button')||node.querySelector('[data-v2-action=close-control-surface]'))?.focus({preventScroll:true});
 if(surface==='settings'&&section==='share'&&!planDraft&&!editingCard&&!detailCardId&&sharing)void prepareShare(sharing,clampSelectedWeek(workspace.currentWeek,sharing.weekCount));
}
function render(){const host=page();if(!host||!app())return;const workspace=data();host.innerHTML=renderPlanner(plan(workspace),{...workspace,surface:menu},menuMarkup(),weekEditorOpen);renderDrawer(workspace);if(weekEditorOpen){const field=host.querySelector('[data-v2-week-input]');field?.focus();field?.select();}}
function captureCard(){
 if(!editingCard)return;const root=drawer();
 for(const field of ['title','category','color','startTime','endTime','location','participants','note','teacher','className','weekText']){const input=root.querySelector('[name="'+field+'"]');if(input)editingCard[field]=input.value;}
 editingCard.weekdays=[...root.querySelectorAll('[name=weekday]:checked')].map(input=>Number(input.value));
 editingCard.display ||= {};root.querySelectorAll('[name^="display-"]').forEach(input=>{editingCard.display[input.name.slice(8)]=input.checked;});
}
function captureTimeline(){if(!timelineDraft)return;timelineDraft.mode=drawer().querySelector('[data-timeline-mode]').value;drawer().querySelectorAll('[data-timeline-index]').forEach(row=>{const slot=timelineDraft.rows[Number(row.dataset.timelineIndex)];row.querySelectorAll('[data-timeline-field]').forEach(input=>{slot[input.dataset.timelineField]=input.type==='checkbox'?input.checked:input.value;});});}
function beginCard(type,existing){
 const selected=plan();if(!selected){showError('请先创建时间表，再添加时间卡。');return;}
 resetDrafts();surface='settings';section='cards';menu=null;
 editingCard=existing?clone(existing):{id:'',type,title:'',category:type==='course'?'study':'general',color:type==='course'?'#da8594':'#8ab48f',startTime:'08:00',endTime:'08:45',location:'',participants:'',teacher:'',className:'',note:'',weekdays:[1],weekRule:normalizeWeekRule({mode:'all'},selected.weekCount),exceptions:[],display:{location:true}};render();
}
function saveCard(){
 captureCard();const card=clone(editingCard);card.title=card.title.trim();
 if(!card.title)throw new Error('请填写时间卡标题');
 card.startTime=normalizeClock(card.startTime);card.endTime=normalizeClock(card.endTime);
 if(clockMinutes(card.endTime)<=clockMinutes(card.startTime))throw new Error('结束时间须晚于开始时间');
 if(!card.weekdays.length)throw new Error('请至少选择一个星期');
 if(!card.weekRule.weeks.length)throw new Error('请至少选择一周');
 delete card.weekText;card.id ||= id('card');card.createdAt ||= new Date().toISOString();card.updatedAt=new Date().toISOString();
 commit(next=>{const selected=plan(next),index=selected.cards.findIndex(c=>c.id===card.id);if(index<0)selected.cards.push(card);else selected.cards[index]=card;selected.updatedAt=card.updatedAt;});closeSurface();
}
function beginTimeline(){const selected=plan();if(!selected)return;resetDrafts();surface='timeline';menu=null;const effective=effectiveTimeline(selected);timelineDraft={mode:selected.timelineMode,rows:selected.timeline.map((slot,index)=>({...clone(slot),endTime:slot.endTime||effective.find(s=>s.index===index)?.endTime||''}))};render();}
function saveTimeline(){captureTimeline();const rows=timelineDraft.rows.map(slot=>({...slot,label:slot.label.trim(),startTime:normalizeClock(slot.startTime),endTime:normalizeClock(slot.endTime)}));validateTimeline(rows);commit(next=>{plan(next).timeline=rows;plan(next).timelineMode=timelineDraft.mode;});closeSurface();}
function beginPlan(existing){resetDrafts();surface='settings';menu=null;section='plans';planDraft=existing?clone(existing):createPlan({id:id('plan'),name:'新时间表',startDate:dateKey(new Date())});render();}
function savePlan(){
 const draft=clone(planDraft);for(const field of ['name','template','startDate','endDate','weekCount','weekStartsOn'])draft[field]=drawer().querySelector('[name="plan-'+field+'"]').value.trim();
 if(!draft.name)throw new Error('请填写时间表名称');
 if(!parseDate(draft.startDate))throw new Error('请选择有效的开始日期');
 if(draft.endDate&&(!parseDate(draft.endDate)||draft.endDate<draft.startDate))throw new Error('结束日期不能早于开始日期');
  draft.weekCount=Number(draft.weekCount);if(!Number.isInteger(draft.weekCount)||draft.weekCount<1||draft.weekCount>52)throw new Error('周数须为 1 到 52 的整数');
 const affected=draft.cards.filter(card=>card.weekRule.mode==='custom'&&card.weekRule.weeks.some(week=>week>draft.weekCount));
 if(affected.length)throw new Error('有 '+affected.length+' 张时间卡的自定义周次超出新周数。请先调整这些时间卡，再缩短时间表；本次尚未保存。');
 draft.updatedAt=new Date().toISOString();commit(next=>{const index=next.plans.findIndex(p=>p.id===draft.id);if(index<0)next.plans.push(draft);else next.plans[index]=draft;next.selectedPlanId=draft.id;next.currentWeek=clampSelectedWeek(next.currentWeek,draft.weekCount);});planDraft=null;render();
}
function download(blob,filename){const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function exportPlan(planId){const selected=data().plans.find(p=>p.id===planId);if(!selected)return;const payload=buildPlanExport(selected);download(new Blob([payload.data],{type:payload.type}),payload.filename);}
let exportRuntimePromise;
function loadExportRuntime(){
 if(window.MindStellarTimetableExports)return Promise.resolve(window.MindStellarTimetableExports);
 if(!exportRuntimePromise)exportRuntimePromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL('./scripts/timetable-export-runtime.js',document.baseURI).href;script.onload=()=>window.MindStellarTimetableExports?resolve(window.MindStellarTimetableExports):reject(new Error('导出模块未就绪'));script.onerror=()=>{script.remove();exportRuntimePromise=null;reject(new Error('无法加载本地导出模块，请确认 scripts 文件夹完整'));};document.head.appendChild(script);});
 return exportRuntimePromise;
}
function openUnifiedShare(selected){
 if(!selected)return;const snapshot=clone(selected),week=clampSelectedWeek(data().currentWeek,snapshot.weekCount);
 openShareDialog({formats:[{id:'png',label:'图片 PNG'},{id:'pdf',label:'文档 PDF'},{id:'xlsx',label:'Excel'},{id:'json',label:'备份 JSON'}],prepare:async format=>{const runtime=await loadExportRuntime(),result=await runtime.buildTimetableFile(snapshot,week,format);return {kind:'timetable',title:snapshot.name,scope:format==='png'||format==='pdf'?'第 '+week+' 周':'完整当前时间表（含隐藏字段）',text:'',files:[new File([result.blob],result.filename,{type:result.blob.type})],previewBlob:result.previewBlob};}});
}
async function prepareShare(selected,week){
 discardShare();const version=shareVersion,format=shareFormat;
 try{
  const exports=await loadExportRuntime();const result=await exports.buildTimetableFile(selected,week,format);
  if(version!==shareVersion||surface!=='settings'||section!=='share')return;
  sharePayload={...result,title:selected.name};shareBlob=result.blob;
  const preview=drawer().querySelector('#timetable-share-preview');if(!preview)return;
  if(result.previewBlob){shareUrl=URL.createObjectURL(result.previewBlob);preview.src=shareUrl;preview.hidden=false;}
  const summary=drawer().querySelector('[data-file-summary]');summary.hidden=false;summary.textContent=result.filename+' · '+Math.max(1,Math.round(result.blob.size/1024))+' KB';
  drawer().querySelector('[data-share-status]').textContent='文件已就绪。';drawer().querySelectorAll('[data-v2-action=share-system],[data-v2-action=share-save],[data-v2-action=share-download]').forEach(b=>b.disabled=b.hasAttribute('data-share-blocked'));
 }catch(failure){if(version===shareVersion){const status=drawer()?.querySelector('[data-share-status]');if(status)status.textContent='文件生成失败：'+failure.message;}}
}
async function shareImage(){
 if(!sharePayload)return;const version=shareVersion,payload=sharePayload,file=new File([payload.blob],payload.filename,{type:payload.blob.type});
 const storage=window.__mindstellarNativeStorage,native=storage?.shareTimetableFile||(file.type==='image/png'?storage?.shareTimetableImage:null);
 const result=await shareTimetableFile({file,title:payload.title,text:'我的时间表'},{nativeShareFile:native?async(value)=>native({name:value.name,data:await blobAsBase64(value),type:value.type}):undefined});
 const status=drawer()?.querySelector('[data-share-status]');if(status&&version===shareVersion)status.textContent=result.message;
}
async function saveSharedFile(){
 if(!sharePayload)return;const version=shareVersion;
 const result=await saveTimetableFile(sharePayload,{picker:window.showSaveFilePicker?.bind(window),download});
 const status=drawer()?.querySelector('[data-share-status]');if(status&&version===shareVersion)status.textContent=result.message;
}
function setWeek(value,keepSlider=false){
 const selected=plan();if(!selected)return;const week=clampSelectedWeek(value,selected.weekCount);commit(next=>{next.currentWeek=week;});
 if(!keepSlider){weekEditorOpen=false;render();return;}
 const host=page(),scroll=host.querySelector('.tt-grid-scroll'),left=scroll?.scrollLeft||0;
 const holder=document.createElement('div');holder.innerHTML=renderGrid(selected,week);
 const planner=host.querySelector('.tt-planner');[...planner.children].filter(child=>!child.classList.contains('timetable-v2-toolbar')).forEach(child=>child.remove());while(holder.firstChild)planner.appendChild(holder.firstChild);
 const label=host.querySelector('.tt-week-label');if(label)label.textContent='第 '+week+' 周';
 const slider=host.querySelector('[data-v2-week-progress]');slider.style.setProperty('--fill',(selected.weekCount>1?(week-1)/(selected.weekCount-1)*100:0)+'%');
 host.querySelector('[data-v2-action=previous-week]').disabled=week<=1;host.querySelector('[data-v2-action=next-week]').disabled=week>=selected.weekCount;
 host.querySelector('.tt-grid-scroll').scrollLeft=left;
}
function onAction(event){
 const target=event.target.closest('[data-v2-action]');if(!target||target.disabled)return;
 const action=target.dataset.v2Action;error='';const errorNode=drawer()?.querySelector('[data-v2-error]');if(errorNode)errorNode.textContent='';
 try{
  if(action==='open-create-menu'||action==='open-import-menu'){const next=action==='open-create-menu'?'create':'import';menu=menu===next?null:next;render();}
  else if(['title-manage','open-management','open-timetable-settings'].includes(action))openSettings('plans');
  else if(action==='reminder-center'){closeSurface();window.MindStellarExperience?.reminders?.openCenter();}
  else if(action==='remind-card'){const ref={type:'timetable',id:target.dataset.cardId,planId:plan()?.id};closeSurface();window.MindStellarExperience?.reminders?.openEditor(ref);}
  else if(action==='manage-cards')openSettings('cards');
  else if(action==='settings-section')openSettings(target.dataset.timetableSettingsSection);
  else if(action==='close-control-surface')closeSurface();
  else if(action==='drawer-back')goBack();
  else if(action==='open-timeline')beginTimeline();
  else if(action==='import-source'){
   const source=target.dataset.importSource;
   closeSurface();
   window.openTimetableImportModal?.({source});
  }
  else if(action==='previous-week')setWeek((Number(data().currentWeek)||1)-1);
  else if(action==='next-week')setWeek((Number(data().currentWeek)||1)+1);
  else if(action==='today-week'){setWeek(currentPlanWeek(plan()));}
  else if(action==='edit-week'){weekEditorOpen=true;render();}
  else if(action==='new-plan')beginPlan();
  else if(action==='edit-plan')beginPlan(data().plans.find(p=>p.id===target.dataset.planId));
  else if(action==='save-plan')savePlan();
  else if(action==='cancel-plan'){planDraft=null;render();}
  else if(action==='select-plan'){commit(next=>{next.selectedPlanId=target.dataset.planId;next.currentWeek=clampSelectedWeek(next.currentWeek,plan(next).weekCount);});resetDrafts();render();}
  else if(action==='delete-plan'){const workspace=data();if(workspace.plans.length===1)throw new Error('至少保留一份时间表');if(window.confirm('删除此时间表和其中的全部时间卡？')){commit(next=>{next.plans=next.plans.filter(p=>p.id!==target.dataset.planId);if(next.selectedPlanId===target.dataset.planId)next.selectedPlanId=next.plans[0].id;});render();}}
  else if(action==='plan-up'||action==='plan-down'){commit(next=>{const index=next.plans.findIndex(p=>p.id===target.dataset.planId);next.plans=movePlan(next,target.dataset.planId,index+(action==='plan-up'?-1:1)).plans;});render();}
  else if(action==='copy-legacy'){commit(next=>{const copied=copyLegacySemesterToPlan(next,target.dataset.semesterId);copied.id=id('plan-copy');next.plans.push(copied);next.selectedPlanId=copied.id;next.currentWeek=1;});render();}
  else if(action==='export-plan')exportPlan(target.dataset.planId||plan()?.id);
  else if(action==='share-plan')openUnifiedShare(data().plans.find(p=>p.id===target.dataset.planId)||plan());
  else if(action==='new-course-card'||action==='new-general-card')beginCard(action==='new-course-card'?'course':'general');
  else if(action==='show-detail'){resetDrafts();menu=null;surface='settings';section='cards';detailCardId=target.dataset.cardId;render();}
  else if(action==='edit-card'){const card=plan()?.cards.find(c=>c.id===target.dataset.cardId);if(card)beginCard(card.type,card);}
  else if(action==='back-cards'||action==='cancel-card'){editingCard=null;detailCardId=null;render();}
  else if(action==='delete-card'){if(window.confirm('删除这张时间卡？')){commit(next=>{plan(next).cards=plan(next).cards.filter(c=>c.id!==target.dataset.cardId);});detailCardId=null;render();}}
  else if(action==='card-type'){captureCard();editingCard.type=target.dataset.timeCardType;render();}
  else if(action==='toggle-display'){captureCard();const key=target.dataset.displayField;editingCard.display ||= {};editingCard.display[key]=!isCardFieldVisible(editingCard,key);render();}
  else if(action==='week-mode'){captureCard();editingCard.weekRule=normalizeWeekRule({mode:target.dataset.weekMode,weeks:editingCard.weekRule.weeks},plan().weekCount);delete editingCard.weekText;render();}
  else if(action==='week-toggle'){captureCard();const week=Number(target.dataset.week),weeks=editingCard.weekRule.weeks;editingCard.weekRule=normalizeWeekRule({mode:'custom',weeks:weeks.includes(week)?weeks.filter(w=>w!==week):[...weeks,week]},plan().weekCount);delete editingCard.weekText;render();}
  else if(action==='apply-weeks'){captureCard();editingCard.weekRule={mode:'custom',weeks:parseWeekText(editingCard.weekText,plan().weekCount)};delete editingCard.weekText;render();}
  else if(action==='save-card')saveCard();
  else if(action==='timeline-insert'){captureTimeline();const index=Number(target.closest('[data-timeline-index]').dataset.timelineIndex),slot=timelineDraft.rows[index];let start='';try{start=minuteClock(Math.min(1394,clockMinutes(slot.endTime)));}catch{}timelineDraft.rows.splice(index+1,0,{id:id('slot'),label:'新时间段',startTime:start,endTime:start?minuteClock(clockMinutes(start)+45):'',hidden:false});render();}
  else if(action==='timeline-delete'){captureTimeline();if(timelineDraft.rows.length>1)timelineDraft.rows.splice(Number(target.closest('[data-timeline-index]').dataset.timelineIndex),1);render();}
  else if(action==='timeline-save')saveTimeline();
  else if(action==='share-target'){shareTarget=target.dataset.shareTarget;render();}
  else if(action==='share-format'){shareFormat=target.dataset.shareFormat;render();}
  else if(action==='share-system')void shareImage();
  else if(action==='share-save')void saveSharedFile();
  else if(action==='share-download'){if(sharePayload)download(sharePayload.blob,sharePayload.filename);}
 }catch(failure){showError(failure);}
}
function onChange(event){const input=event.target;if(input.matches('[data-clock-picker]')){const field=input.closest('[data-timeline-index]').querySelector('[data-timeline-field="'+input.dataset.clockPicker+'"]');field.value=input.value;}}
function bindEvents(){
 const host=page();if(!host||host.dataset.v2Bound)return;host.dataset.v2Bound='true';host.addEventListener('click',onAction);
 host.addEventListener('input',event=>{if(event.target.matches('[data-v2-week-progress]'))try{setWeek(event.target.value,true);}catch(failure){showError(failure);}});
 host.addEventListener('keydown',event=>{if(!event.target.matches('[data-v2-week-input]'))return;if(event.key==='Enter'){event.preventDefault();try{setWeek(event.target.value);}catch(failure){showError(failure);}}else if(event.key==='Escape'){weekEditorOpen=false;render();}});
 host.addEventListener('focusout',event=>{if(weekEditorOpen&&event.target.matches('[data-v2-week-input]')){weekEditorOpen=false;try{setWeek(event.target.value);}catch(failure){showError(failure);}}});
 document.addEventListener('click',event=>{if(menu&&!event.target.closest('.timetable-v2-actions')){menu=null;render();}});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&menu){menu=null;render();}});
}
window.renderTimetablePlanner=render;
window.openTimetableManagement=()=>openSettings('plans');
window.openTimetableSearchResult=result=>{
 if(editingCard||planDraft||timelineDraft)throw Error('请先保存或取消时间表中未保存的编辑');
 const selected=data().plans.find(p=>p.id===(result.kind==='plan'?result.id:result.parentId));
 if(!selected||result.kind==='time-card'&&!selected.cards.some(c=>c.id===result.id))throw Error('时间表或时间卡已删除，请刷新搜索');
 commit(next=>{next.selectedPlanId=selected.id;});resetDrafts();surface='settings';section=result.kind==='time-card'?'cards':'plans';detailCardId=result.kind==='time-card'?result.id:null;render();
 const target=result.kind==='time-card'?drawer()?.querySelector('.tt-drawer-body'):[...drawer().querySelectorAll('[data-plan-row]')].find(el=>el.dataset.planRow===selected.id);
 if(!target)throw Error('时间表定位尚未就绪，请刷新后重试');target.classList.add('global-search-highlight');target.scrollIntoView({block:'center'});setTimeout(()=>target.classList.remove('global-search-highlight'),6000);return true;
};
window.closeTimetableSettings=closeSurface;
export function initializeTimetableManagement(){
 const start=()=>{injectTimetableStyles();bindEvents();render();const current=bridge();if(current?.attachNativeStorage&&!current.__timetableManagementWrapped){const original=current.attachNativeStorage;current.attachNativeStorage=storage=>{const result=original(storage);queueMicrotask(()=>{resetDrafts();surface=null;render();});return result;};current.__timetableManagementWrapped=true;}};
 // Deferred bundles run in the interactive phase, before the page startup handlers.
 if(document.readyState==='loading'||(document.readyState==='interactive'&&document.currentScript?.defer))document.addEventListener('DOMContentLoaded',start,{once:true});else start();
}

window.openTimetableReminderSource=ref=>{const selected=data().plans.find(p=>p.id===ref.planId);if(!selected?.cards.some(c=>c.id===ref.id)){window.MindStellarExperience?.reminders?.openCenter();return;}commit(next=>{next.selectedPlanId=selected.id;});resetDrafts();surface='settings';section='cards';detailCardId=ref.id;render();};
