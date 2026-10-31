import {phaseSummary,phaseImpact} from './skill-tree-projections.mjs';
import {experienceIcon as baseIcon,escapeExperience as esc} from './experience-ui.mjs';
import {evaluateNode,mutateSkillTreeState} from './skill-tree-domain.mjs';
import {BUILTIN_SKILL_TREE_TEMPLATES} from './skill-tree-templates.mjs';
import {createSkillTreeGraph} from './skill-tree-graph.mjs';
import {skillTreeStyles} from './skill-tree-styles.mjs';
const icon=name=>{const shapes={zoomIn:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M6 10h8M10 6v8"/>',zoomOut:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M6 10h8"/>',fit:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/><rect x="7" y="7" width="10" height="10" rx="1"/>'};return shapes[name]?'<svg class="experience-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">'+shapes[name]+'</svg>':baseIcon(name);};
const title=row=>row?.title||row?.name||'';
const id=()=>globalThis.crypto.randomUUID();
const button=(action,label,shape='plus',disabled=false)=>`<button type="button" data-action="${action}" title="${esc(label)}" aria-label="${esc(label)}" ${disabled?'disabled':''}>${icon(shape)}<span>${esc(label)}</span></button>`;
const field=(name,label,value='',type='text')=>`<label>${esc(label)}<input name="${esc(name)}" type="${type}" value="${esc(value)}" ${type==='number'?'step="any"':''}></label>`;
const safeLink=value=>{try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)?u.href:null;}catch{return null;}};
const message=error=>/^[\u3400-\u9fff]/.test(error?.message||'')?error.message:'操作未能保存，请保留内容后重试';

/** Host callbacks are documented in task-2-report.md. No secondary business store. */
export function initializeSkillTreeUI(api,{service,onStartLearning,onRecordLearning,knowledge,advisor}={}) {
 if(!service)throw new Error('缺少技能服务');
 let snapshot=service.readSnapshot(),root,graph,editing=!!snapshot.data?.viewState.editMode,selected,dialog,formRevision,disposed=false;
 let settingsCleanup;
 const data=()=>snapshot.data;
 const integrationEnabled=adapter=>!!adapter&&(!adapter.isEnabled||adapter.isEnabled());
 const requireIntegration=adapter=>{if(!integrationEnabled(adapter))throw new Error(adapter?.disabledReason?.()||'请先启用相应插件并授权');};
 const currentTree=()=>data().trees.find(t=>t.id===data().activeTreeId);
 const nodes=()=>data().nodes.filter(n=>n.treeId===data().activeTreeId&&!n.archived&&!data().domains.find(d=>d.id===n.domainId)?.archived);
 const errorAt=(host,error)=>{const el=host?.querySelector('[role=alert]');if(el)el.textContent=message(error);};
 const dispatch=(command,revision=snapshot.revision)=>service.dispatch(command,revision,'user');
 const perform=async(command,revision=snapshot.revision)=>{try{await dispatch(command,revision);return true;}catch(e){errorAt(dialog||root,e);return false;}};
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
  const current=latest.data[key].find(x=>x.id===row?.id);if(row&&!current)throw new Error('对象已失效，请保留草稿后重新选择');
  const names=[...new Set([...initial.keys(),...form.keys()])].filter(name=>fieldChanged(initial,form,[name]));
  const labels={title:'名称',notes:'笔记',goal:'阶段目标',domainId:'领域',x:'横坐标',y:'纵坐标',waive:'豁免前置',externalLinks:'外部链接'};
  const value=name=>{if(name==='goal')return kind==='node'?evaluateNode(latest.data,row.id).phase.goal:'';
   if(name==='x'||name==='y')return current?.position?.[name]??'';
   if(name==='waive')return current?.waivePrerequisites?'on':'';
   if(name==='externalLinks')return (current?.externalLinks||[]).map(x=>x.url).join('\n');
   if(name.startsWith('pre-'))return current?.prerequisites?.some(p=>p.nodeId===name.slice(4))?'on':'';
   if(name.startsWith('threshold-'))return current?.prerequisites?.find(p=>p.nodeId===name.slice(10))?.threshold??100;
   if(name.startsWith('order-')){const at=current?.nodeIds?.indexOf(name.slice(6))??-1;return at<0?'':at+1;}
   return current?.[name]??'';};
  const grouped=[];
  const nodeName=id=>title(latest.data.nodes.find(n=>n.id===id))||id;
  const rulesText=rules=>rules.map(p=>nodeName(p.nodeId)+' '+(p.threshold??100)+'%').join('、')||'无';
  if(names.some(n=>n==='x'||n==='y'))grouped.push(['位置',`${current?.position?.x??0}, ${current?.position?.y??0}`,`${form.get('x')}, ${form.get('y')}`]);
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
 function closeDialog(){dialog?.close();dialog?.remove();dialog=null;}
 function openDialog(heading,body,{save,onSave,after,describeLatest,expectedRevision=snapshot.revision}={}){
 closeDialog();formRevision=expectedRevision;let capturedRevision=formRevision;
 dialog=document.createElement('dialog');dialog.className='skill-dialog';dialog.innerHTML=`<form><header><h3>${esc(heading)}</h3>${button('close-dialog','关闭','close')}</header>${body}<p role="alert" aria-live="polite"></p><footer>${button('cancel-form','取消','close')}${save?button('save-form',save,'save'):''}</footer></form>`;
 document.body.append(dialog);const target=dialog;const initialFields=new FormData(target.querySelector('form'));
 const describe=describeLatest||((_,latest)=>'<p>'+esc(`最新余额 ${latest.sp} SP；倍率 ${latest.data.settings.minutesPerSP} 分钟；上限 ${latest.data.settings.spCapPercent}%。重新提交将按最新数据校验。`)+'</p>');
 const recovery=save?conflictRecovery(target,{getRevision:()=>capturedRevision,setRevision:r=>capturedRevision=r,describe:latest=>describe(new FormData(target.querySelector('form')),latest,initialFields)}):null;
 const cancel=()=>closeDialog();target.querySelector('[data-action=close-dialog]').onclick=cancel;target.querySelector('[data-action=cancel-form]').onclick=cancel;
 target.querySelector('form').onsubmit=e=>{e.preventDefault();submit();};
 async function submit(){const saveButton=target.querySelector('[data-action=save-form]');if(saveButton?.disabled)return;try{if(saveButton)saveButton.disabled=true;target.querySelector('[role=alert]').textContent='';await onSave?.(new FormData(target.querySelector('form')),capturedRevision,target,initialFields);if(dialog===target)closeDialog();}catch(e){errorAt(target,e);if(service.readSnapshot().revision!==capturedRevision)recovery?.show();}finally{if(saveButton)saveButton.disabled=false;}}
 target.querySelector('[data-action=save-form]')?.addEventListener('click',submit);
 target.addEventListener('cancel',()=>{dialog=null;target.remove();});target.showModal();after?.(target);return target;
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
 const availableDomains=data().domains.filter(d=>d.treeId===(row?.treeId||data().activeTreeId)&&(!d.archived||d.id===row?.domainId));
 const body=field('title','名称',title(row))+(isNode?`<label>领域<select name="domainId"><option value="">未分组</option>${availableDomains.map(d=>`<option value="${esc(d.id)}" ${d.id===row?.domainId?'selected':''}>${esc(title(d)+(d.archived?'（已归档）':''))}</option>`).join('')}</select></label><label>阶段目标<textarea name="goal">${esc(phase?.goal||'')}</textarea></label>${!row?field('targetMinutes','预计投入（分钟，0为草稿）',600,'number'):''}<label>笔记<textarea name="notes">${esc(row?.notes||'')}</textarea></label><label>外部链接（每行一个 http / https 地址）<textarea name="externalLinks">${esc((row?.externalLinks||[]).map(x=>typeof x==='string'?x:x.url).join('\n'))}</textarea></label>${prerequisites(row)}<label><input name="waive" type="checkbox" ${row?.waivePrerequisites?'checked':''}>豁免前置</label>`:'')+((isNode||isDomain)?`<details ${isDomain?'open':''}><summary>位置</summary><div class="skill-coordinates">${field('x','横坐标',row?.position?.x??(80+(nodes().length%4)*260),'number')}${field('y','纵坐标',row?.position?.y??(80+Math.floor(nodes().length/4)*150),'number')}</div><small>编辑图中也可拖动；聚焦节点后按方向键移动。</small></details>`:'')+(isRoute?`<fieldset><legend>能力顺序（空白表示不加入）</legend>${nodeOptions(undefined,row?.treeId).map(n=>field('order-'+n.id,optionTitle(n),row?.nodeIds?.includes(n.id)?row.nodeIds.indexOf(n.id)+1:'','number')).join('')}</fieldset>`:'');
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
 function templates(){const d=openDialog('模板',`<p class="skill-muted">仅复制结构、目标和布局。</p>${[...BUILTIN_SKILL_TREE_TEMPLATES,...data().templates].map(t=>`<div class="skill-list-row"><span>${esc(t.title)} · ${t.nodes.length} 个能力</span><button type="button" data-template="${esc(t.id)}">${icon('plus')}${data().activeTreeId?'加入现有树':'创建技能树'}</button></div>`).join('')}${data().activeTreeId?button('save-template','保存个人模板','save'):''}`);
 d.querySelectorAll('[data-template]').forEach(b=>b.onclick=async()=>{if(await perform({type:'template.apply',templateId:b.dataset.template,mode:data().activeTreeId?'append':'new'}))closeDialog();});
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
<h3>${esc(title(node))}</h3><p>${esc(e.phase.goal||'尚未填写阶段说明')}</p><progress value="${e.progress}" max="100" aria-label="阶段进度"></progress><p>${e.phase.targetMinutes?Math.round(e.progress)+'%':'待设目标'} · ${e.canLearn?'可以学习':'前置未满足'}</p>${button('start-learning','开始学习','play',!e.canLearn||!onStartLearning)}<div class="skill-actions">${button('manual-study','补录','clock',!e.canLearn||!onRecordLearning)}${button('sp','投入 SP','sparkles',!e.canLearn||!e.phase.targetMinutes)}</div>${!onRecordLearning?'<small>补录等待学习记录服务连接</small>':''}
<details ${e.missingPrerequisites.length?'open':''}><summary>前置能力</summary>${(node.prerequisites||[]).map(p=>`<div class="skill-list-row"><button type="button" data-prerequisite="${esc(p.nodeId)}">${esc(title(data().nodes.find(n=>n.id===p.nodeId))||'失效能力')}</button><span>${p.threshold??100}%${e.missingPrerequisites.some(x=>x.nodeId===p.nodeId)?' · 待补足':''}</span></div>`).join('')||'<p>无前置</p>'}${node.waivePrerequisites?'<p>已豁免前置</p>':''}</details>

<details><summary>投入与阶段</summary><p>预计 ${(e.phase.targetMinutes/60).toFixed(1)} 小时<br>真实 ${(e.actualMinutes/60).toFixed(1)} 小时<br>SP 等效 ${(e.spMinutes/60).toFixed(1)} 小时<br>已确认校准 ${(e.calibrationMinutes/60).toFixed(1)} 小时</p>${button('target','修改投入目标','edit')}${e.progress>=100?button('next-phase','开启下一阶段','plus'):''}</details>

<details><summary>笔记与资料</summary><p>${esc(node.notes||'暂无笔记')}</p>${(node.externalLinks||[]).map(x=>{const u=safeLink(typeof x==='string'?x:x.url);return u?`<p><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(typeof x==='string'?x:x.title||x.url)}</a></p>`:'<p>链接地址不可用</p>';}).join('')}<div data-knowledge-links></div>${button('knowledge-select','选择已有资料','book',!knowledge?.selectExisting||!integrationEnabled(knowledge))}${button('knowledge-create','新建资料并关联','plus',!knowledge?.createAndLink||!integrationEnabled(knowledge))}${!integrationEnabled(knowledge)?'<small>'+esc(knowledge?.disabledReason?.()||'知识库未启用')+'</small>':''}</details>

<details><summary>历史</summary>${renderPhaseHistory(node)}</details>

<details><summary>顾问</summary>${button('advisor-assess','提交成果','shield',!advisor?.assess||!integrationEnabled(advisor))}${button('advisor-build','协助规划','sparkles',!advisor?.build||!integrationEnabled(advisor))}${!integrationEnabled(advisor)?'<small>'+esc(advisor?.disabledReason?.()||'顾问未启用')+'</small>':''}</details>${editing?button('archive-node','归档能力','trash'):''}`;
 const actions={'close-detail':()=>{const returnId=selected;selected=null;drawDetail();root.querySelector(`[data-skill-node="${CSS.escape(returnId)}"]`)?.focus({preventScroll:true});},'edit-node':()=>editEntity('node',node),'archive-node':()=>archive('node',node),'start-learning':()=>Promise.resolve(onStartLearning(node.id)).catch(e=>errorAt(root,e)),'manual-study':()=>manualStudy(node),'sp':()=>spDialog(node),'target':()=>targetDialog(node),'next-phase':()=>targetDialog(node,true),'knowledge-select':()=>knowledgeAction('selectExisting',node),'knowledge-create':()=>knowledgeAction('createAndLink',node),'advisor-assess':()=>{requireIntegration(advisor);return advisor.assess({nodeId:node.id,host:host.querySelector('[data-advisor-surface]')||host});},'advisor-build':()=>{requireIntegration(advisor);return advisor.build({nodeId:node.id,treeId:node.treeId});}};
 for(const [action,fn]of Object.entries(actions))host.querySelector(`[data-action="${action}"]`)?.addEventListener('click',()=>Promise.resolve().then(fn).catch(e=>errorAt(root,e)));
 host.querySelectorAll('[data-prerequisite]').forEach(b=>b.onclick=()=>openNode(b.dataset.prerequisite));
 const links=host.querySelector('[data-knowledge-links]');if(knowledge?.renderReferences)knowledge.renderReferences(links,{nodeId:node.id});else links.innerHTML=(node.references||[]).map(r=>`<p>${esc(r.title||r.label||r.documentId)}${r.status==='invalid'?' · 资料已失效':''}</p>`).join('');
 if(focusedAction)host.querySelector(`[data-action="${CSS.escape(focusedAction)}"]`)?.focus({preventScroll:true});
 }
 function openNode(nodeId){if(disposed)return;selected=nodeId;if(!root)render();drawGraph();drawDetail();graph.center(nodeId);root.querySelector('[data-action=close-detail]')?.focus({preventScroll:true});}
 function drawGraph(){graph?.render(data(),{editing,selectedNodeId:selected});}
 function locate(){const d=data(),recent=nodes().find(n=>n.id===d.viewState.lastLearnedNodeId),route=d.routes.find(r=>r.id===d.viewState.currentRouteId&&!r.archived),fallback=route?.nodeIds.find(id=>nodes().some(n=>n.id===id));graph?.center(recent?.id||fallback);}
 function ensureStyles(){if(!document.querySelector('#skill-tree-styles')){const s=document.createElement('style');s.id='skill-tree-styles';s.textContent=skillTreeStyles;document.head.append(s);}}
 function render(){
 if(disposed)return;const host=document.querySelector('#page-tree');if(!host)return;
 const previousFocus=root?.contains(document.activeElement)?{nodeId:document.activeElement.dataset.skillNode,action:document.activeElement.dataset.action,detail:!!document.activeElement.closest('.skill-detail')}:null;
 ensureStyles();
 graph?.destroy();host.innerHTML=`<section class="skill-workspace"><div class="skill-toolbar"><h2>${esc(title(currentTree())||'技能树')}</h2>${button('current','回到当前学习','target')}${button('zoom-in','放大','zoomIn')}${button('zoom-out','缩小','zoomOut')}${button('fit','适应全图','fit')}${button('edit-mode',editing?'完成编辑':'编辑图','edit')}${button('templates','模板','copy')}${editing?button('manage','管理','settings'):''}<select aria-label="定位能力" data-node-picker><option value="">定位能力</option>${nodes().map(n=>`<option value="${esc(n.id)}">${esc(title(n))}</option>`).join('')}</select><select aria-label="当前路线" data-route-picker><option value="">全部能力</option>${data().routes.filter(r=>r.treeId===data().activeTreeId&&!r.archived).map(r=>`<option value="${esc(r.id)}" ${r.id===data().viewState.currentRouteId?'selected':''}>${esc(title(r))}</option>`).join('')}</select></div><p class="skill-status" role="alert" aria-live="polite"></p><div class="skill-body"><div class="skill-graph" data-current-node="" role="region" aria-label="技能图，拖动空白平移，滚轮缩放"></div><aside class="skill-detail" aria-label="能力详情" hidden></aside></div>${!data().activeTreeId?`<div class="skill-empty">${button('new-tree','新建技能树','plus')}</div>`:''}</section>`;
 root=host.querySelector('.skill-workspace');graph=createSkillTreeGraph(root.querySelector('.skill-graph'),{onSelect:openNode,onMove:(nodeId,position)=>perform({type:'node.update',id:nodeId,patch:{position}}),onConnect:(from,to)=>{const n=data().nodes.find(n=>n.id===to);perform({type:'node.update',id:to,patch:{prerequisites:[...(n.prerequisites||[]).filter(x=>x.nodeId!==from),{nodeId:from,threshold:100}]}});},onViewport:()=>{}});
 const actions={'current':locate,'zoom-in':()=>graph.zoom(1.2),'zoom-out':()=>graph.zoom(1/1.2),'fit':()=>graph.fit(),'edit-mode':async()=>{editing=!editing;await perform({type:'view.update',patch:{editMode:editing}});render();},'manage':manage,'templates':templates,'new-tree':()=>editEntity('tree')};
 for(const[action,fn]of Object.entries(actions))root.querySelector(`[data-action="${action}"]`)?.addEventListener('click',fn);
 root.querySelector('[data-node-picker]').onchange=e=>{if(e.target.value)openNode(e.target.value);};root.querySelector('[data-route-picker]').onchange=async e=>{if(await perform({type:'view.update',patch:{currentRouteId:e.target.value||null}}))locate();};drawGraph();drawDetail();requestAnimationFrame(locate);
 if(previousFocus?.nodeId)root.querySelector(`[data-skill-node="${CSS.escape(previousFocus.nodeId)}"]`)?.focus({preventScroll:true});
 else if(previousFocus?.action)(previousFocus.detail?root.querySelector('.skill-detail'):root)?.querySelector(`[data-action="${CSS.escape(previousFocus.action)}"]`)?.focus({preventScroll:true});
 }
 function renderSettings(host){
  ensureStyles();settingsCleanup?.();
  host.innerHTML=`<section class="skill-settings"><form><h3>技能成长</h3>${field('minutesPerSP','每 SP 等效分钟',data().settings.minutesPerSP,'number')}${field('spCapPercent','阶段 SP 上限（%）',data().settings.spCapPercent,'number')}${button('save-settings','保存','save')}<p role="alert" aria-live="polite"></p></form><div data-advisor-permissions></div></section>`;
  let revision=snapshot.revision;
  const form=host.querySelector('form');let initial=new FormData(form);
  const settingsPatch=f=>Object.fromEntries(['minutesPerSP','spCapPercent'].filter(k=>fieldChanged(initial,f,[k])).map(k=>[k,Number(f.get(k))]));
  const labels={minutesPerSP:'每 SP 等效分钟',spCapPercent:'阶段 SP 上限（%）'};
  const recovery=conflictRecovery(form,{getRevision:()=>revision,setRevision:r=>revision=r,describe:latest=>{
   const patch=settingsPatch(new FormData(form));return '<ul>'+Object.entries(patch).map(([k,value])=>'<li>'+esc(labels[k])+'：最新「'+esc(latest.data.settings[k])+'」；草稿「'+esc(value)+'」</li>').join('')+'</ul>';
  }});
  const save=async e=>{e.preventDefault();try{const f=new FormData(form);await dispatch({type:'settings.update',patch:settingsPatch(f)},revision);revision=snapshot.revision;for(const key of ['minutesPerSP','spCapPercent'])form.elements.namedItem(key).value=snapshot.data.settings[key];initial=new FormData(form);form.querySelector('[role=alert]').textContent='已保存';}catch(e){errorAt(form,e);if(service.readSnapshot().revision!==revision)recovery.show();}};
  form.onsubmit=save;form.querySelector('[data-action=save-settings]').onclick=save;
  settingsCleanup=advisor?.renderPermissions?.(host.querySelector('[data-advisor-permissions]'));
 }
 const structureSignature=d=>JSON.stringify([d.activeTreeId,...['trees','domains','nodes','routes'].map(k=>d[k].map(x=>[x.id,x.archived,title(x)]))]);
 const integrationUnsubscribers=[knowledge,advisor].map(a=>a?.subscribe?.(()=>drawDetail())).filter(x=>typeof x==='function');
 const unsubscribe=service.subscribe(next=>{const changed=structureSignature(snapshot.data)!==structureSignature(next.data);snapshot=next;if(root?.isConnected&&changed){render();return;}if(root?.isConnected){drawGraph();drawDetail();const heading=root.querySelector('h2');if(heading)heading.textContent=title(currentTree())||'技能树';}});
 return {render,openNode,renderSettings,destroy(){disposed=true;unsubscribe();integrationUnsubscribers.forEach(fn=>fn());settingsCleanup?.();closeDialog();graph?.destroy();root?.remove();root=null;}};
}
