import {openShareDialog} from './share-dialog.mjs';
import {textShare} from './share-service.mjs';
import {phaseSummary,phaseImpact,projectSkillNavigation} from './skill-tree-projections.mjs';
import {searchLocalSkillNodes,searchGitHubProjects,githubProjectNode} from './github-projects.mjs';
import {experienceIcon as baseIcon,escapeExperience as esc} from './experience-ui.mjs';
import {evaluateNode,mutateSkillTreeState} from './skill-tree-domain.mjs';
import {BUILTIN_SKILL_TREE_TEMPLATES,SKILL_TREE_TEMPLATE_INFO} from './skill-tree-templates.mjs';
import {createSkillTreeGraph} from './skill-tree-graph.mjs';
import {skillTreeStyles} from './skill-tree-styles.mjs';
import {visibleSkillNodes,skillViewKey,readSkillLayout,layoutSkillGraph} from './skill-tree-layout.mjs';
const icon=name=>{const shapes={link:'<path d="m10 13 4-4M8 15l-2 2a3 3 0 0 1-4-4l5-5a3 3 0 0 1 4 0m2 1 2-2a3 3 0 0 1 4 4l-5 5a3 3 0 0 1-4 0"/>',archive:'<rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v13h14V8M9 12h6"/>',tree:'<path d="M12 4v7M5 17v-6h14v6"/><rect x="9" y="1" width="6" height="6" rx="1"/><rect x="2" y="17" width="6" height="6" rx="1"/><rect x="16" y="17" width="6" height="6" rx="1"/>',arrange:'<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v5M5 17v-5h14v5"/>',undo:'<path d="m8 3-5 5 5 5M3 8h10a7 7 0 0 1 0 14h-3"/>',zoomIn:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M6 10h8M10 6v8"/>',zoomOut:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M6 10h8"/>',fit:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/><rect x="7" y="7" width="10" height="10" rx="1"/>'};return shapes[name]?'<svg class="experience-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">'+shapes[name]+'</svg>':baseIcon(name);};
const title=row=>row?.title||row?.name||'';
const id=()=>globalThis.crypto.randomUUID();
const button=(action,label,shape='plus',disabled=false)=>`<button type="button" data-action="${action}" title="${esc(label)}" aria-label="${esc(label)}" ${disabled?'disabled':''}>${icon(shape)}<span>${esc(label)}</span></button>`;
const field=(name,label,value='',type='text')=>`<label>${esc(label)}<input name="${esc(name)}" type="${type}" value="${esc(value)}" ${type==='number'?'step="any"':''}></label>`;
const safeLink=value=>{try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)?u.href:null;}catch{return null;}};
const phaseDescription=value=>{const lines=String(value||'尚未填写阶段说明').split('\n');return lines.length>=4?`<p>${esc(lines.slice(0,2).join('\n'))}</p><details class="skill-phase-description"><summary>更多阶段说明</summary><p>${esc(lines.slice(2).join('\n'))}</p></details>`:`<p>${esc(value||'尚未填写阶段说明')}</p>`;};
const message=error=>/^[\u3400-\u9fff]/.test(error?.message||'')?error.message:'操作未能保存，请保留内容后重试';
const growthGuide=()=>{
 const rows=[
  ['选择能力','点开要学习的节点','<circle cx="45" cy="27" r="20"/><path d="m40 21 16 9-8 3-3 9-5-21Z"/>'],
  ['关联学习记录','结束计时后确认能力分配','<rect x="12" y="7" width="30" height="38" rx="4"/><path d="M19 17h16M19 24h13M19 31h9M45 27h14"/><circle cx="71" cy="27" r="13"/><path d="m65 27 4 4 8-9"/>'],
  ['推进阶段','投入累计至阶段目标','<rect x="7" y="15" width="76" height="22" rx="6"/><path d="M14 21h41v10H14Z" fill="currentColor" stroke="none"/><path d="M64 11v30" stroke-dasharray="3 3"/>'],
  ['满足前置条件','达到前置连线的进度阈值','<circle cx="18" cy="14" r="10"/><circle cx="18" cy="42" r="10"/><path d="m13 14 3 3 6-7m-9 32 3 3 6-7M28 14h15v14h13M28 42h15V28"/><circle cx="70" cy="28" r="13"/>'],
  ['解锁能力','进入后继能力继续学习','<circle cx="45" cy="27" r="23"/><rect x="34" y="23" width="22" height="17" rx="3"/><path d="M39 23v-8a7 7 0 0 1 13-3M45 29v5"/>']
 ];
 return '<div class="skill-growth-flow" aria-label="技能成长流程">'+rows.map(([label,note,shape],index)=>(index?'<svg class="skill-flow-arrow" viewBox="0 0 28 24" aria-hidden="true"><path d="M2 12h22m-7-6 7 6-7 6"/></svg>':'')+'<div class="skill-growth-step"><svg class="skill-flow-picture" viewBox="0 0 90 56" aria-hidden="true">'+shape+'</svg><strong>'+label+'</strong><small>'+note+'</small></div>').join('')+'</div>';
};

/** Host callbacks are documented in task-2-report.md. No secondary business store. */
export function initializeSkillTreeUI(api,{service,onStartLearning,onRecordLearning,taskLinks,knowledge,advisor}={}) {
 if(!service)throw new Error('缺少技能服务');
 let snapshot=service.readSnapshot(),root,graph,editing=!!snapshot.data?.viewState.editMode,selected,dialog,formRevision,disposed=false;
 let settingsCleanup,layoutUndo=null,layoutBusy=false,highlightPath=false,renderFrame=0,navigationPending=null;const closingDialogs=new Set();
 const data=()=>snapshot.data;
 const integrationEnabled=adapter=>!!adapter&&(!adapter.isEnabled||adapter.isEnabled());
 const requireIntegration=adapter=>{if(!integrationEnabled(adapter))throw new Error(adapter?.disabledReason?.()||'请先启用相应插件并授权');};
 const currentTree=()=>data().trees.find(t=>t.id===data().activeTreeId);
 const nodes=()=>data().nodes.filter(n=>n.treeId===data().activeTreeId&&!n.archived&&!data().domains.find(d=>d.id===n.domainId)?.archived);
 const errorAt=(host,error)=>{const el=host?.querySelector('[role=alert]');if(el){el.dataset.kind='error';el.textContent=message(error);}};
 const dispatch=(command,revision=snapshot.revision)=>service.dispatch(command,revision,'user');
 const perform=async(command,revision=snapshot.revision)=>{try{await dispatch(command,revision);return true;}catch(e){errorAt(dialog||root,e);return false;}};
 const syncHeight=()=>{if(root?.isConnected)root.style.setProperty('--skill-workspace-top',Math.max(0,root.getBoundingClientRect().top)+'px');};
 window.addEventListener('resize',syncHeight);
 function conflictRecovery(host,{getRevision,setRevision,describe}) {
  const section=document.createElement('section');section.hidden=true;section.className='skill-conflict';
  section.innerHTML=button('read-latest','读取最新数据','refresh')+'<div data-conflict-review></div>'+button('confirm-rebase','确认以上改动','check');
  host.querySelector('[role=alert]').after(section);
  const read=section.querySelector('[data-action=read-latest]'),confirm=section.querySelector('[data-action=confirm-rebase]'),review=section.querySelector('[data-conflict-review]');
  let reviewed=null;confirm.hidden=true;
  read.onclick=()=>{try{const latest=service.readSnapshot();review.innerHTML='<p>草稿已保留。仅提交本次修改，其他最新字段保持原值。</p>'+describe(latest);reviewed=latest;confirm.hidden=false;}catch(e){errorAt(host,e);}};
  confirm.onclick=()=>{
   if(!reviewed||service.readSnapshot().revision!==reviewed.revision){reviewed=null;confirm.hidden=true;errorAt(host,new Error('数据再次更新，请重新读取并核对'));return;}
   setRevision(reviewed.revision);reviewed=null;section.hidden=true;host.querySelector('[role=alert]').textContent='已核对最新数据，请再次保存';
  };
  (host.matches('form')?host:host.querySelector('form'))?.addEventListener('input',()=>{if(reviewed){reviewed=null;confirm.hidden=true;review.textContent='草稿已变更，请重新读取并核对';}});
  return {show(){section.hidden=false;confirm.hidden=true;review.textContent='请读取最新数据，核对后继续保存。';}};
 }
 function fieldChanged(initial,current,names){return names.some(name=>JSON.stringify(initial.getAll(name))!==JSON.stringify(current.getAll(name)));}
 function entityFieldNames(key,initial,current){
  if(key==='position')return ['x','y'];
  if(key==='prerequisites')return [...new Set([...initial.keys(),...current.keys()])].filter(n=>n.startsWith('pre-')||n.startsWith('threshold-'));
  if(key==='nodeIds')return [...new Set([...initial.keys(),...current.keys()])].filter(n=>n.startsWith('order-'));
  return [key==='waivePrerequisites'?'waive':key];
 }
 function entityConflictSummary(kind,row,form,latest,initial){
  if(!row)return '<p>草稿保留，将按最新技能树结构创建对象。</p>';
  const key={tree:'trees',domain:'domains',node:'nodes',route:'routes'}[kind];
  const current=latest.data[key].find(x=>x.id===row?.id);
  const currentPosition=kind==='node'?(readSkillLayout(latest.data).positions[row.id]||current?.position):current?.position;if(row&&!current)throw new Error('对象已失效，请保留草稿后重新选择');
  const names=[...new Set([...initial.keys(),...form.keys()])].filter(name=>fieldChanged(initial,form,[name]));
  const labels={title:'名称',notes:'笔记',goal:'阶段目标',domainId:'领域',x:'横坐标',y:'纵坐标',waive:'豁免前置',externalLinks:'外部链接'};
  const value=name=>{if(name==='goal')return kind==='node'?evaluateNode(latest.data,row.id).phase.goal:'';
   if(name==='x'||name==='y')return currentPosition?.[name]??'';
   if(name==='waive')return current?.waivePrerequisites?'on':'';
   if(name==='externalLinks')return (current?.externalLinks||[]).map(x=>x.url).join('\n');
   if(name.startsWith('pre-'))return current?.prerequisites?.some(p=>p.nodeId===name.slice(4))?'on':'';
   if(name.startsWith('threshold-'))return current?.prerequisites?.find(p=>p.nodeId===name.slice(10))?.threshold??100;
   if(name.startsWith('order-')){const at=current?.nodeIds?.indexOf(name.slice(6))??-1;return at<0?'':at+1;}
   return current?.[name]??'';};
  const grouped=[];
  const nodeName=id=>title(latest.data.nodes.find(n=>n.id===id))||id;
  const rulesText=rules=>rules.map(p=>nodeName(p.nodeId)+' '+(p.threshold??100)+'%').join('、')||'无';
  if(names.some(n=>n==='x'||n==='y'))grouped.push(['位置',`${currentPosition?.x??0}, ${currentPosition?.y??0}`,`${form.get('x')}, ${form.get('y')}`]);
  if(names.some(n=>n.startsWith('pre-')||n.startsWith('threshold-')))grouped.push(['完整前置关系',rulesText(current?.prerequisites||[]),rulesText(readPrerequisites(form,row.id))]);
  if(names.some(n=>n.startsWith('order-'))){const draft=[...form.keys()].filter(n=>n.startsWith('order-')&&Number(form.get(n))>0).sort((a,b)=>Number(form.get(a))-Number(form.get(b))).map(n=>n.slice(6));grouped.push(['完整路线顺序',(current?.nodeIds||[]).map(nodeName).join('、')||'无',draft.map(nodeName).join('、')||'无']);}
  const rows=grouped.concat(names.filter(n=>n!=='x'&&n!=='y'&&!n.startsWith('pre-')&&!n.startsWith('threshold-')&&!n.startsWith('order-')).map(n=>[labels[n]||'关系设置',value(n),form.get(n)??'取消']));
  return '<ul>'+rows.map(([label,currentValue,draftValue])=>'<li>'+esc(label)+'：最新「'+esc(currentValue)+'」；草稿「'+esc(draftValue)+'」</li>').join('')+'</ul>';
 }
 function commandConflictSummary(command,latest){
  if(command.type==='phase.target'){
   const before=evaluateNode(latest.data,command.nodeId),state={skillTree:structuredClone(latest.data),sp:latest.sp,spHistory:[]};
   mutateSkillTreeState(state,command);const after=evaluateNode(state.skillTree,command.nodeId);
   const grants=state.skillTree.accessGrants.filter(g=>!latest.data.accessGrants.some(x=>x.nodeId===g.nodeId)).map(g=>title(latest.data.nodes.find(n=>n.id===g.nodeId)));
   return '<p>'+esc(`最新目标 ${before.phase.targetMinutes} 分钟 → 草稿 ${command.targetMinutes} 分钟；最新进度 ${Math.round(before.progress)}% → ${Math.round(after.progress)}%；奖励 ${state.sp-latest.sp} SP；新增资格：${grants.join('、')||'无'}；剩余 SP 等效额度 ${Math.max(0,command.targetMinutes*latest.data.settings.spCapPercent/100-after.spMinutes)} 分钟。阶段目标：${command.goal||before.phase.goal||'无'}`)+'</p>';
  }
  return '<p>将按最新对象状态重新校验本次操作；余额 '+esc(latest.sp)+' SP。</p>';
 }
 function clearClosingDialogs(){for(const target of closingDialogs){target.getAnimations().forEach(a=>a.cancel());target.remove();}closingDialogs.clear();}
 function closeDialog(){
  const target=dialog;dialog=null;if(!target)return;const rect=target.getBoundingClientRect();target.close();
  const opener=target._skillOpener,action=opener?.dataset.action,label=opener?.getAttribute('aria-label');const returnTo=opener?.isConnected?opener:action?root?.querySelector('[data-action="'+CSS.escape(action)+'"]'):label?document.querySelector('button[aria-label="'+CSS.escape(label)+'"]'):null;returnTo?.focus({preventScroll:true});
  if(disposed||matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.appearanceMotion==='reduced'){target.remove();return;}
  target.inert=true;target.setAttribute('aria-hidden','true');Object.assign(target.style,{display:'block',position:'fixed',inset:'auto',margin:'0',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',pointerEvents:'none'});closingDialogs.add(target);
  target.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(6px)'}],{duration:140,easing:'ease-in'}).finished.catch(()=>{}).finally(()=>{target.remove();closingDialogs.delete(target);});
 }
 function openDialog(heading,body,{save,onSave,after,describeLatest,expectedRevision=snapshot.revision}={}){
 const opener=dialog?._skillOpener||(document.activeElement!==document.body?document.activeElement:root?.querySelector('[data-action=templates]'));closeDialog();clearClosingDialogs();formRevision=expectedRevision;let capturedRevision=formRevision;
 dialog=document.createElement('dialog');dialog.className='skill-dialog';dialog.innerHTML=`<form><header><h3>${esc(heading)}</h3>${button('close-dialog','关闭','close')}</header>${body}<p role="alert" aria-live="polite"></p><footer>${button('cancel-form','取消','close')}${save?button('save-form',save,'save'):''}</footer></form>`;
 document.body.append(dialog);const target=dialog;target._skillOpener=opener;const initialFields=new FormData(target.querySelector('form'));
 const describe=describeLatest||((_,latest)=>'<p>'+esc(`最新余额 ${latest.sp} SP；倍率 ${latest.data.settings.minutesPerSP} 分钟；上限 ${latest.data.settings.spCapPercent}%。重新提交将按最新数据校验。`)+'</p>');
 const recovery=save?conflictRecovery(target,{getRevision:()=>capturedRevision,setRevision:r=>capturedRevision=r,describe:latest=>describe(new FormData(target.querySelector('form')),latest,initialFields)}):null;
 const cancel=()=>closeDialog();target.querySelector('[data-action=close-dialog]').onclick=cancel;target.querySelector('[data-action=cancel-form]').onclick=cancel;
 target.querySelector('form').onsubmit=e=>{e.preventDefault();submit();};
 async function submit(){const saveButton=target.querySelector('[data-action=save-form]');if(saveButton?.disabled)return;try{if(saveButton)saveButton.disabled=true;target.querySelector('[role=alert]').textContent='';await onSave?.(new FormData(target.querySelector('form')),capturedRevision,target,initialFields);if(dialog===target)closeDialog();}catch(e){errorAt(target,e);if(service.readSnapshot().revision!==capturedRevision)recovery?.show();}finally{if(saveButton)saveButton.disabled=false;}}
 target.querySelector('[data-action=save-form]')?.addEventListener('click',submit);
 target.addEventListener('cancel',event=>{event.preventDefault();closeDialog();});target.showModal();after?.(target);return target;
 }
 function confirm(heading,body,command,revision=snapshot.revision){const d=openDialog(heading,`<p>${esc(body)}</p>`,{save:'确认',expectedRevision:revision,describeLatest:(_,latest)=>commandConflictSummary(command,latest),onSave:(_,r)=>dispatch(command,r)});d.querySelector('[data-action=save-form]').dataset.action='confirm';}
 function nodeOptions(except,treeId=data().activeTreeId){return data().nodes.filter(n=>n.treeId===treeId&&n.id!==except);}
 const unavailable=n=>n.archived||data().domains.find(d=>d.id===n.domainId)?.archived;
 const optionTitle=n=>title(n)+(unavailable(n)?'（已归档）':'');
 function prerequisites(node,original){const rules=original||node?.prerequisites||[];return `<fieldset><legend>前置能力（全部满足）</legend>${nodeOptions(node?.id,node?.treeId).map(n=>{const r=rules.find(r=>r.nodeId===n.id);return `<div class="skill-pre-row"><label><input type="checkbox" name="pre-${esc(n.id)}" ${r?'checked':''}>${esc(optionTitle(n))}</label><label>阈值 %<input name="threshold-${esc(n.id)}" type="number" min="1" max="100" value="${r?.threshold??100}"></label></div>`;}).join('')||'<p>暂无其他能力</p>'}</fieldset>`;}
 const readPrerequisites=(f,except)=>[...f.keys()].filter(name=>name.startsWith('pre-')&&name.slice(4)!==except).map(name=>({nodeId:name.slice(4),threshold:Number(f.get('threshold-'+name.slice(4)))}));
 function editEntity(kind,row){
 const isNode=kind==='node',isRoute=kind==='route',isDomain=kind==='domain';
 const phase=isNode&&row?evaluateNode(data(),row.id).phase:null;
 const displayedPosition=isNode&&row?graph?.getPosition(row.id):null;
 const availableDomains=data().domains.filter(d=>d.treeId===(row?.treeId||data().activeTreeId)&&(!d.archived||d.id===row?.domainId));
 const body=field('title','名称',title(row))+(isNode?`<label>领域<select name="domainId"><option value="">未分组</option>${availableDomains.map(d=>`<option value="${esc(d.id)}" ${d.id===row?.domainId?'selected':''}>${esc(title(d)+(d.archived?'（已归档）':''))}</option>`).join('')}</select></label><label>阶段目标<textarea name="goal">${esc(phase?.goal||'')}</textarea></label>${!row?field('targetMinutes','预计投入（分钟，0为草稿）',600,'number'):''}<label>笔记<textarea name="notes">${esc(row?.notes||'')}</textarea></label><label>外部链接（每行一个 http / https 地址）<textarea name="externalLinks">${esc((row?.externalLinks||[]).map(x=>typeof x==='string'?x:x.url).join('\n'))}</textarea></label>${prerequisites(row)}<label><input name="waive" type="checkbox" ${row?.waivePrerequisites?'checked':''}>豁免前置</label>`:'')+((isNode||isDomain)?`<details ${isDomain?'open':''}><summary>位置</summary><div class="skill-coordinates">${field('x','横坐标',displayedPosition?.x??row?.position?.x??(80+(nodes().length%4)*260),'number')}${field('y','纵坐标',displayedPosition?.y??row?.position?.y??(80+Math.floor(nodes().length/4)*150),'number')}</div><small>编辑图中也可拖动；聚焦节点后按方向键移动。</small></details>`:'')+(isRoute?`<fieldset><legend>能力顺序（空白表示不加入）</legend>${nodeOptions(undefined,row?.treeId).map(n=>field('order-'+n.id,optionTitle(n),row?.nodeIds?.includes(n.id)?row.nodeIds.indexOf(n.id)+1:'','number')).join('')}</fieldset>`:'');
 openDialog(`${row?'编辑':'新建'}${{tree:'技能树',domain:'领域',node:'能力',route:'路线'}[kind]}`,body,{save:'保存',describeLatest:(f,latest,initial)=>entityConflictSummary(kind,row,f,latest,initial),onSave:async(f,revision,target,initialFields)=>{
 const patch={title:String(f.get('title')).trim()};if(!patch.title)throw new Error('请输入名称');
 if(isNode||isDomain)patch.position={x:Number(f.get('x')),y:Number(f.get('y'))};
 if(isNode){patch.domainId=String(f.get('domainId'))||undefined;patch.goal=String(f.get('goal'));patch.notes=String(f.get('notes'));patch.externalLinks=String(f.get('externalLinks')).split('\n').map(x=>x.trim()).filter(Boolean);if(patch.externalLinks.some(x=>!safeLink(x)))throw new Error('链接须以 http 或 https 开头');patch.externalLinks=patch.externalLinks.map(url=>({url}));patch.prerequisites=readPrerequisites(f,row?.id);patch.waivePrerequisites=f.has('waive');if(!row)patch.targetMinutes=Number(f.get('targetMinutes'));}
 if(isRoute)patch.nodeIds=[...f.keys()].filter(name=>name.startsWith('order-')&&String(f.get(name)).trim()!==''&&Number(f.get(name))>0).sort((a,b)=>Number(f.get(a))-Number(f.get(b))).map(name=>name.slice(6));
 if(row)for(const key of Object.keys(patch))if(!fieldChanged(initialFields,f,entityFieldNames(key,initialFields,f)))delete patch[key];
 await dispatch(row?{type:kind+'.update',id:row.id,patch}:{type:kind+'.create',data:patch},revision);
 }});
 }
 function archive(kind,row){const affected=kind==='node'?data().nodes.filter(n=>n.prerequisites?.some(p=>p.nodeId===row.id)).map(title).concat(data().routes.filter(r=>r.nodeIds.includes(row.id)).map(title)):[];confirm('归档'+title(row),'保留学习记录，可在管理中恢复。'+(affected.length?'受影响的后继 / 路线：'+affected.join('、'):''),{type:kind+'.archive',id:row.id});}
 function manage(){
 const body=['tree','domain','route','node'].map(kind=>{const key={tree:'trees',domain:'domains',route:'routes',node:'nodes'}[kind];const rows=data()[key].filter(r=>kind==='tree'||r.treeId===data().activeTreeId||r.archived);return `<details ${kind==='tree'?'open':''}><summary>${{tree:'技能树',domain:'领域',route:'路线',node:'能力'}[kind]}</summary>${rows.map(r=>`<div class="skill-list-row"><span>${esc(title(r))}${r.archived?'（已归档）':''}</span><div class="skill-actions">${r.archived?`<button type="button" data-restore="${kind}" data-id="${esc(r.id)}" title="恢复" aria-label="恢复${esc(title(r))}">${icon('restore')}</button>`:`<button type="button" data-edit="${kind}" data-id="${esc(r.id)}" title="编辑" aria-label="编辑${esc(title(r))}">${icon('edit')}</button><button type="button" data-archive="${kind}" data-id="${esc(r.id)}" title="归档" aria-label="归档${esc(title(r))}">${icon('trash')}</button>`}</div></div>`).join('')}${kind==='tree'||data().activeTreeId?button('create-'+kind,'新建'+{tree:'技能树',domain:'领域',route:'路线',node:'能力'}[kind]):''}</details>`;}).join('');
 const repairs=data().migration.pendingRepairs||[];
 const d=openDialog('管理',body+(repairs.length?`<h4>待修复旧关系</h4>${repairs.map(r=>`<div class="skill-list-row"><span>${esc(title(data().nodes.find(n=>n.id===r.nodeId)))}：${r.reason==='missing-definition'?'缺少旧定义':'旧前置关系无效'}<br>原前置：${esc(r.prerequisites.map(p=>(title(data().nodes.find(n=>n.id===p.nodeId))||p.nodeId)+' '+(p.threshold??100)+'%').join('、')||'无')}</span><button type="button" data-repair="${esc(r.nodeId)}">${icon('edit')}修复</button></div>`).join('')}`:''));
 d.querySelectorAll('[data-restore]').forEach(b=>b.onclick=async()=>{if(await perform({type:b.dataset.restore+'.restore',id:b.dataset.id}))manage();});
 for(const [attr,fn] of [['edit',editEntity],['archive',archive]])d.querySelectorAll('[data-'+attr+']').forEach(b=>b.onclick=()=>fn(b.dataset[attr],data()[{tree:'trees',node:'nodes',domain:'domains',route:'routes'}[b.dataset[attr]]].find(r=>r.id===b.dataset.id)));
 for(const kind of ['tree','domain','node','route'])d.querySelector('[data-action=create-'+kind+']')?.addEventListener('click',()=>editEntity(kind));
 d.querySelectorAll('[data-repair]').forEach(b=>b.onclick=()=>{const node=data().nodes.find(n=>n.id===b.dataset.repair);openDialog('确认修复旧关系',`<p>选择有效前置。保存后能力仍归档，请随后明确恢复。</p>${prerequisites(node,[])}`,{save:'确认修复',onSave:(f,r)=>dispatch({type:'node.repair',id:node.id,prerequisites:readPrerequisites(f,node.id),confirmed:true},r)});});
 }
 function coursePlans(){const action='创建独立树';
 const cards=[...BUILTIN_SKILL_TREE_TEMPLATES,...data().templates].map(t=>{const info=SKILL_TREE_TEMPLATE_INFO[t.id];return `<article class="skill-template-card"><h4>${esc(t.title)}</h4>${info?`<p>${esc(info.summary)}</p>`:''}<small class="skill-muted">${t.domains.length} 个领域 · ${t.nodes.length} 个能力 · ${t.routes.length} 条路线</small>${info?`<details><summary>课程与来源</summary><p>${esc(info.note)}</p><p>${t.domains.map(d=>esc(title(d))).join('、')}</p><a href="${esc(info.source)}" target="_blank" rel="noopener noreferrer">${esc(info.sourceTitle)} · 原项目</a></details>`:''}<button type="button" data-template="${esc(t.id)}" aria-label="${esc(action+'：'+t.title)}">${icon('plus')}<span>${action}</span></button></article>`;}).join('');
 const d=openDialog('创建技能树',`<p class="skill-muted">预览课程方案后创建，已有学习记录保留。</p><label>使用方式<select name="template-mode"><option value="new">创建独立树</option>${data().activeTreeId?'<option value="append">加入当前树</option>':''}</select></label>${cards}${data().activeTreeId?button('save-template','保存个人模板','save'):''}`);
 d.querySelector('footer').remove();
 const mode=d.querySelector('[name=template-mode]');
 if(mode)mode.onchange=()=>d.querySelectorAll('[data-template]').forEach(b=>{const label=mode.value==='append'?'加入当前树':'创建独立树';b.querySelector('span').textContent=label;b.setAttribute('aria-label',label);});
 d.querySelectorAll('[data-template]').forEach(b=>b.onclick=async()=>{b.disabled=true;const before=new Set(nodes().map(n=>n.id));if(await perform({type:'template.apply',templateId:b.dataset.template,mode:d.querySelector('[name=template-mode]')?.value||'new'})){closeDialog();const route=data().routes.find(r=>r.id===data().viewState.currentRouteId);const first=route?.nodeIds.find(id=>!before.has(id))||nodes().find(n=>!before.has(n.id))?.id;if(first)openNode(first);}else b.disabled=false;});
 d.querySelector('[data-action=save-template]')?.addEventListener('click',()=>openDialog('保存个人模板',field('title','模板名称',title(currentTree()))+`<label>范围<select name="domainId"><option value="">整棵树</option>${data().domains.filter(x=>x.treeId===data().activeTreeId&&!x.archived).map(x=>`<option value="${esc(x.id)}">${esc(title(x))}</option>`).join('')}</select></label>`,{save:'保存',onSave:(f,r)=>dispatch({type:'template.save',title:String(f.get('title')),domainId:String(f.get('domainId'))||undefined},r)}));
 }
 function targetDialog(node,next=false){const e=evaluateNode(data(),node.id);openDialog(next?'开启下一阶段':'修改投入目标',field('targetMinutes','预计投入（分钟）',next?600:e.phase.targetMinutes,'number')+field('goal','阶段目标',next?'':e.phase.goal),{save:next?'开启':'预览影响',describeLatest:(f,latest)=>commandConflictSummary({type:next?'phase.next':'phase.target',nodeId:node.id,targetMinutes:Number(f.get('targetMinutes')),goal:String(f.get('goal')),confirmed:true},latest),onSave:async(f,revision)=>{
 if(service.readSnapshot().revision!==revision)throw new Error('技能数据已更新，请先读取最新数据并核对');
 const e=evaluateNode(data(),node.id);
 const command={type:next?'phase.next':'phase.target',nodeId:node.id,targetMinutes:Number(f.get('targetMinutes')),goal:String(f.get('goal')),confirmed:true};
 if(next){await dispatch(command,revision);return;}
 const state={skillTree:structuredClone(data()),sp:snapshot.sp,spHistory:[]};
 mutateSkillTreeState(state,command);
 const impact=phaseImpact({skillTree:data(),sp:snapshot.sp},state,node.id);
 const body=`进度 ${Math.round(impact.before.progress)}% → ${Math.round(impact.after.progress)}%；待结算奖励 ${impact.after.rewardDelta} SP；SP剩余额度 ${Math.round(impact.after.remainingSPMinutes)} 分钟；新增学习资格：${impact.after.newEligibility.join('、')||'无'}。已取得资格保留。`;
 confirm('确认目标影响',body,command,revision);
 }});}
 function manualStudy(node){
 const sourceId=id(),startAt=new Date().toISOString(),eligible=nodes().filter(n=>evaluateNode(data(),n.id).canLearn);
 const d=openDialog('补录学习',field('totalMinutes','实际时长（分钟）',60,'number')+field('log','学习记录')+`<fieldset><legend>能力分配</legend>${eligible.map(n=>`<div class="skill-pre-row"><label><input type="checkbox" name="allocate-${esc(n.id)}" ${n.id===node.id?'checked':''}>${esc(title(n))}</label><input aria-label="${esc(title(n))}分配分钟" name="minutes-${esc(n.id)}" type="number" step="any" value="${n.id===node.id?60:0}"></div>`).join('')}</fieldset>${button('equal-split','平均分配','share')}`,{save:'保存学习',onSave:async f=>{
 const totalMinutes=Number(f.get('totalMinutes')),allocations=eligible.filter(n=>f.has('allocate-'+n.id)).map(n=>({nodeId:n.id,phaseId:n.activePhaseId,minutes:Number(f.get('minutes-'+n.id))}));
 if(!(totalMinutes>0)||allocations.some(a=>!(a.minutes>0))||allocations.length&&Math.abs(allocations.reduce((s,a)=>s+a.minutes,0)-totalMinutes)>1e-7)throw new Error('分配合计必须等于实际时长，请调整或平均分配');
 await onRecordLearning({sourceId,totalMinutes,allocations,startNodeId:allocations.some(a=>a.nodeId===node.id)?node.id:allocations[0]?.nodeId,startAt,log:String(f.get('log'))});
 }});
 const equal=()=>{const picked=eligible.filter(n=>d.querySelector(`[name="allocate-${CSS.escape(n.id)}"]`).checked),total=Number(d.querySelector('[name=totalMinutes]').value);eligible.forEach(n=>d.querySelector(`[name="minutes-${CSS.escape(n.id)}"]`).value=picked.includes(n)?total/picked.length:0);};
 d.querySelector('[data-action=equal-split]').onclick=equal;d.querySelectorAll('[name^=allocate-]').forEach(x=>x.onchange=equal);d.querySelector('[name=totalMinutes]').onchange=equal;
 }
 function spDialog(node){const operationId=id(),e=evaluateNode(data(),node.id),s=data().settings,max=Math.floor(Math.min(snapshot.sp,(e.phase.targetMinutes*s.spCapPercent/100-e.spMinutes)/s.minutesPerSP));openDialog('投入 SP',`<p>余额 ${snapshot.sp} SP · 本阶段最多可再投入 ${Math.max(0,max)} SP</p><p class="skill-muted">1 SP = ${s.minutesPerSP} 分钟 · 阶段上限 ${s.spCapPercent}%</p>${field('sp','投入 SP',1,'number')}`,{save:'投入',onSave:(f,r)=>dispatch({type:'sp.contribute',nodeId:node.id,sp:Number(f.get('sp')),operationId},r)});}
 async function knowledgeAction(method,node){try{requireIntegration(knowledge);await knowledge[method]({nodeId:node.id});drawDetail();}catch(e){errorAt(root,e);}}
 function renderPhaseHistory(node){
  const d=data();
  const displayDate=value=>{const date=new Date(value);return Number.isNaN(date.getTime())?'日期未知':date.toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});};
  const sourceLabel=(row,kind)=>{
   if(row.migrated)return '迁移基线 · 原始来源与日期未知';
   const date=row.at||row.revisions?.[0]?.at;
   const source=kind==='真实'?(row.manual?'补录学习记录':'学习记录'):kind==='SP'?'兑换 '+row.sp+' SP':'已确认顾问校准';
   return source+(date?' · '+displayDate(date):' · 日期未知');
  };
  return d.phases.filter(p=>p.nodeId===node.id).map(p=>{
   const totals=phaseSummary(d,p.id);
   const records=[['allocations','真实'],['spContributions','SP'],['calibrations','校准']].map(([key,kind])=>
    d[key].filter(row=>row.phaseId===p.id).map(row=>`<li>${esc(kind)} ${row.minutes} 分钟 · ${esc(sourceLabel(row,kind))}</li>`).join('')).join('');
   const claims=[50,100].map(threshold=>{
    const claim=d.milestoneClaims.find(row=>row.phaseId===p.id&&row.threshold===threshold);
    return `<li>${threshold}%：${claim?(claim.migrated?'迁移已结算标记（未补发）':`已领取 ${claim.reward} SP`)+(claim.at?' · '+esc(displayDate(claim.at)):' · 原始日期未知'):'未领取'}</li>`;
   }).join('');
   return `<details data-phase-history="${esc(p.id)}"><summary>${esc(p.goal||'阶段')} · ${p.targetMinutes} 分钟${p.completed?' · 已完成':''}</summary>
    <p>真实 ${totals.actualMinutes} 分钟<br>SP 等效 ${totals.spMinutes} 分钟<br>校准 ${totals.calibrationMinutes} 分钟</p>
    <ul>${records}</ul><h4>阶段奖励</h4><ul>${claims}</ul></details>`;
  }).join('');
 }
 function drawDetail(){
 const host=root?.querySelector('.skill-detail');if(!host)return;const node=data().nodes.find(n=>n.id===selected);if(!node||node.archived){host.hidden=true;return;}host.hidden=false;
 const focusedAction=host.contains(document.activeElement)?document.activeElement.dataset.action:null;
 const e=evaluateNode(data(),node.id);host.innerHTML=`<div class="skill-actions">${button('close-detail','返回技能图','arrowLeft')}${editing?button('edit-node','编辑','edit'):''}</div>
<h3>${esc(title(node))}</h3>${phaseDescription(e.phase.goal)}<progress value="${e.progress}" max="100" aria-label="阶段进度"></progress><p>${e.phase.targetMinutes?Math.round(e.progress)+'%':'待设目标'} · ${e.canLearn?'可以学习':'前置未满足'}</p>${button('start-learning','开始学习','play',!e.canLearn||!onStartLearning)}<div class="skill-actions">${button('manual-study','补录','clock',!e.canLearn||!onRecordLearning)}${button('sp','投入 SP','sparkles',!e.canLearn||!e.phase.targetMinutes)}</div>${!onRecordLearning?'<small>补录等待学习记录服务连接</small>':''}
<details ${e.missingPrerequisites.length?'open':''}><summary>前置能力</summary>${(node.prerequisites||[]).map(p=>`<div class="skill-list-row"><button type="button" data-prerequisite="${esc(p.nodeId)}">${esc(title(data().nodes.find(n=>n.id===p.nodeId))||'失效能力')}</button><span>${p.threshold??100}%${e.missingPrerequisites.some(x=>x.nodeId===p.nodeId)?' · 待补足':''}</span></div>`).join('')||'<p>无前置</p>'}${node.waivePrerequisites?'<p>已豁免前置</p>':''}</details>

<section class="skill-node-tasks"><h4>学习任务</h4><div data-node-tasks></div><div class="skill-actions">${button('task-create','加入学习任务','plus',!taskLinks)}${button('task-link','关联已有任务','link',!taskLinks)}</div></section>
<details><summary>投入与阶段</summary><p>预计 ${(e.phase.targetMinutes/60).toFixed(1)} 小时<br>真实 ${(e.actualMinutes/60).toFixed(1)} 小时<br>SP 等效 ${(e.spMinutes/60).toFixed(1)} 小时<br>已确认校准 ${(e.calibrationMinutes/60).toFixed(1)} 小时</p>${button('target','修改投入目标','edit')}${e.progress>=100?button('next-phase','开启下一阶段','plus'):''}</details>

<details><summary>笔记与资料</summary><p>${esc(node.notes||'暂无笔记')}</p>${(node.externalLinks||[]).map(x=>{const u=safeLink(typeof x==='string'?x:x.url);return u?`<p><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(typeof x==='string'?x:x.title||x.url)}</a></p>`:'<p>链接地址不可用</p>';}).join('')}<div data-knowledge-links></div>${button('knowledge-select','选择已有资料','book',!knowledge?.selectExisting||!integrationEnabled(knowledge))}${button('knowledge-create','新建资料并关联','plus',!knowledge?.createAndLink||!integrationEnabled(knowledge))}${!integrationEnabled(knowledge)?'<small>'+esc(knowledge?.disabledReason?.()||'知识库未启用')+'</small>':''}</details>

<details><summary>历史</summary>${renderPhaseHistory(node)}</details>

<details><summary>顾问</summary>${button('advisor-assess','提交成果','shield',!advisor?.assess||!integrationEnabled(advisor))}${button('advisor-build','协助规划','sparkles',!advisor?.build||!integrationEnabled(advisor))}${!integrationEnabled(advisor)?'<small>'+esc(advisor?.disabledReason?.()||'顾问未启用')+'</small>':''}</details>${editing?button('archive-node','归档能力','trash'):''}`;
 const actions={'close-detail':()=>{const returnId=selected;selected=null;drawGraph();drawDetail();root.querySelector(`[data-skill-node="${CSS.escape(returnId)}"]`)?.focus({preventScroll:true});},'edit-node':()=>editEntity('node',node),'archive-node':()=>archive('node',node),'start-learning':()=>Promise.resolve(onStartLearning(node.id)).catch(e=>errorAt(root,e)),'manual-study':()=>manualStudy(node),'sp':()=>spDialog(node),'target':()=>targetDialog(node),'next-phase':()=>targetDialog(node,true),'knowledge-select':()=>knowledgeAction('selectExisting',node),'knowledge-create':()=>knowledgeAction('createAndLink',node),'advisor-assess':()=>{requireIntegration(advisor);return advisor.assess({nodeId:node.id,host:host.querySelector('[data-advisor-surface]')||host});},'advisor-build':()=>{requireIntegration(advisor);return advisor.build({nodeId:node.id,treeId:node.treeId});}};
 for(const [action,fn]of Object.entries(actions))host.querySelector(`[data-action="${action}"]`)?.addEventListener('click',()=>Promise.resolve().then(fn).catch(e=>errorAt(root,e)));
 host.querySelectorAll('[data-prerequisite]').forEach(b=>b.onclick=()=>openNode(b.dataset.prerequisite));
 host.querySelector('[data-action=task-create]').onclick=async()=>{try{await taskLinks.createTask(node.id);drawDetail();const text='『'+title(node)+'』已加入学习任务';const status=root?.querySelector('.skill-status');if(status){status.dataset.kind='success';status.textContent=text;}api.toast?.(text);}catch(e){errorAt(root,e);}};
 host.querySelector('[data-action=task-link]').onclick=()=>linkTaskDialog(node);
 const taskHost=host.querySelector('[data-node-tasks]');taskHost.innerHTML=(taskLinks?.listForNode(node.id)||[]).map(t=>'<div class="skill-list-row"><span>'+esc(t.title)+(t.completed?' · 已完成':'')+'</span><button type="button" data-unlink-task="'+esc(t.id)+'" title="取消关联" aria-label="取消关联 '+esc(t.title)+'">'+icon('close')+'</button></div>').join('');taskHost.querySelectorAll('[data-unlink-task]').forEach(b=>b.onclick=async()=>{try{await taskLinks.unlinkTask(node.id,b.dataset.unlinkTask);drawDetail();}catch(e){errorAt(root,e);}});
 const links=host.querySelector('[data-knowledge-links]');if(knowledge?.renderReferences)knowledge.renderReferences(links,{nodeId:node.id});else links.innerHTML=(node.references||[]).map(r=>`<p>${esc(r.title||r.label||r.documentId)}${r.status==='invalid'?' · 资料已失效':''}</p>`).join('');
 if(focusedAction)host.querySelector(`[data-action="${CSS.escape(focusedAction)}"]`)?.focus({preventScroll:true});
 }
 function linkTaskDialog(node){
  const tasks=(api.getState().tasks||[]).filter(t=>!t.completed),d=openDialog('关联已有任务','<div class="skill-task-options">'+tasks.map(t=>'<div class="skill-list-row"><span>'+esc(t.title)+'</span><button type="button" data-link-task="'+esc(t.id)+'" '+((t.skillNodes||[]).includes(node.id)?'disabled':'')+' title="关联任务" aria-label="关联 '+esc(t.title)+'">'+icon((t.skillNodes||[]).includes(node.id)?'check':'link')+((t.skillNodes||[]).includes(node.id)?'已关联':'关联')+'</button></div>').join('')+(tasks.length?'':'<p>暂无未完成任务</p>')+'</div>');
  d.querySelector('.skill-task-options').insertAdjacentHTML('afterend','<p data-task-link-feedback role="status" aria-live="polite"></p>');
  d.querySelectorAll('[data-link-task]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{const task=await taskLinks.linkTask(node.id,b.dataset.linkTask);b.innerHTML=icon('check')+'已关联';const text='『'+task.title+'』已关联『'+title(node)+'』';d.querySelector('[data-task-link-feedback]').textContent=text;api.toast?.(text);}catch(e){b.disabled=false;errorAt(d,e);}});
 }
 async function openNode(nodeId){
  if(disposed)return;const node=data().nodes.find(n=>n.id===nodeId);if(!node)return;
  if(node.treeId!==data().activeTreeId&&!await perform({type:'tree.select',id:node.treeId}))return;
  if(!visibleSkillNodes(data()).some(n=>n.id===nodeId)&&!await perform({type:'view.update',patch:{currentRouteId:null,currentDomainId:null}}))return;
  selected=nodeId;if(!root)render();drawGraph();drawDetail();cancelAnimationFrame(renderFrame);graph.center(nodeId);root.querySelector('[data-action=close-detail]')?.focus({preventScroll:true});
 }
 function viewTitle(){
  const key=skillViewKey(data()),[kind,...rest]=key.split(':'),keyId=rest.join(':');
  return title(kind==='route'?data().routes.find(x=>x.id===keyId):kind==='domain'?data().domains.find(x=>x.id===keyId):currentTree())||'技能树';
 }
 function drawGraph(){graph?.render(data(),{editing,selectedNodeId:selected,highlightPath});syncLayoutActions();}
 function syncLayoutActions(){
  const undo=root?.querySelector('[data-action=undo-layout]');
  if(undo)undo.disabled=layoutBusy||!layoutUndo||layoutUndo.revision!==snapshot.revision||layoutUndo.key!==skillViewKey(data());
  const arrange=root?.querySelector('[data-action=auto-layout]');if(arrange)arrange.disabled=layoutBusy||!visibleSkillNodes(data()).length;
 }
 async function autoLayout(){
  if(layoutBusy)return;const previous=readSkillLayout(data()).positions,key=skillViewKey(data()),revision=snapshot.revision;
  const positions=layoutSkillGraph(visibleSkillNodes(data()),data().domains).positions;
  layoutBusy=true;syncLayoutActions();root.querySelector('[role=alert]').textContent='';
  try{await dispatch({type:'layout.save',viewKey:key,positions},revision);layoutUndo={positions:previous,key,revision:snapshot.revision};if(selected)graph.center(selected);else locate();root.querySelector('[role=alert]').dataset.kind='success';root.querySelector('[role=alert]').textContent='线路已整理';}
  catch(e){errorAt(root,e);}finally{layoutBusy=false;syncLayoutActions();}
 }
 async function undoLayout(){
  if(layoutBusy||!layoutUndo)return;const prior=layoutUndo;
  layoutBusy=true;syncLayoutActions();
  try{await dispatch({type:'layout.save',viewKey:prior.key,positions:prior.positions},prior.revision);layoutUndo=null;if(selected)graph.center(selected);else locate();root.querySelector('[role=alert]').dataset.kind='success';root.querySelector('[role=alert]').textContent='已恢复整理前布局';}
  catch(e){errorAt(root,e);}finally{layoutBusy=false;syncLayoutActions();}
 }
 async function moveNode(nodeId,position){
  const positions=readSkillLayout(data()).positions;positions[nodeId]=position;
  if(!await perform({type:'layout.save',viewKey:skillViewKey(data()),positions}))drawGraph();
 }
 async function enterView(treeId,domainId=null,routeId=null){
  if(treeId!==data().activeTreeId&&!await perform({type:'tree.select',id:treeId}))return;
  if(!await perform({type:'view.update',patch:{currentDomainId:domainId,currentRouteId:routeId}}))return;
  selected=null;layoutUndo=null;closeDialog();render();
 }
 const miniature=()=>'<svg class="skill-tree-mini" viewBox="0 0 180 80" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M90 12v20M35 52V32h110v20M35 52v18h110V52"/><circle cx="90" cy="12" r="8"/><circle cx="35" cy="52" r="8"/><circle cx="145" cy="52" r="8"/></svg>';
 function templates(){
  const cards=data().trees.filter(t=>!t.archived).map(t=>{
   const ns=data().nodes.filter(n=>n.treeId===t.id&&!n.archived&&!data().domains.find(d=>d.id===n.domainId)?.archived),done=ns.filter(n=>evaluateNode(data(),n.id).progress>=100).length;
   return '<button type="button" class="skill-tree-card" data-tree-enter="'+esc(t.id)+'">'+miniature()+'<strong>'+esc(title(t))+'</strong><small>'+done+' / '+ns.length+' 已完成</small><span>'+(t.id===data().activeTreeId?'当前技能树':'进入树图')+'</span></button>';
  }).join('');
  const d=openDialog('技能树','<div class="skill-gallery-actions">'+button('create-blank','新建空树','plus')+button('course-plans','课程方案','book')+'</div><div class="skill-tree-gallery">'+(cards||'<p>还没有技能树，可新建或选择课程方案。</p>')+'</div>');
  d.classList.add('skill-gallery-dialog');d.querySelector('footer').remove();
  d.querySelector('[data-action=create-blank]').onclick=()=>editEntity('tree');
  d.querySelector('[data-action=course-plans]').onclick=coursePlans;
  d.querySelectorAll('[data-tree-enter]').forEach(b=>b.onclick=()=>enterView(b.dataset.treeEnter));
  d.querySelectorAll('[data-domain-enter]').forEach(b=>b.onclick=()=>enterView(data().activeTreeId,b.dataset.domainEnter));
  d.querySelectorAll('[data-route-enter]').forEach(b=>b.onclick=()=>enterView(data().activeTreeId,null,b.dataset.routeEnter));
 }
 function projectSearch(){
  let targetTree=data().activeTreeId,request=0,projects=[],lastAddedTree=null;const chosen=new Map();
  const d=openDialog('搜索能力与项目',`${field('query','关键词')}<div class="skill-project-actions">${button('search-local','本地能力','search')}${button('search-github','GitHub 项目','search')}</div><label>添加到技能树<select data-project-tree aria-label="GitHub 目标技能树">${data().trees.filter(t=>!t.archived).map(t=>`<option value="${esc(t.id)}" ${t.id===targetTree?'selected':''}>${esc(title(t))}</option>`).join('')}</select></label><div class="skill-project-actions">${button('projects-advisor','交给顾问','sparkles',true)}${button('project-view-tree','查看技能树','tree',!targetTree)}</div><p data-project-feedback role="status" aria-live="polite"></p><div class="skill-project-results" aria-live="polite"></div>`);
  const results=d.querySelector('.skill-project-results'),advisorButton=d.querySelector('[data-action=projects-advisor]');
  const validTarget=()=>{if(!data().trees.some(t=>t.id===targetTree&&!t.archived))throw Error('目标技能树已归档或删除，请重新选择');return targetTree;};
  const existing=p=>data().nodes.find(n=>n.treeId===targetTree&&!n.archived&&n.externalLinks?.some(l=>String(typeof l==='string'?l:l.url).replace(/\/$/,'').toLowerCase()===p.url.toLowerCase()));
  const sync=()=>{advisorButton.disabled=!chosen.size||!advisor?.buildFromProjects||!integrationEnabled(advisor);advisorButton.title=integrationEnabled(advisor)?`交给顾问（${chosen.size}）`:'请启用顾问及插件资料权限';};sync();
  const drawProjects=()=>{results.innerHTML=projects.map((p,i)=>`<article><label><input type="checkbox" data-project-index="${i}" ${chosen.has(p.fullName)?'checked':''}>${esc(p.fullName)}</label><p>${esc(p.description)}</p><div class="skill-project-actions"><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">查看项目</a><button type="button" data-project-add="${i}" ${existing(p)?'disabled':''} title="添加到所选技能树" aria-label="添加 ${esc(p.fullName)}">${icon(existing(p)?'check':'plus')}${existing(p)?'已添加':'添加'}</button></div></article>`).join('')||'<p>没有找到公开项目</p>';results.querySelectorAll('[data-project-index]').forEach(c=>c.onchange=()=>{const p=projects[Number(c.dataset.projectIndex)];if(c.checked)chosen.set(p.fullName,p);else chosen.delete(p.fullName);sync();});results.querySelectorAll('[data-project-add]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{const p=projects[Number(b.dataset.projectAdd)],destination=validTarget();d.querySelector('[data-project-tree]').disabled=true;if(!existing(p))await dispatch(githubProjectNode(p,destination));lastAddedTree=destination;const name=title(data().trees.find(t=>t.id===destination));d.querySelector('[data-project-feedback]').textContent='已添加到『'+name+'』';const view=d.querySelector('[data-action=project-view-tree]');view.title='查看技能树：'+name;view.setAttribute('aria-label','查看技能树：'+name);drawProjects();}catch(e){b.disabled=false;errorAt(d,e);}finally{d.querySelector('[data-project-tree]').disabled=false;}});};
  d.querySelector('[data-project-tree]').onchange=e=>{targetTree=e.target.value;lastAddedTree=null;d.querySelector('[data-project-feedback]').textContent='';const view=d.querySelector('[data-action=project-view-tree]');view.title='查看技能树：'+title(data().trees.find(t=>t.id===targetTree));view.setAttribute('aria-label',view.title);if(projects.length)drawProjects();sync();};
  d.querySelector('[data-action=project-view-tree]').onclick=()=>{try{const destination=lastAddedTree||validTarget();if(!data().trees.some(t=>t.id===destination&&!t.archived))throw Error('技能树已归档或删除，请重新选择');enterView(destination);}catch(e){errorAt(d,e);}};
  d.querySelector('[data-action=search-local]').onclick=()=>{request++;projects=[];results.innerHTML=searchLocalSkillNodes(data(),d.querySelector('[name=query]').value).map(n=>`<article><button type="button" data-local-node="${esc(n.id)}">${icon('book')}${esc(title(n))}</button><small>${esc(title(data().trees.find(t=>t.id===n.treeId)))}</small></article>`).join('')||'<p>没有匹配能力</p>';results.querySelectorAll('[data-local-node]').forEach(b=>b.onclick=async()=>{closeDialog();await openNode(b.dataset.localNode);});};
  d.querySelector('[data-action=search-github]').onclick=async()=>{const serial=++request;results.textContent='搜索中…';try{const found=await searchGitHubProjects(d.querySelector('[name=query]').value);if(serial!==request||!d.isConnected)return;projects=found;drawProjects();}catch(e){if(serial===request&&d.isConnected){results.textContent='';errorAt(d,e);}}};
  advisorButton.onclick=async()=>{try{requireIntegration(advisor);validTarget();await advisor.buildFromProjects({projects:[...chosen.values()],treeId:targetTree});closeDialog();}catch(e){errorAt(d,e);}};
  d.querySelector('form').onsubmit=e=>{e.preventDefault();d.querySelector('[data-action=search-local]').click();};
 }
 function locate(){const d=data(),visible=visibleSkillNodes(d),recent=visible.find(n=>n.id===d.viewState.lastLearnedNodeId),route=d.routes.find(r=>r.id===d.viewState.currentRouteId&&!r.archived),fallback=route?.nodeIds.find(id=>visible.some(n=>n.id===id));if(recent||fallback)graph?.center(recent?.id||fallback);else if(visible.length>24)graph?.center((visible.find(n=>evaluateNode(d,n.id).canLearn)||visible[0]).id);else graph?.fit();}
 function ensureStyles(){if(!document.querySelector('#skill-tree-styles')){const s=document.createElement('style');s.id='skill-tree-styles';s.textContent=skillTreeStyles;document.head.append(s);}}
 function render(){
 if(disposed)return;const host=document.querySelector('#page-tree');if(!host)return;
 const navigation=projectSkillNavigation(data()),optional=navigation.groupedRoutes.find(r=>r.routeId===data().viewState.currentRouteId);
 if(optional){if(navigationPending!==optional.routeId){navigationPending=optional.routeId;dispatch({type:'view.update',patch:{currentRouteId:null,currentDomainId:optional.domainId}}).then(()=>render()).catch(e=>{errorAt(root,e);api.toast?.(message(e));}).finally(()=>navigationPending=null);}return;}
 if(selected&&!visibleSkillNodes(data()).some(n=>n.id===selected))selected=null;
 const previousFocus=root?.contains(document.activeElement)?{nodeId:document.activeElement.dataset.skillNode,action:document.activeElement.dataset.action,detail:!!document.activeElement.closest('.skill-detail')}:null;
 const previousViewport=graph?.getViewport();cancelAnimationFrame(renderFrame);
 ensureStyles();
 graph?.destroy();host.innerHTML=`<section class="skill-workspace"><div class="skill-toolbar">${button('templates','技能树','tree')}<h2>${esc(viewTitle())}</h2>${button('share-tree','分享当前技能树','share',!data().activeTreeId)}${button('path','目标路径','target')}${button('edit-mode',editing?'完成编排':'编排','edit')}${button('auto-layout','自动整理','arrange',!visibleSkillNodes(data()).length)}${button('undo-layout','撤销整理','undo',true)}${editing?button('manage','管理','settings'):''}</div><div class="skill-subbar"><span>实心：完成　进度环：学习中　虚线：未解锁</span><div class="skill-actions"><select aria-label="定位能力" data-node-picker><option value="">定位能力</option>${nodes().map(n=>`<option value="${esc(n.id)}">${esc(title(n))}</option>`).join('')}</select><label class="skill-filter-field"><span>按路线</span><select aria-label="按路线" data-route-picker><option value="">全部能力</option>${navigation.routes.map(r=>`<option value="${esc(r.id)}" ${r.id===data().viewState.currentRouteId?'selected':''}>${esc(title(r))}</option>`).join('')}</select></label></div></div><p class="skill-status" role="alert" aria-live="polite"></p><div class="skill-body"><div class="skill-graph" data-current-node="" role="region" aria-label="技能图，拖动空白平移，滚轮缩放"></div><aside class="skill-detail" aria-label="能力详情" hidden></aside><div class="skill-view-tools">${button('current','回到当前学习','target')}${button('zoom-in','放大','zoomIn')}${button('zoom-out','缩小','zoomOut')}${button('fit','适应全图','fit')}</div></div>${!data().activeTreeId?`<div class="skill-empty">${button('new-tree','新建技能树','plus')}</div>`:''}</section>`;
 root=host.querySelector('.skill-workspace');graph=createSkillTreeGraph(root.querySelector('.skill-graph'),{onSelect:openNode,onMove:moveNode,onConnect:(from,to)=>{const n=data().nodes.find(n=>n.id===to);perform({type:'node.update',id:to,patch:{prerequisites:[...(n.prerequisites||[]).filter(x=>x.nodeId!==from),{nodeId:from,threshold:100}]}});},onViewport:()=>{},onDomain:domainId=>enterView(data().activeTreeId,domainId)});
 const actions={'share-tree':()=>openShareDialog(textShare('skill-tree',title(currentTree())||'技能树','当前技能树的能力名称与阶段进度',nodes().map(n=>{const e=evaluateNode(data(),n.id);return title(n)+' · '+Math.round(e.progress)+'%';}).join('\n'))),'current':locate,'zoom-in':()=>graph.zoom(1.2),'zoom-out':()=>graph.zoom(1/1.2),'fit':()=>graph.fit(),'path':()=>{highlightPath=!highlightPath;root.querySelector('[data-action=path]').setAttribute('aria-pressed',String(highlightPath));drawGraph();},'edit-mode':async()=>{const next=!editing;if(await perform({type:'view.update',patch:{editMode:next}})){editing=next;render();}},'auto-layout':autoLayout,'undo-layout':undoLayout,'manage':manage,'templates':templates,'new-tree':()=>editEntity('tree')};
 root.querySelector('.skill-toolbar').insertAdjacentHTML('beforeend',button('project-search','搜索','search'));actions['project-search']=projectSearch;
 for(const[action,fn]of Object.entries(actions))root.querySelector(`[data-action="${action}"]`)?.addEventListener('click',fn);
 root.querySelector('[data-node-picker]').onchange=async e=>{if(!e.target.value)return;const nodeId=e.target.value;if(!visibleSkillNodes(data()).some(n=>n.id===nodeId))await enterView(data().activeTreeId);openNode(nodeId);};
 root.querySelector('[data-route-picker]').closest('label').insertAdjacentHTML('beforebegin','<label class="skill-filter-field"><span>按主题</span><select aria-label="按主题" data-domain-picker><option value="">全部主题</option>'+navigation.topics.map(g=>'<option value="'+esc(g.id)+'" '+(g.id===data().viewState.currentDomainId?'selected':'')+'>'+esc(title(g))+(g.optionalRouteIds.length?' · 按需选学':'')+'</option>').join('')+'</select></label>');
 root.querySelector('[data-domain-picker]').onchange=e=>enterView(data().activeTreeId,e.target.value||null);
 root.querySelector('[data-route-picker]').onchange=e=>enterView(data().activeTreeId,null,e.target.value||null);
 drawGraph();drawDetail();syncHeight();root.querySelector('[data-action=path]')?.setAttribute('aria-pressed',String(highlightPath));renderFrame=requestAnimationFrame(()=>{if(disposed||!root?.isConnected)return;syncHeight();if(!graph.restoreViewport(previousViewport)){if(selected)graph.center(selected);else locate();}});
 if(previousFocus?.nodeId)root.querySelector(`[data-skill-node="${CSS.escape(previousFocus.nodeId)}"]`)?.focus({preventScroll:true});
 else if(previousFocus?.action)(previousFocus.detail?root.querySelector('.skill-detail'):root)?.querySelector(`[data-action="${CSS.escape(previousFocus.action)}"]`)?.focus({preventScroll:true});
 }
 function renderSettings(host){
  ensureStyles();settingsCleanup?.();
  host.innerHTML=`<section class="skill-settings"><section class="skill-settings-trees"><h3>技能树管理</h3><div data-settings-tree-list></div>${button('settings-create-tree','新建技能树','plus')}</section><form><h3>成长参数</h3><label class="skill-setting-row"><span><strong>每 SP 等效分钟</strong><small>投入 1 SP 可抵扣的阶段时间</small></span><input name="minutesPerSP" type="number" min="0.01" step="any" value="${data().settings.minutesPerSP}"></label><label class="skill-setting-row"><span><strong>阶段 SP 上限</strong><small>SP 最多占阶段目标的百分比</small></span><span class="skill-setting-unit"><input name="spCapPercent" type="number" min="0.01" max="100" step="any" value="${data().settings.spCapPercent}">%</span></label>${button('save-settings','保存','save')}<p role="alert" aria-live="polite"></p></form><details class="skill-growth-help"><summary>技能树说明</summary>${growthGuide()}<h4>SP 折算与阶段上限</h4><div data-growth-example></div><p>投入按当前参数结算；已记入的学习时间与 SP 等效时间保留。里程碑每阶段只奖励一次。</p></details><div data-module-permissions="skill-tree"></div></section>`;
  const treeHost=host.querySelector('[data-settings-tree-list]');
  const settingsRun=async command=>{try{await dispatch(command);}catch(e){errorAt(host,e);}};
  const drawTrees=()=>{treeHost.innerHTML='<label class="skill-setting-row"><span><strong>当前技能树</strong><small>切换后用于技能图与新建能力</small></span><select data-settings-tree aria-label="当前技能树">'+data().trees.filter(t=>!t.archived).map(t=>'<option value="'+esc(t.id)+'" '+(t.id===data().activeTreeId?'selected':'')+'>'+esc(title(t))+'</option>').join('')+'</select></label>'+data().trees.map(t=>'<div class="skill-list-row"><span>'+esc(title(t))+(t.archived?' · 已归档':t.id===data().activeTreeId?' · 当前':'')+'</span><div class="skill-actions">'+(t.archived?'<button type="button" data-settings-restore="'+esc(t.id)+'" title="恢复" aria-label="恢复 '+esc(title(t))+'">'+icon('restore')+'</button>':'<button type="button" data-settings-rename="'+esc(t.id)+'" title="重命名" aria-label="重命名 '+esc(title(t))+'">'+icon('edit')+'</button><button type="button" data-settings-archive="'+esc(t.id)+'" title="归档" aria-label="归档 '+esc(title(t))+'">'+icon('archive')+'</button>')+'</div></div>').join('');treeHost.querySelector('[data-settings-tree]').onchange=e=>settingsRun({type:'tree.select',id:e.target.value});treeHost.querySelectorAll('[data-settings-rename]').forEach(b=>b.onclick=()=>editEntity('tree',data().trees.find(t=>t.id===b.dataset.settingsRename)));treeHost.querySelectorAll('[data-settings-archive]').forEach(b=>b.onclick=()=>archive('tree',data().trees.find(t=>t.id===b.dataset.settingsArchive)));treeHost.querySelectorAll('[data-settings-restore]').forEach(b=>b.onclick=()=>settingsRun({type:'tree.restore',id:b.dataset.settingsRestore}));};drawTrees();host.querySelector('[data-action=settings-create-tree]').onclick=()=>editEntity('tree');
  const example=()=>{const s=data().settings,cap=600*s.spCapPercent/100,sp=Math.floor((cap+1e-8)/s.minutesPerSP),width=s.spCapPercent*5;host.querySelector('[data-growth-example]').innerHTML='<p>阶段目标 600 分钟 · 1 SP = <strong>'+s.minutesPerSP+'</strong> 分钟</p><svg class="skill-sp-diagram" preserveAspectRatio="none" viewBox="0 0 504 36" role="img" aria-label="SP 上限 '+s.spCapPercent+'%，其余投入至少 '+Number((100-s.spCapPercent).toFixed(2))+'%"><rect x="2" y="3" width="500" height="30" rx="6" class="skill-sp-remaining"/><rect x="2" y="3" width="'+width+'" height="30" rx="6" class="skill-sp-cap"/><path d="M'+(2+width)+' 0v36" class="skill-sp-limit"/></svg><div class="skill-sp-legend"><span>SP 最多 <strong>'+s.spCapPercent+'%（'+Number(cap.toFixed(2))+' 分钟）</strong></span><span>其他投入至少 '+Number((100-s.spCapPercent).toFixed(2))+'%</span></div><p>当前最多投入 <strong>'+sp+' SP</strong>，折合 '+Number((sp*s.minutesPerSP).toFixed(2))+' 分钟。</p>';};example();
  let revision=snapshot.revision;
  const form=host.querySelector('form');let initial=new FormData(form);
  const settingsPatch=f=>Object.fromEntries(['minutesPerSP','spCapPercent'].filter(k=>fieldChanged(initial,f,[k])).map(k=>[k,Number(f.get(k))]));
  const labels={minutesPerSP:'每 SP 等效分钟',spCapPercent:'阶段 SP 上限（%）'};
  const recovery=conflictRecovery(form,{getRevision:()=>revision,setRevision:r=>revision=r,describe:latest=>{
   const patch=settingsPatch(new FormData(form));return '<ul>'+Object.entries(patch).map(([k,value])=>'<li>'+esc(labels[k])+'：最新「'+esc(latest.data.settings[k])+'」；草稿「'+esc(value)+'」</li>').join('')+'</ul>';
  }});
  const save=async e=>{e.preventDefault();try{const f=new FormData(form);await dispatch({type:'settings.update',patch:settingsPatch(f)},revision);revision=snapshot.revision;for(const key of ['minutesPerSP','spCapPercent'])form.elements.namedItem(key).value=snapshot.data.settings[key];initial=new FormData(form);form.querySelector('[role=alert]').textContent='已保存';}catch(e){errorAt(form,e);if(service.readSnapshot().revision!==revision)recovery.show();}};
  form.onsubmit=save;form.querySelector('[data-action=save-settings]').onclick=save;
  settingsCleanup=service.subscribe(()=>{if(host.isConnected){drawTrees();example();}});
 }
 const structureSignature=d=>JSON.stringify([d.activeTreeId,skillViewKey(d),...['trees','domains','nodes','routes'].map(k=>d[k].map(x=>[x.id,x.archived,title(x)]))]);
 const integrationUnsubscribers=[knowledge,advisor,taskLinks].map(a=>a?.subscribe?.(()=>drawDetail())).filter(x=>typeof x==='function');
 const unsubscribe=service.subscribe(next=>{const changed=structureSignature(snapshot.data)!==structureSignature(next.data);snapshot=next;if(root?.isConnected&&changed){render();return;}if(root?.isConnected){drawGraph();drawDetail();const heading=root.querySelector('h2');if(heading)heading.textContent=viewTitle();}});
 return {render,openNode,renderSettings,destroy(){disposed=true;window.removeEventListener('resize',syncHeight);cancelAnimationFrame(renderFrame);unsubscribe();integrationUnsubscribers.forEach(fn=>fn());settingsCleanup?.();closeDialog();clearClosingDialogs();graph?.destroy();root?.remove();root=null;}};
}
