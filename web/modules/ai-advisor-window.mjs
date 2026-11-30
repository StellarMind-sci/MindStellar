import { showKnowledgePicker } from './knowledge-picker.mjs';
import { renderAdvisorMarkdown } from './ai-advisor-markdown.mjs';
import { advisorWindowStyles } from './ai-advisor-window-styles.mjs';
import { advisorIcon, readAdvisorFile, advisorUsageView } from './ai-advisor-ui.mjs';
import {createAdvisorProposalCard,advisorCardStyles} from './ai-advisor-cards.mjs';
import {validateAttachmentBatch,readAdvisorAttachment,getAttachmentBlob,deleteAdvisorAttachment} from './ai-advisor-attachments.mjs';
import { advisorError, userFacingError } from './ai-advisor-errors.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
const finite = (value, fallback) => typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));
const docks = ['none', 'left', 'right', 'bottom'];

/** UI-only adapter. getData/updateData refer to state.aiAdvisor, never the whole business state. */
export function initializeAdvisorWindow(api, options = {}) {
  const embedded=!!options.embeddedHost;
  let pageHost, pageMode=false;
  let installed = false, disposed = false, root, launcher, panel, body, composer, input, status, messages, referencesView, proposalsView, draftsView, popover, modelButton, modeButton, dockPreview;
  let references = [], cleanup = [], gesture, suppressLauncherClick = false, writeQueue = Promise.resolve();
  let busy = false, operation = 0, sendButton, stopButton;
  let voiceButton, voiceMode, consentView, consentContext, voiceSession, lastVoiceConfig, lastProposalFingerprint;
  let chatPending=false,previewView,previewURLs=[],lastMessageFingerprint='',titleEditing=false;
  let pendingDrafts = [], nextDraftId = 0;
  const selectedMessages=new Set(),proposalNodes=new Map();let selectingMessages=false;
  const conversationDrafts=new Map();let displayedConversation,selectedMode='conversation',windowAnimation;
  let cachedModelGroups=[],menuAnchor=null,usagePending=false,usageTimer,lastUsageRefresh=0;
  async function refreshUsage(){if(usagePending||!installed||disposed||panel?.hidden||document.hidden||!api.usage||!api.getData()?.config?.connection?.configured||Date.now()-lastUsageRefresh<60000)return;usagePending=true;lastUsageRefresh=Date.now();try{await api.usage();}catch{}finally{usagePending=false;if(installed&&!disposed)render();}}
  const saved = api.getData()?.window || {};
  const initialViewport = viewport();
  let geometry = {
    x: finite(saved.x, 80), y: finite(saved.y, 80), width: finite(saved.width, 480), height: finite(saved.height, 580),
    dock: docks.includes(saved.dock) ? saved.dock : 'none', maximized: saved.maximized === true, minimized: saved.minimized === true,
    launcher: { x: finite(saved.launcher?.x, initialViewport.width - 72), y: finite(saved.launcher?.y, initialViewport.height - 72) }
  };

  function node(tag, text, attrs = {}) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = String(text);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
    return el;
  }
  function listen(target, event, handler) {
    target.addEventListener(event, handler);
    cleanup.push(() => target.removeEventListener(event, handler));
  }
  function button(text, label, handler, attrs = {}) {
    const el = node('button', text, { type: 'button', 'aria-label': label, title: label, ...attrs });
    // These listeners die with their owned DOM nodes; do not retain re-rendered cards in cleanup.
    el.addEventListener('click', handler); return el;
  }
  function iconButton(icon,label,handler,attrs={}){const el=button('',label,handler,attrs);el.innerHTML=advisorIcon(icon);return el;}
  function positionMenu(){
    if(!popover||popover.hidden||!menuAnchor)return;
    const anchor=menuAnchor.getBoundingClientRect(),v=viewport();
    Object.assign(popover.style,{position:'fixed',right:'auto',bottom:'auto',width:Math.min(300,v.width-24)+'px',maxWidth:'calc(100vw - 24px)',maxHeight:Math.max(100,v.height-24)+'px'});
    const h=Math.min(popover.scrollHeight,v.height-24),w=popover.getBoundingClientRect().width;
    let x=anchor.left,y=anchor.bottom+7;
    if(menuAnchor===voiceButton){x=anchor.right+7;y=anchor.top-h+anchor.height; if(x+w>v.width-12)x=anchor.left-w-7;}
    else if(y+h>v.height-12)y=anchor.top-h-7;
    popover.style.left=clamp(x,12,v.width-w-12)+'px';popover.style.top=clamp(y,12,v.height-h-12)+'px';
  }
  function menu(title,rows,anchor){
    const next=anchor||panel.querySelector('[data-advisor-action=conversations]');
    if(!popover.hidden&&menuAnchor===next&&popover.dataset.menu===title){popover.hidden=true;return false;}
    menuAnchor=next;popover.dataset.menu=title;popover.replaceChildren(node('strong',title));popover.hidden=false;
    for(const row of rows){const item=iconButton(row.icon||'chat',row.label,async()=>{popover.hidden=true;try{await row.action?.();render();}catch(error){onError(error);}},row.attrs||{});item.append(node('span',row.label));popover.append(item);}positionMenu();return true;
  }
  function showVoiceChoices(){menu('语音输入',[
    {icon:'mic',label:'浏览器识别',attrs:{'data-voice-choice':'browser'},action:()=>{voiceMode.value='browser';voice();}},
    {icon:'brain',label:'接入的 STT 模型',attrs:{'data-voice-choice':'model'},action:()=>{voiceMode.value='model';voice();}},
    {icon:'close',label:'关闭语音输入',attrs:{'data-voice-choice':'off'},action:()=>{voiceMode.value='off';clearConsent();}}
  ],voiceButton);}
  function editConversationTitle(){
    if(titleEditing||busy||!api.renameConversation)return;titleEditing=true;
    const data=api.getData(),id=data.activeConversationId||'default',title=panel.querySelector('[data-advisor-drag]'),editor=node('input',null,{'data-conversation-title-input':'','aria-label':'对话名称',maxlength:'80'});editor.value=data.conversations?.find(c=>c.id===id)?.title||title.textContent;title.hidden=true;title.after(editor);
    let state='editing';
    const finish=()=>{if(state==='closed')return;state='closed';editor.removeEventListener('blur',commit);editor.remove();title.hidden=false;titleEditing=false;if(installed&&!disposed)render();};
    async function commit(){
      if(state!=='editing')return;state='saving';const value=editor.value;editor.readOnly=true;
      try{await api.renameConversation(id,value);finish();}
      catch(error){if(!installed||disposed||!editor.isConnected){finish();return;}state='editing';editor.readOnly=false;onError(error);editor.focus();}
    }
    editor.addEventListener('pointerdown',e=>e.stopPropagation());
    editor.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();if(state==='editing')finish();}else if(e.key==='Enter'&&!e.isComposing){e.preventDefault();void commit();}});
    editor.addEventListener('blur',commit);editor.focus();editor.select();
  }
  function downloadText(text,name){const url=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'})),a=node('a',null,{href:url,download:name});a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function shareConversation(c){const data=api.getData(),text='# '+c.title+'\n\n'+(data.messages||[]).filter(m=>(m.conversationId||'default')===c.id).map(m=>'## '+(m.role==='user'?'你':'顾问')+'\n\n'+(m.text||'')).join('\n\n');openPreview(c.title+' · 分享预览',view=>{view.append(node('p','核对内容后复制或下载，可自行分享。'),node('pre',text));const actions=node('div',null,{class:'ai-advisor-preview-actions'});actions.append(button('复制对话','复制对话',()=>navigator.clipboard.writeText(text).then(()=>announce('已复制对话')).catch(onError)),button('下载对话','下载对话',()=>downloadText(text,(c.title||'对话').replace(/[\\/:*?"<>|]/g,'_')+'.md')));view.append(actions);});}
  function confirmAction(title,description,action){openPreview(title,view=>{view.classList.add('ai-advisor-confirm');view.append(node('p',description));const actions=node('div',null,{class:'ai-advisor-preview-actions'});actions.append(button('取消','取消删除',closePreview),button('确认删除','确认删除',()=>{closePreview();perform(action,'');},{'data-confirm-delete':''}));view.append(actions);});}
  function closePreview(){previewView?.remove();previewView=null;previewURLs.forEach(url=>URL.revokeObjectURL(url));previewURLs=[];}
  function openPreview(title,fill){closePreview();previewView=node('section',null,{class:'ai-advisor-preview',role:'dialog','aria-modal':'true','aria-label':title,tabindex:'-1'});const head=node('header');head.append(node('strong',title),iconButton('close','关闭预览',closePreview));previewView.append(head);panel.append(previewView);fill(previewView);previewView.focus();}
  
  async function switchConversation(id){
    if(!api.selectConversation)return;
    await api.selectConversation(id);render();input.focus();
  }
  function showConversations(){const data=api.getData();if(!menu('对话',[{icon:'plus',label:'新建对话',action:async()=>{await api.createConversation?.();},attrs:{'data-conversation-new':''}}]))return;
    if(options.hasLegacyHistory?.())popover.append(iconButton('book','资料历史对话',()=>{popover.hidden=true;options.onLegacyHistory?.();},{'data-knowledge-legacy-history':''}));
    for(const c of data.conversations||[]){const row=node('div',null,{class:'ai-advisor-conversation-row'});row.append(button(c.title,c.title,()=>{popover.hidden=true;switchConversation(c.id).catch(onError);},{'data-conversation-id':c.id,'aria-current':String(c.id===data.activeConversationId)}),iconButton('external','分享 '+c.title,()=>{popover.hidden=true;shareConversation(c);},{'data-conversation-share':c.id}),iconButton('trash','删除 '+c.title,()=>{popover.hidden=true;confirmAction('删除对话','将删除此对话和其中的消息；已批准的业务记录仍保留。',()=>api.deleteConversation?.(c.id));},{'data-conversation-delete':c.id}));popover.append(row);}positionMenu();
  }
  
  function showSettings(tab){panel.hidden=true;launcher.setAttribute('aria-expanded','false');if(embedded)options.onClose?.();api.openSettings?.(tab);}
  function safeModelError(error){const code=typeof error==='string'?error:error?.code||error?.error?.code||error?.error;return advisorError(typeof code==='string'?code:'advisor_failed','模型目录或连接切换暂不可用，请在管理连接中检查配置。');}
  function fillModelChooser(select,groups){
    select.replaceChildren(node('option','选择已保存连接的模型',{value:''}));
    const active=api.getData()?.config||{};let count=0;
    for(const group of groups){
      const models=Array.isArray(group.models)?group.models:[],section=node('optgroup',null,{label:group.name||group.providerId||'已保存连接'});
      for(const model of models){
        if(typeof model?.id!=='string'||!model.id||typeof model.connectionId!=='string'||!model.connectionId)continue;
        const option=node('option',(model.name||model.id)+(model.connectionLabel?' · '+model.connectionLabel:''),{value:JSON.stringify([model.connectionId,model.id]),'data-connection-id':model.connectionId,'data-model':model.id});
        option.selected=model.connectionId===active.connectionId&&model.id===active.model;section.append(option);count++;
      }
      if(section.children.length)select.append(section);
    }
    select.disabled=busy||!count||typeof api.selectConnection!=='function';return count;
  }
  async function showModels(){
    if(busy||!installed||disposed)return;
    if(!popover.hidden&&popover.querySelector('[data-advisor-model-picker]')){popover.hidden=true;input.focus();return;}
    menu('选择模型',[{icon:'settings',label:'管理连接',action:()=>showSettings('connection'),attrs:{'data-advisor-manage-connections':''}}],modelButton);
    const label=node('label','提供方与连接'),select=node('select',null,{'data-advisor-model-picker':'','aria-label':'选择已保存连接的模型'}),note=node('p','正在读取缓存模型目录…',{'data-advisor-model-picker-status':'',role:'status','aria-live':'polite'});
    label.append(select);popover.insertBefore(label,popover.querySelector('button'));label.after(note);fillModelChooser(select,cachedModelGroups);
    const current=()=>installed&&!disposed&&select.isConnected&&popover.contains(select)&&!popover.hidden&&!panel.hidden;
    select.addEventListener('change',()=>{
      const option=select.selectedOptions[0];if(busy||!current()||!option?.dataset.connectionId||typeof api.selectConnection!=='function')return;
      const connectionId=option.dataset.connectionId,model=option.dataset.model;popover.hidden=true;
      perform(async()=>{try{const result=await api.selectConnection({connectionId,model});if(result?.error||result?.configured===false)throw safeModelError(result.error||'not_configured');lastUsageRefresh=0;void refreshUsage();return result;}catch(error){throw safeModelError(error);}},'正在切换已保存连接与模型…');
    });
    if(typeof api.modelCatalog!=='function'){note.textContent='模型缓存暂不可用，请打开管理连接。';return;}
    try{
      const result=await api.modelCatalog({refresh:false});if(!current())return;if(result?.error)throw safeModelError(result.error);
      cachedModelGroups=Array.isArray(result?.groups)?result.groups:[];const count=fillModelChooser(select,cachedModelGroups);
      note.textContent=count?'':'暂无缓存模型，请在管理连接中填写模型 ID 或主动刷新。';
      if(!busy)select.focus();
    }catch(error){if(current()){fillModelChooser(select,cachedModelGroups);note.textContent='目录读取失败，保留已有缓存；可打开管理连接。'+safeModelError(error).message;}}
  }
  async function attachFiles(files){
    const target=references;validateAttachmentBatch([...target.filter(r=>r.kind==='file'),...files]);const attached=[];
    try{for(const file of files)attached.push(await readAdvisorAttachment(file));}catch(error){await Promise.allSettled(attached.map(r=>deleteAdvisorAttachment(r.localId)));throw error;}
    if(!installed||disposed){await Promise.allSettled(attached.map(r=>deleteAdvisorAttachment(r.localId)));return;}
    try{validateAttachmentBatch([...target.filter(r=>r.kind==='file'),...attached]);}catch(error){await Promise.allSettled(attached.map(r=>deleteAdvisorAttachment(r.localId)));throw error;}target.push(...attached.map(r=>freeze(r)));renderReferences();announce(attached.some(r=>r.warning)?'附件超过 100 MB，读取可能较慢；仍可继续使用。':'已添加文件；发送消息时才会传给当前模型');
  }
  
  function addReference(reference){
    const key=r=>JSON.stringify([r.kind,r.docId||r.planId||r.sourceId||'',r.snapshot?.text||'',r.range||null,r.blocks||null]);
    if(!references.some(r=>key(r)===key(reference)))references.push(freeze(clone(reference)));
    renderReferences();popover.hidden=true;input.focus();
  }
  function showReferencePicker(reference){
    if(reference.kind==='knowledge-library'){popover.hidden=true;void showKnowledgePicker({library:{list:()=>api.listKnowledgeFiles(),reference:id=>api.createKnowledgeReference(id)},onSelect:addReference,onError});return;}
    if(!api.createReference||!['timetable','report'].includes(reference.kind)){addReference(reference);return;}
    menuAnchor=panel.querySelector('#ai-advisor-attach');popover.replaceChildren(node('strong',reference.kind==='timetable'?'选择时间表':'选择报告范围'));popover.hidden=false;
    const controls=node('div',null,{class:'ai-advisor-reference-controls'}),preview=node('div','',{class:'ai-advisor-reference-preview','data-reference-preview':'',role:'status'});let current;
    const add=button('添加引用','添加引用',()=>{if(current)addReference(current);},{'data-reference-add':''});
    let select,start,end,choices=[];
    if(reference.kind==='timetable'){
      select=node('select',null,{'aria-label':'选择时间表','data-reference-plan':''});
      const plans=reference.snapshot?.plans||[];
      if(!plans.length)select.append(node('option','当前课表',{value:''}));
      for(const plan of plans){const option=node('option',plan.name||'未命名时间表',{value:plan.id});option.selected=plan.id===reference.snapshot.selectedPlanId;select.append(option);}
      controls.append(select);
    }else{
      const field=(label,value,attr)=>{const wrapper=node('label',label),el=node('input',null,{type:'date',value,...attr});wrapper.append(el);controls.append(wrapper);return el;};
      start=field('开始日期',reference.range.start,{'data-reference-start':''});end=field('结束日期',reference.range.end,{'data-reference-end':''});
      const permissions=api.getData().config.permissions||{};
      for(const [id,title]of Object.entries({learning:'学习节奏',goals:'目标完成度',subjects:'学科分布',scores:'评分与反馈',health:'睡眠与运动',tasks:'完成任务',logs:'学习日志',events:'关键事务'})){
        const category=id==='health'?'health':id==='events'?'events':'learning';if(!permissions[category])continue;
        const label=node('label',null,{class:'ai-advisor-reference-check'}),check=node('input',null,{type:'checkbox',value:id});check.checked=(reference.blocks||['learning']).includes(id);label.append(check,document.createTextNode(title));controls.append(label);choices.push(check);
      }
    }
    function update(){try{
      current=api.createReference(reference.kind,select?{planId:select.value||undefined}:{start:start.value,end:end.value,blocks:choices.filter(c=>c.checked).map(c=>c.value)});
      if(select){const plan=current.snapshot.plans?.[0];preview.textContent=plan?(plan.name+' · '+(plan.cards?.length||0)+' 张安排卡片'):'当前课表 · '+(current.snapshot.courses?.length||0)+' 门课程';}
      else{const learning=current.data.learning;preview.textContent=start.value+' 至 '+end.value+' · '+current.blocks.length+' 项内容'+(learning?' · '+learning.sessionCount+' 次学习 / '+Number(learning.totalHours.toFixed(1))+' 小时':'');}
      add.disabled=false;
    }catch(error){current=null;add.disabled=true;preview.textContent=userFacingError(error);}}
    controls.addEventListener('change',update);popover.append(controls,preview,add);update();positionMenu();
  }
  function showAttachments(){menu('添加引用或文件',[
    ...(api.listReferenceSources?.()||[]).map(r=>({icon:r.kind==='timetable'?'calendar':r.kind.startsWith('knowledge')?'book':'chart',label:r.label||'报告',action:()=>showReferencePicker(r)})),
    {icon:'file',label:'选择外部文件',action:()=>{const picker=node('input',null,{type:'file',accept:'.txt,.md,.markdown,.json,.jsonl,.csv,.tsv,.log,.xml,.html,.htm,.css,.scss,.js,.mjs,.cjs,.jsx,.ts,.tsx,.py,.java,.c,.h,.cpp,.hpp,.cs,.go,.rs,.rb,.php,.swift,.kt,.kts,.sql,.sh,.bash,.ps1,.bat,.cmd,.yaml,.yml,.toml,.ini,.cfg,.conf,.tex,.rst,.r,.vue,.svelte,.ipynb,.docx,.xlsx,.pptx,.pdf,.png,.jpg,.jpeg,.webp,.gif',multiple:''});picker.addEventListener('change',()=>attachFiles([...picker.files]).catch(onError),{once:true});picker.click();}}
  ],panel.querySelector('#ai-advisor-attach'));}
  function showModes(){menu('本次功能',[
    {icon:'chat',label:'对话',action:()=>{selectedMode='conversation';input.placeholder='聊聊今天的学习与想法…';}},
    ...(api.browserConnected?.()?[{icon:'link',label:'使用当前网页',action:()=>{selectedMode='browser';render();input.focus();}}]:[]),
    {icon:'chart',label:'报告分析',action:()=>{selectedMode='report';input.placeholder='添加报告引用，说明想分析的问题…';}},
    {icon:'calendar',label:'学习计划',action:()=>{selectedMode='plan';input.placeholder='告诉我目标、可用时间与当前进度…';}},
    ...(api.startPluginCreation?[{icon:'sparkles',label:'任务模式 · 制作插件',attrs:{'data-advisor-plugin-task':''},action:()=>api.startPluginCreation()}]:[]),
    {icon:'mic',label:'语音输入方式',action:showVoiceChoices}
  ],modeButton);}
  function animateWindow(opening){
    if(embedded||pageMode)return;
    windowAnimation?.cancel();if(!panel.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const target=panel.getBoundingClientRect(),origin=launcher.getBoundingClientRect();
    const collapsed={transform:`translate(${origin.x+origin.width/2-target.x-target.width/2}px,${origin.y+origin.height/2-target.y-target.height/2}px) scale(${origin.width/target.width},${origin.height/target.height})`,opacity:0,borderRadius:'50%'};
    const expanded={transform:'translate(0,0) scale(1,1)',opacity:1,borderRadius:'24px'};
    windowAnimation=panel.animate(opening?[collapsed,expanded]:[expanded,collapsed],{duration:220,easing:'cubic-bezier(.2,.8,.2,1)'});
    return windowAnimation;
  }
  function announce(text, error = false) {
    if (status) { status.textContent = text; status.dataset.error = String(error); }
  }
  function onError(error) {
    announce(userFacingError(error), true);
    try { api.onError?.(error); } catch { /* An error observer must not break cleanup. */ }
  }
  function persist() {
    if(embedded)return;
    const snapshot = clone(geometry);
    writeQueue = writeQueue.then(async () => {
      if (api.updateWindow) await api.updateWindow(snapshot);
      else await api.updateData(data => { data.window = { ...(data.window || {}), ...snapshot }; return data; });
    }).catch(onError);
  }
  function viewport() {
    const layout = document.documentElement;
    return { width: layout?.clientWidth > 0 ? layout.clientWidth : window.innerWidth, height: layout?.clientHeight > 0 ? layout.clientHeight : window.innerHeight };
  }
  function floatRect() {
    const v = viewport(), width = clamp(geometry.width, Math.min(280, v.width - 16), v.width - 16), height = clamp(geometry.height, Math.min(300, v.height - 16), v.height - 16);
    return { x: clamp(geometry.x, 8, v.width - width - 8), y: clamp(geometry.y, 8, v.height - height - 8), width, height };
  }
  function paint() {
    if (!panel) return;
    if(embedded||pageMode){if(pageMode&&pageHost?.classList.contains('active'))pageHost.style.height=Math.max(0,viewport().height-pageHost.getBoundingClientRect().top)+'px';body.hidden=composer.hidden=false;positionMenu();return;}
    const v = viewport(), r = floatRect();
    if (geometry.maximized) Object.assign(r, { x: 8, y: 8, width: v.width - 16, height: v.height - 16 });
    else if (geometry.dock === 'left' || geometry.dock === 'right') Object.assign(r, { x: geometry.dock === 'left' ? 8 : v.width - r.width - 8, y: 8, height: v.height - 16 });
    else if (geometry.dock === 'bottom') Object.assign(r, { x: 8, y: v.height - r.height - 8, width: v.width - 16 });
    if (geometry.minimized) {
      r.height = Math.min(52, v.height - 16);
      r.y = geometry.dock === 'bottom' && !geometry.maximized ? v.height - r.height - 8 : clamp(r.y, 8, v.height - r.height - 8);
    }
    for (const [name, value] of Object.entries(r)) panel.style[{ x: 'left', y: 'top' }[name] || name] = Math.max(0, value) + 'px';
    panel.dataset.dock = geometry.dock; panel.dataset.minimized = String(geometry.minimized);
    panel.dataset.maximized = String(geometry.maximized); body.hidden = composer.hidden = geometry.minimized;
    launcher.style.left = clamp(geometry.launcher.x, 0, v.width - 48) + 'px';
    launcher.style.top = clamp(geometry.launcher.y, 0, v.height - 48) + 'px';
    positionMenu();
    for (const handle of panel.querySelectorAll('[data-advisor-resize]')) handle.hidden = geometry.minimized || geometry.maximized || geometry.dock !== 'none';
  }
  function restore() { geometry.dock = 'none'; geometry.maximized = geometry.minimized = false; paint(); persist(); }
  function close() {if(!panel)return;if(pageMode){options.onLeavePage?.();return;}operation++;closePreview(); if (busy || consentView) cancel();popover.hidden=true; const animation=animateWindow(false);const target=panel;if(animation)animation.finished.then(()=>{if(launcher?.getAttribute('aria-expanded')==='false')target.hidden=true;}).catch(()=>{});else panel.hidden=true; launcher.setAttribute('aria-expanded', 'false'); if(embedded)options.onClose?.();else launcher.focus(); }
  function modify(kind, dx, dy, base) {
    if (kind === 'launcher') {
      const v = viewport(); geometry.launcher = { x: clamp(base.x + dx, 0, v.width - 48), y: clamp(base.y + dy, 0, v.height - 48) };
    } else if (kind === 'move') {
      if(pageMode)return;
      geometry.dock = 'none'; geometry.maximized = false;
      geometry.x = base.x + dx; geometry.y = base.y + dy;
      const r = floatRect(); geometry.x = r.x; geometry.y = r.y;
    } else {
      const v = viewport(), minW = Math.min(280, v.width - 16), minH = Math.min(300, v.height - 16);
      const right = base.x + base.width, bottom = base.y + base.height;
      let x = base.x, y = base.y, width = base.width, height = base.height;
      if (kind.includes('e')) width = clamp(base.width + dx, minW, v.width - x - 8);
      if (kind.includes('s')) height = clamp(base.height + dy, minH, v.height - y - 8);
      if (kind.includes('w')) { x = clamp(base.x + dx, 8, right - minW); width = right - x; }
      if (kind.includes('n')) { y = clamp(base.y + dy, 8, bottom - minH); height = bottom - y; }
      Object.assign(geometry, { x, y, width, height });
    }
    paint();
  }
  function bindGeometry(el, kind) {
    listen(el, 'pointerdown', event => {
      if(pageMode&&kind!=='launcher')return;
      if (event.button !== 0 || gesture) return;
      const r = kind === 'launcher' ? { x: parseFloat(launcher.style.left), y: parseFloat(launcher.style.top) } : floatRect();
      gesture = { el, kind, id: event.pointerId, x: event.clientX, y: event.clientY, base: r, moved: false };
      el.setPointerCapture(event.pointerId);
    });
    listen(el, 'pointermove', event => {
      if (!gesture || gesture.el !== el || gesture.id !== event.pointerId) return;
      const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
      if (Math.hypot(dx, dy) < 4 && !gesture.moved) return;
      gesture.moved = true; modify(kind, dx, dy, gesture.base); event.preventDefault();
      if(kind==='move'){const v=viewport(),side=event.clientX<=22?'left':event.clientX>=v.width-22?'right':event.clientY>=v.height-22?'bottom':'';dockPreview.hidden=!side;dockPreview.dataset.side=side;}
    });
    const finish = event => {
      if (!gesture || gesture.el !== el || gesture.id !== event.pointerId) return;
      const moved = gesture.moved,base=gesture.base; gesture = null;
      dockPreview.hidden=true;
      if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
      if (moved) {
        if (kind === 'launcher') suppressLauncherClick = true;
        if (kind === 'move' && event.type === 'pointerup') {
          const v = viewport();
          if (event.clientX <= 22) geometry.dock = 'left';
          else if (event.clientX >= v.width - 22) geometry.dock = 'right';
          else if (event.clientY >= v.height - 22) geometry.dock = 'bottom';
          if(geometry.dock!=='none'){geometry.x=base.x;geometry.y=base.y;}
        }
        paint(); persist();
      }
    };
    listen(el, 'pointerup', finish); listen(el, 'pointercancel', finish); listen(el, 'lostpointercapture', finish);
    listen(el, 'keydown', event => {
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!delta) return;
      event.preventDefault(); const step = event.shiftKey ? 1 : 10;
      const base = kind === 'launcher' ? { x: parseFloat(launcher.style.left), y: parseFloat(launcher.style.top) } : floatRect();
      modify(kind, delta[0] * step, delta[1] * step, base); persist();
    });
  }
  async function previewReference(reference){
    if(reference.kind==='file'){
      try{
        const blob=reference.localId?await getAttachmentBlob(reference.localId):null;
        if(!installed||disposed)return;
        if(!blob)throw new Error('附件原件不存在，请重新添加');
        let result;try{result=await api.openAttachment?.(reference,blob);}catch(error){result={opened:false,reason:userFacingError(error,'无法调用系统应用，请下载原文件后打开。')};}
        if(!installed||disposed)return;
        if(result?.opened){closePreview();announce('已使用系统默认应用打开原文件');return;}
        openPreview(reference.name||'打开附件',view=>{
          view.append(node('p',userFacingError(result?.reason,'当前浏览器无法直接调用系统默认应用，请下载完整原文件后打开。')));
          const url=URL.createObjectURL(blob);previewURLs.push(url);view.append(node('a','下载完整原文件',{href:url,download:reference.name||'附件'}));
        });
      }catch(error){onError(error);}return;
    }
    openPreview(reference.label||reference.name||'引用预览',()=>{});const view=previewView;
    if(['browser-page','browser-selection'].includes(reference.kind)){const {title,url,text,partial}=reference.snapshot;view.append(node('strong',title),node('p',url));if(partial)view.append(node('small','本次仅引用以下文字，可缩小选区后重新提问。'));view.append(node('pre',text||'未提供网页正文'));return;}
    if(reference.kind==='skill-tree'){view.append(node('p',reference.label||'技能树'),node('p',reference.nodeId?'评估所选能力的当前阶段。':'规划所选技能树。'));return;}
    if(reference.kind?.startsWith('knowledge')){const snapshot=reference.snapshot||reference;view.append(node('p',snapshot.location||('第 '+(snapshot.page||1)+' 页')),node('pre',snapshot.text||'发送时按问题检索这份文件的相关片段。'));return;}
    try{const describe=(value,parent,depth=0)=>{if(depth>5)return;if(value==null)return;if(typeof value!=='object'){parent.append(node('p',String(value)));return;}for(const [key,item]of Object.entries(value)){if(['id','planId','sourceId','kind'].includes(key))continue;const section=node('div');if(!Array.isArray(value))section.append(node('strong',({label:'名称',name:'名称',title:'标题',text:'内容',start:'开始',end:'结束',range:'日期范围',data:'内容',snapshot:'引用快照',courses:'课程',plans:'时间表',cards:'安排',subject:'学科',courseName:'课程',teacher:'教师',location:'地点',note:'备注',blocks:'报告内容'}[key]||key)));describe(item,section,depth+1);parent.append(section);}};describe(reference,view);
    }catch(error){if(view===previewView)view.append(node('p',userFacingError(error)));}
  }
  function renderReferences(){
    referencesView.replaceChildren();
    references.forEach((reference,index)=>{const card=node('article',null,{class:'ai-advisor-reference','data-reference-card':''}),preview=button('',reference.label||reference.name||'预览引用',()=>previewReference(reference),{'data-reference-preview-open':index});
      if(reference.thumbnail||reference.imageDataUrl)preview.append(node('img',null,{src:reference.thumbnail||reference.imageDataUrl,alt:''}));else{const icon=node('span');icon.innerHTML=advisorIcon(reference.kind==='file'?'file':'book');preview.append(icon);}
      const label=node('span');label.append(node('strong',reference.label||reference.name||'报告引用'));if(reference.size!=null)label.append(node('small',reference.size>=1048576?(reference.size/1048576).toFixed(1)+' MB':Math.ceil(reference.size/1024)+' KB'));if(reference.warning)label.append(node('small','大文件 · 读取可能较慢'));preview.append(label);card.append(preview,iconButton('close','移除引用',()=>{references.splice(index,1);renderReferences();},{'data-reference-remove':index}));referencesView.append(card);
    });
  }
  
  function retainDraft(text, attached) {
    const draft = { id: 'draft-' + ++nextDraftId, text: String(text ?? ''), references: Object.freeze(attached.map(reference => freeze(clone(reference)))) };
    pendingDrafts.push(draft); return draft;
  }
  function renderDrafts() {
    draftsView.replaceChildren();
    for (const draft of pendingDrafts) {
      const card = node('article', null, { class: 'ai-advisor-pending-draft', 'data-advisor-draft-id': draft.id });
      const actions = node('div', null, { class: 'ai-advisor-actions' });
      actions.append(button('载入草稿', '载入待发送草稿，不自动发送', () => {
        if (busy || !installed || disposed) return;
        pendingDrafts = pendingDrafts.filter(item => item !== draft);
        if (input.value.trim() || references.length) retainDraft(input.value, references);
        input.value = draft.text; references = draft.references.slice();
        open(); announce('已载入待发送草稿；核对引用与文字后再发送');
      }, { 'data-advisor-draft-load': draft.id }), button('丢弃草稿', '丢弃此待发送草稿', () => {
        if (busy) return;
        pendingDrafts = pendingDrafts.filter(item => item !== draft); renderDrafts(); paintBusy();
      }, { 'data-advisor-draft-discard': draft.id }));
      card.append(node('strong', '待发送草稿 · 尚未自动发送'), actions, node('p', draft.text));
      for (const reference of draft.references) card.append(button(reference.label||reference.name||'引用','预览草稿引用',()=>previewReference(reference)));
      draftsView.append(card);
    }
  }
  function paintBusy() {
    if (!panel) return;
    panel.setAttribute('aria-busy', String(busy)); sendButton.disabled = busy;sendButton.hidden=busy;const canStop=busy||Boolean(consentView)||api.browserConnected?.()===true;
    stopButton.hidden=!canStop;stopButton.disabled=!canStop;
    stopButton.title=api.browserConnected?.()?'停止顾问并断开网页操作':'取消当前异步请求';stopButton.setAttribute('aria-label',stopButton.title);
    voiceMode.disabled = busy;input.readOnly=Boolean(voiceSession?.recognition);
    modelButton.disabled = busy;
    const modelSelect=popover.querySelector('[data-advisor-model-picker]');if(modelSelect)modelSelect.disabled=busy||modelSelect.options.length<=1||typeof api.selectConnection!=='function';
    voiceButton.disabled = busy && !voiceSession?.recording && !voiceSession?.recognition;
    voiceButton.innerHTML=advisorIcon(voiceSession?.recording||voiceSession?.recognition?'stop':'mic');voiceButton.title=voiceSession?.recording||voiceSession?.recognition?'停止并转写':'语音输入';
    for (const control of panel.querySelectorAll('.ai-advisor-proposal button,.ai-advisor-proposal textarea,.ai-advisor-proposal input,.ai-advisor-proposal select')) {if(busy){if(!control.hasAttribute('data-busy-disabled'))control.dataset.busyDisabled=String(control.disabled);control.disabled=true;}else if(control.hasAttribute('data-busy-disabled')){control.disabled=control.dataset.busyDisabled==='true';delete control.dataset.busyDisabled;}}
    for (const control of draftsView.querySelectorAll('[data-advisor-draft-load],[data-advisor-draft-discard]')) control.disabled = busy;
  }
  async function perform(action, pending, complete, propagate=false) {
    if (busy || !installed || disposed) return;
    const ticket = ++operation; busy = true; announce(pending); render();
    try {
      const result = await action();
      if (ticket !== operation || !installed || disposed) return;
      complete?.(result); render(); announce('');
    } catch (error) {
      if (ticket === operation && installed && !disposed) { render(); onError(error); }if(propagate)throw error;
    } finally {
      if (ticket === operation) { busy = false; chatPending=false; render(); }
    }
  }
  function cancel() {
    operation++; busy = false; chatPending=false;
    clearConsent(); releaseVoice(voiceSession, true); voiceSession = null;
    stopApi();
    render(); announce('已取消当前请求；已有提案状态以记录为准');
  }
  function stopApi() {
    try { Promise.resolve(api.stop?.()).catch(onError); } catch (error) { onError(error); }
  }
  function send() {
    const text = input.value.trim();
    if (!text || busy) return;
    const attached = Object.freeze(references.slice());
    const conversation=displayedConversation;
    chatPending=true;return perform(() => selectedMode==='browser'?api.send(text,attached,{browserScope:true}):api.send(text,attached), '', () => {
      if(selectedMode==='browser')selectedMode='conversation';
      if(conversation!==displayedConversation){const draft=conversationDrafts.get(conversation);if(draft?.text.trim()===text)draft.text='';if(draft)draft.references=draft.references.filter(r=>!attached.includes(r));return;}
      if (input.value.trim() === text) input.value = '';
      references = references.filter(reference => !attached.includes(reference));
    });
  }
  function voicePolicy(data = api.getData() || {}) {
    const voice = data.config?.voice || {}, stt = voice.stt || {};
    return { mode: stt.mode || 'off', consent: stt.consent === true, browserConsent:stt.browserConsent===true,rememberedModelConsent:stt.rememberedModelConsent||'', endpoint: stt.baseUrl || '', model: stt.model || '', provider: stt.provider || '', protocol: stt.protocol || '', region: stt.region || '', language: voice.language || 'zh-CN' };
  }
  function modelVoiceReady(policy = voicePolicy()) { return policy.mode === 'model' && !!policy.endpoint.trim() && !!policy.model.trim(); }
  function clearConsent() { consentView?.remove(); consentView = null; consentContext = null; }
  function revokeChangedVoice() {
    cancel(); announce('语音设置已变更或授权已撤销；已关闭麦克风并取消本次识别/转写');
  }
  function currentVoice(session) {
    if (session !== voiceSession || session.ticket !== operation || !installed || disposed) return false; if(session.conversationId!==(api.getData()?.activeConversationId||'default')){cancel();return false;}
    if (session.policy !== JSON.stringify(voicePolicy())) { revokeChangedVoice(); return false; }
    return true;
  }
  function stopTracks(stream) {
    for (const track of stream?.getTracks() || []) { try { track.stop(); } catch {} }
  }
  function releaseVoice(session, abort) {
    if (!session) return;
    if(session.previewValue!==undefined&&input?.value===session.previewValue)input.value=session.baseText;
    if (session.recognition) {
      const recognition = session.recognition; session.recognition = null;
      recognition.onresult = recognition.onerror = recognition.onend = null;
      try { abort ? recognition.abort() : recognition.stop(); } catch {}
    }
    if (session.recorder) {
      const recorder = session.recorder; session.recorder = null;
      recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
      if (recorder.state !== 'inactive') { try { recorder.stop(); } catch {} }
    }
    stopTracks(session.stream); session.stream = null; session.recording = false;
  }
  function failVoice(session, error) {
    if (!currentVoice(session)) return;
    releaseVoice(session, true); voiceSession = null; busy = false; onError(error); paintBusy();
  }
  async function transcribe(request, session) {
    if (!currentVoice(session) || session.submitting) return;
    session.submitting = true; releaseVoice(session, false); announce('正在转写，可取消…'); paintBusy();
    try {
      const result = await api.transcribe(request);
      if (!currentVoice(session)) return;
      const text = typeof result === 'string' ? result : result?.text;
      if (typeof text !== 'string' || !text.trim()) throw new Error('没有识别到文字，请重试或手动输入');
      input.value += (input.value ? '\n' : '') + text.trim(); input.focus(); announce('语音已填入草稿；检查后再发送');
    } catch (error) { if (currentVoice(session)) onError(error); }
    finally { if (currentVoice(session)) { voiceSession = null; busy = false; paintBusy(); } }
  }
  function startBrowserRecognition() {
    clearConsent();
    if (busy || !installed) return;
    const session = { conversationId:displayedConversation, ticket: ++operation, policy: JSON.stringify(voicePolicy()),baseText:input.value }; voiceSession = session; busy = true;
    try {
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      session.recognition = new Recognition();
      const recognition = session.recognition, language = api.getData()?.config?.voice?.language || 'zh-CN';
      recognition.lang = language; recognition.continuous = false; recognition.interimResults = true;
      recognition.onresult = event => {
        if (!currentVoice(session)) return;
        const parts=[],final=[];let interim=false;
        for(let index=0;index<event.results.length;index++){const result=event.results[index],text=result[0]?.transcript||'';parts.push(text);if(result.isFinal!==false)final.push(text);else interim=true;}
        session.previewValue=session.baseText+(session.baseText?'\n':'')+parts.join(' ').trim();input.value=session.previewValue;
        const text=final.join(' ').trim();session.finalText=text;if(text&&!interim)transcribe({browser:{text,language}},session);
      };
      recognition.onerror = event => failVoice(session, new Error('浏览器识别失败：' + (event.error || '未知错误')));
      recognition.onend = () => {
        if (!currentVoice(session) || session.submitting) return;
        if(session.finalText){transcribe({browser:{text:session.finalText,language}},session);return;}
        releaseVoice(session, false); voiceSession = null; busy = false; announce('识别已结束，未收到有效文字'); paintBusy();
      };
      recognition.start(); announce('浏览器正在识别；再次点击停止，取消请求会丢弃录音'); paintBusy();
    } catch (error) { failVoice(session, error); }
  }
  async function startRecording(grantedOnce = false) {
    if (busy || !installed || disposed) return;
    const policy = voicePolicy();
    if (!modelVoiceReady(policy)) { clearConsent(); announce('请先在顾问设置启用 STT 模型并配置识别 endpoint 与 model；当前不会请求麦克风', true); paintBusy(); return; }
    clearConsent();
    const session = { conversationId:displayedConversation, ticket: ++operation, chunks: [], policy: JSON.stringify(policy), remoteConsent: grantedOnce === true ? Object.freeze({ granted: true, mode: 'model', endpoint: policy.endpoint }) : undefined }; voiceSession = session; busy = true;
    announce('正在请求麦克风权限，可取消…'); paintBusy();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!currentVoice(session)) { stopTracks(stream); return; }
      session.stream = stream;
      const recorder = new window.MediaRecorder(stream); session.recorder = recorder;
      recorder.ondataavailable = event => { if (currentVoice(session) && event.data?.size) session.chunks.push(event.data); };
      recorder.onerror = event => failVoice(session, event.error || new Error('录音失败'));
      recorder.onstop = () => {
        if (!currentVoice(session)) return;
        const audio = new Blob(session.chunks, { type: recorder.mimeType || session.chunks[0]?.type || 'audio/webm' });
        if (!audio.size) { failVoice(session, new Error('未录到音频，请重试')); return; }
        transcribe({ audio, ...(session.remoteConsent ? { remoteConsent: session.remoteConsent } : {}) }, session);
      };
      recorder.start(); session.recording = true;
      announce('正在录音；再次点击停止并发送到已配置 STT，取消则丢弃'); paintBusy();
    } catch (error) { failVoice(session, error); }
  }
  function voice() {
    if (voiceSession?.recording) {
      try { voiceSession.recording = false; voiceSession.recorder.stop(); paintBusy(); }
      catch (error) { failVoice(voiceSession, error); }
      return;
    }
    if (voiceSession?.recognition) { try { voiceSession.recognition.stop(); } catch (error) { failVoice(voiceSession, error); } return; }
    if (busy) return;
    if (voiceMode.value === 'off') { announce('语音输入已关闭；请在设置启用或明确选择本次输入方式'); return; }
    if (voiceMode.value === 'model') {
      if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) { announce('此浏览器不支持麦克风录音；请使用支持的安全上下文或手动输入', true); return; }
      if (!modelVoiceReady()) { announce('请先在顾问设置启用 STT 模型并配置识别 endpoint 与 model；当前不会请求麦克风', true); return; }
      if (api.getData()?.config?.voice?.stt?.consent === true) startRecording();
      else if(api.getData()?.config?.voice?.stt?.rememberedModelConsent===modelConsentKey())startRecording(true);
      else requestVoiceConsent('model');
      return;
    }
    if (!window.SpeechRecognition && !window.webkitSpeechRecognition) { announce('此浏览器不支持语音识别；可选择自定义 STT 或手动输入', true); return; }
    if(api.getData()?.config?.voice?.stt?.browserConsent===true)startBrowserRecognition();else requestVoiceConsent('browser');
  }
  function modelConsentKey(){const p=voicePolicy();return JSON.stringify([p.endpoint,p.model,p.provider,p.protocol,p.region]);}
  function requestVoiceConsent(mode) {
    clearConsent();
    const context = { mode, policy: JSON.stringify(voicePolicy()) }; consentContext = context;
    consentView = node('section', null, { id: 'ai-advisor-voice-consent', 'aria-label': '浏览器语音隐私说明' });
    consentView.append(node('p', mode === 'model'
      ? '录音停止后，音频将发送到你配置的 STT 模型服务，该服务可能在远程处理音频。是否同意本次录音与转写？'
      : '浏览器语音识别可能将音频发送到浏览器厂商的远程服务，并非纯本地处理。是否同意本次识别？自定义 STT 则发送到你配置的服务。'));
    const remember=node('input',null,{type:'checkbox','data-voice-remember':''}),rememberLabel=node('label',null,{class:'ai-advisor-remember'});rememberLabel.append(remember,document.createTextNode('记住我的选择（可在语音设置中撤销）'));consentView.append(rememberLabel);
    const agree = button('同意并开始', '同意本次远程音频处理', async () => {
      if (consentContext !== context || !installed || disposed || busy) return;
      if (context.policy !== JSON.stringify(voicePolicy())) { clearConsent(); announce('语音设置已变更，请重新核对并同意本次处理'); paintBusy(); return; }
      if(remember.checked){const ticket=operation,conversation=displayedConversation,consentedKey=modelConsentKey();clearConsent();try{const change=config=>{if(modelConsentKey()!==consentedKey)throw new Error('语音服务已变更，请重新核对授权');config.voice||={};config.voice.stt||={};if(mode==='browser')config.voice.stt.browserConsent=true;else config.voice.stt.rememberedModelConsent=consentedKey;};if(api.updateConfig)await api.updateConfig(change);else await api.updateData(d=>{change(d.config);return d;});}catch(error){onError(error);return;}if(!installed||disposed||ticket!==operation||modelConsentKey()!==consentedKey||conversation!==displayedConversation||launcher.getAttribute('aria-expanded')!=='true')return;}
      if (mode === 'model') startRecording(true); else startBrowserRecognition();
    }, { 'data-voice-consent': 'agree' });
    consentView.append(agree, button('不同意', '取消浏览器识别', () => { clearConsent(); announce(''); paintBusy(); }, { 'data-voice-consent': 'cancel' }));
    composer.append(consentView); paintBusy(); agree.focus();
  }
  function renderProposals(data){
    const current=data.activeConversationId||'default',visible=(data.proposals||[]).filter(p=>!p.hiddenFromChat&&(p.conversationId||'default')===current).map(p=>p.tool==='browser_confirm_action'&&p.status==='pending'&&api.browserApprovalAvailable?.(p.id)===false?{...p,status:'expired'}:p),fingerprint=JSON.stringify([current,visible,lastMessageFingerprint]);if(fingerprint===lastProposalFingerprint)return;lastProposalFingerprint=fingerprint;
    panel.querySelectorAll('.ai-advisor-proposal').forEach(el=>el.remove());proposalsView.replaceChildren();panel.querySelectorAll('[data-pending-card-origin]').forEach(el=>el.remove());
    for(const id of proposalNodes.keys())if(!visible.some(p=>p.id===id))proposalNodes.delete(id);
    const turns=(data.messages||[]).filter(m=>(m.conversationId||'default')===current);
    for(const proposal of visible){const schema=api.getTools?.().find(t=>t.function?.name===proposal.tool)?.function?.parameters;
      let owner=turns.find(m=>m.role==='assistant'&&(m.id===proposal.originMessageId||m.replyToMessageId===proposal.originMessageId));
      if(!owner){const at=turns.findIndex(m=>m.id===proposal.originMessageId);if(at>=0){for(let i=at+1;i<turns.length&&turns[i].role!=='user';i++)if(turns[i].role==='assistant'){owner=turns[i];break;}}}
      let target=owner?[...messages.querySelectorAll('[data-message-id]')].find(el=>el.dataset.messageId===owner.id):null;
      if(!target){target=node('article',null,{class:'ai-advisor-message','aria-label':'待完成顾问回复','data-pending-card-origin':proposal.originMessageId||''});messages.append(target);}
      const key=JSON.stringify(proposal),cached=proposalNodes.get(proposal.id);const card=cached?.key===key?cached.card:createAdvisorProposalCard(document,proposal,{schema,onApprove:()=>{chatPending=true;return perform(()=>api.decide(proposal.id,'approve'),'',undefined,true);},onCancel:()=>{chatPending=true;return perform(()=>api.decide(proposal.id,'cancel'),'',undefined,true);},onSave:args=>perform(()=>api.editProposal(proposal.id,args),'',undefined,true),onError});proposalNodes.set(proposal.id,{key,card});target.append(card);
    }
  }
  function referenceCard(reference,onRemove){const card=node('article',null,{class:'ai-advisor-reference','data-reference-card':''});const preview=button('',reference.label||reference.name||'预览引用',()=>previewReference(reference),{'data-reference-preview-open':''});const icon=node('span');icon.innerHTML=advisorIcon(reference.kind==='file'?'file':'book');preview.append(icon,node('strong',reference.label||reference.name||'引用'));card.append(preview);if(onRemove)card.append(iconButton('close','移除引用',onRemove,{'data-reference-remove':''}));return card;}
  function editUserMessage(message,card){
    if(busy||card.querySelector('[data-message-editor]'))return;
    const wrapper=node('section',null,{class:'ai-advisor-message-edit'}),editor=node('textarea',null,{'data-message-editor':'','aria-label':'编辑消息',rows:'4'});editor.value=message.text||'';
    const attached=clone(message.references||[]),created=new Set(),attachments=node('div',null,{class:'ai-advisor-message-references'});let loading=false,saving=false,closed=false;
    const clean=ids=>Promise.allSettled([...ids].map(id=>deleteAdvisorAttachment(id)));
    const finish=()=>{closed=true;wrapper.remove();void clean(created);};
    const refresh=()=>{attachments.replaceChildren();attached.forEach((r,i)=>attachments.append(referenceCard(r,()=>{if(loading||saving)return;attached.splice(i,1);refresh();})));};refresh();
    async function addFiles(files){
      if(loading||saving||closed)return;loading=true;add.disabled=true;save.disabled=true;const added=[];
      try{
        validateAttachmentBatch([...attached.filter(r=>r.kind==='file'),...files]);
        for(const file of files)added.push(await readAdvisorAttachment(file));
        if(closed||!wrapper.isConnected){await clean(added.map(r=>r.localId));return;}
        validateAttachmentBatch([...attached.filter(r=>r.kind==='file'),...added]);
        added.forEach(r=>created.add(r.localId));attached.push(...added);refresh();
      }catch(error){await clean(added.map(r=>r.localId));if(!closed)onError(error);}
      finally{loading=false;add.disabled=false;save.disabled=false;}
    }
    const add=button('添加附件','编辑消息添加附件',()=>{const picker=node('input',null,{type:'file',multiple:'',accept:'.txt,.md,.markdown,.json,.jsonl,.csv,.tsv,.log,.xml,.html,.htm,.css,.scss,.js,.mjs,.cjs,.jsx,.ts,.tsx,.py,.java,.c,.h,.cpp,.hpp,.cs,.go,.rs,.rb,.php,.swift,.kt,.kts,.sql,.sh,.bash,.ps1,.bat,.cmd,.yaml,.yml,.toml,.ini,.cfg,.conf,.tex,.rst,.r,.vue,.svelte,.ipynb,.docx,.xlsx,.pptx,.pdf,.png,.jpg,.jpeg,.webp,.gif'});picker.addEventListener('change',()=>{void addFiles([...picker.files]);},{once:true});picker.click();});
    const save=button('保存','保存消息编辑',()=>{if(loading||saving||closed||busy)return;saving=true;add.disabled=save.disabled=cancelEdit.disabled=true;editor.readOnly=true;void perform(()=>api.editMessage(message.id,editor.value,clone(attached)),'',()=>{attached.forEach(r=>created.delete(r.localId));finish();}).finally(()=>{saving=false;add.disabled=save.disabled=cancelEdit.disabled=false;editor.readOnly=false;});});
    const cancelEdit=button('取消','取消消息编辑',()=>{if(!saving)finish();});
    editor.addEventListener('paste',event=>{const files=[...(event.clipboardData?.files||[])];if(files.length){event.preventDefault();void addFiles(files);}});
    const actions=node('div',null,{class:'ai-advisor-message-editor-actions'});actions.append(add,save,cancelEdit);wrapper.append(editor,attachments,actions);card.append(wrapper);editor.focus();
  }
  function messageText(message){return (message.role==='user'?'你':'顾问')+'：'+(message.text||'')+(message.references?.length?'\n附件：'+message.references.map(r=>r.label||r.name||'引用').join('、'):'');}
  function copyMessage(message){return navigator.clipboard.writeText(message.text||'').then(()=>announce('已复制消息')).catch(onError);}
  function messageMenu(message,card){menu('消息操作',[{icon:'volume',label:'播报消息',action:()=>perform(()=>api.speak(message.text||'',{force:true}),'正在播报，可取消…')},{icon:'copy',label:'复制消息',action:()=>copyMessage(message)},{icon:'check',label:'多选消息',action:()=>{selectingMessages=true;selectedMessages.add(message.id);lastMessageFingerprint='';}}],card);}
  function renderSelection(visible){if(!selectingMessages)return;const bar=node('div',null,{class:'ai-advisor-selection','data-message-selection':''});const chosen=visible.filter(m=>selectedMessages.has(m.id)),text=chosen.map(messageText).join('\n\n');bar.append(node('span','已选 '+chosen.length+' 条'),button('复制','复制所选消息',()=>navigator.clipboard.writeText(text).then(()=>announce('已复制所选消息')).catch(onError)),button('删除','删除所选消息',()=>{if(chosen.length)confirmAction('删除所选消息','删除 '+chosen.length+' 条消息，已批准记录仍保留。',async()=>{await api.deleteMessages(chosen.map(m=>m.id));selectedMessages.clear();});}),button('分享','分享所选消息',()=>openPreview('分享所选消息',view=>{view.append(node('pre',text),button('复制','复制分享内容',()=>navigator.clipboard.writeText(text).catch(onError)),button('下载','下载所选消息',()=>downloadText(text,'顾问消息.md')));})),button('完成','退出多选',()=>{selectingMessages=false;selectedMessages.clear();lastMessageFingerprint='';render();}));messages.append(bar);}
  function renderMessages(data,current){
    const visible=(data.messages||[]).filter(m=>(m.conversationId||'default')===current),fingerprint=JSON.stringify([current,visible]);
    if(fingerprint!==lastMessageFingerprint){lastMessageFingerprint=fingerprint;messages.replaceChildren();renderSelection(visible);for(const message of visible){const role=String(message.role||'unknown');
      const group=node('section',null,{class:'ai-advisor-message-group'});
      if(message.workSummary?.length){const details=node('details',null,{class:'ai-advisor-work-summary'});details.append(node('summary','思考过程'));const list=node('ol');for(const step of message.workSummary)list.append(node('li',step.label));details.append(list);group.append(details);}
      const card=node('article',null,{class:'ai-advisor-message','data-message-role':role,'data-message-id':message.id||'',tabindex:'0'});card.setAttribute('aria-label',role==='user'?'你的消息':'顾问消息');card.append(renderAdvisorMarkdown(document,message.text||''));
      card.addEventListener('contextmenu',event=>{event.preventDefault();messageMenu(message,card);});card.addEventListener('keydown',event=>{if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')){event.preventDefault();messageMenu(message,card);}});
      if(selectingMessages){const check=node('input',null,{type:'checkbox','aria-label':'选择消息','data-message-select':message.id});check.checked=selectedMessages.has(message.id);check.addEventListener('change',()=>{check.checked?selectedMessages.add(message.id):selectedMessages.delete(message.id);lastMessageFingerprint='';render();});card.prepend(check);}
      if(message.knowledgeEvidence?.length){const sources=node('div',null,{class:'ai-advisor-message-references','data-knowledge-evidence':''});for(const evidence of message.knowledgeEvidence)sources.append(referenceCard({kind:'knowledge-quote',docId:evidence.docId,name:evidence.name,snapshot:evidence}));card.append(sources);}
      if(message.references?.length){const attached=node('div',null,{class:'ai-advisor-message-references'});for(const reference of message.references)attached.append(referenceCard(reference));card.append(attached);}
      for(const view of message.knowledgeViews||[]){const label=(view.name||'知识库文件')+' · '+(view.type==='knowledge-annotations'?'查看批注（'+(view.count||1)+'）':'查看修改建议');const link=button(label,label,()=>{if(embedded)window.dispatchEvent(new CustomEvent('knowledge-open-result',{detail:view}));else{window.v1OpenKnowledgeBase?.();const frame=document.querySelector('#knowledge-workspace-frame');let delivered=false;const open=()=>{if(delivered)return;delivered=true;frame?.contentWindow?.dispatchEvent(new CustomEvent('knowledge-open-result',{detail:view}));};const ready=()=>{if(frame?.contentWindow?.knowledgeWorkspace)open();else frame?.contentWindow?.addEventListener('knowledge-workspace-ready',open,{once:true});};ready();if(!delivered)frame?.addEventListener('load',ready,{once:true});}},{'data-knowledge-result':view.docId});card.append(link);}
      for(const artifact of message.artifacts||[]){const download=button(artifact.name||'生成文件','下载 '+(artifact.name||'生成文件'),async()=>{try{const blob=await getAttachmentBlob(artifact.localId);if(!blob)throw new Error('本机文件已不可用');const url=URL.createObjectURL(blob),a=node('a',null,{href:url,download:artifact.name||'生成文件'});a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(error){onError(error);}},{'data-message-artifact':artifact.id||artifact.localId});card.append(download);}
      if(message.searchSources?.length){const sources=node('details',null,{class:'ai-advisor-search-sources'});sources.append(node('summary','参考来源'));for(const source of message.searchSources){try{const url=new URL(source.url);if(!['https:','http:'].includes(url.protocol))continue;sources.append(node('a',source.title||url.hostname,{href:url.href,target:'_blank',rel:'noopener noreferrer'}));}catch{}}card.append(sources);}
      const actions=node('div',null,{class:'ai-advisor-message-actions'}),add=(icon,label,action,name)=>actions.append(iconButton(icon,label,action,{'data-message-action':name,...(name==='speak'?{'data-message-speak':''}:{})}));
      add('volume','播报此消息',()=>perform(()=>api.speak(String(message.text||''),{force:true}),'正在播报，可取消…'),'speak');add('copy','复制消息',()=>copyMessage(message),'copy');
      if(role==='user'){add('edit','编辑消息',()=>editUserMessage(message,card),'edit');add('refresh','重新发送此消息',()=>{if(busy)return;chatPending=true;perform(()=>api.retryMessage(message.id),'');},'retry');add('trash','删除消息',()=>confirmAction('删除消息','删除此消息，并取消由它产生的待确认提案。',()=>api.deleteMessage(message.id)),'delete');}
      else if(role==='assistant')add('refresh','重新思考',()=>{if(busy)return;chatPending=true;perform(()=>api.retryAssistantMessage(message.id),'');},'rethink');
      card.append(actions);group.append(card);messages.append(group);
    }}
    messages.querySelector('[data-advisor-thinking]')?.remove();if(chatPending&&busy&&(!api.getProgress?.()||(api.getProgress().conversationId||current)===current)){messages.querySelector('.ai-advisor-empty')?.remove();const thinking=node('article',null,{'data-advisor-thinking':'',class:'ai-advisor-thinking',role:'status'});thinking.append(node('strong','思考中'),node('span','•••',{class:'ai-advisor-thinking-dots','aria-hidden':'true'}));const progress=api.getProgress?.(),steps=progress?.steps||[];if(steps.length){const list=node('ol');for(const step of steps.slice(-5))list.append(node('li',step.label));thinking.append(list);}messages.append(thinking);}
    if(!visible.length&&!chatPending&&!messages.querySelector('.ai-advisor-empty')){const empty=node('div',null,{class:'ai-advisor-empty'});empty.innerHTML=advisorIcon('sparkles');empty.append(node('h3','把想法变成下一步'),node('p','聊聊目标、引用一份报告，或一起安排今天。'));messages.append(empty);}
  }
  
  function render() {
    if (!installed || !panel) return;
    const stick=body.scrollHeight-body.scrollTop-body.clientHeight<70;const data = api.getData() || {};
    const current=data.activeConversationId||'default';if(displayedConversation!==current){selectedMessages.clear();selectingMessages=false;if(voiceSession){cancel();announce('已切换对话；麦克风已关闭，本次语音识别已取消');}else clearConsent();if(displayedConversation)conversationDrafts.set(displayedConversation,{text:input.value,references});const draft=conversationDrafts.get(current);input.value=draft?.text||'';references=draft?.references||[];displayedConversation=current;}
    const policy = voicePolicy(data), fingerprint = JSON.stringify(policy);
    if (voiceSession && voiceSession.policy !== fingerprint) revokeChangedVoice();
    else if (consentContext && consentContext.policy !== fingerprint) { clearConsent(); announce('语音设置已变更，请重新核对并同意本次处理'); }
    const focusedCardControl=document.activeElement?.closest('.ai-advisor-proposal')?document.activeElement:null;
    renderMessages(data,current);
    if(!titleEditing)panel.querySelector('[data-advisor-drag]').textContent=data.conversations?.find(c=>c.id===current)?.title||data.config?.advisorName||'知星顾问';
    
  modelButton.replaceChildren();const brain=node('span',null,{class:'ai-advisor-model-symbol'});brain.innerHTML=advisorIcon('brain');modelButton.append(brain,node('span',data.config?.model||'选择模型'),node('span','⌄'));
    const usage=advisorUsageView(data);if(data.usage?.account?.status==='available'&&usage.ratio===null&&/余额|剩余|过期/.test(usage.label))modelButton.append(node('small',usage.label,{class:'ai-advisor-usage-label'}));modelButton.title=(data.config?.model||'选择模型')+(data.usage?.account?' · '+usage.label+' · '+(data.usage.account.observedAt||''):'');
    if(usage.ratio!==null){brain.dataset.usageRatio=String(usage.ratio);brain.style.background=`conic-gradient(var(--accent,#53B559) ${usage.ratio*360}deg, var(--soft-line,#e2ded2) 0deg)`;brain.style.borderRadius='50%';brain.style.padding='4px';brain.title=(data.config?.authMode==='chatgpt'?'账户共享套餐':'当前密钥')+'剩余 '+Math.round(usage.ratio*100)+'% · '+usage.label;brain.setAttribute('aria-label',brain.title);}

    const pluginTask=data.conversations?.find(c=>c.id===current)?.task==='plugin-create';
    panel.toggleAttribute('data-plugin-creation-task',pluginTask);modeButton.disabled=pluginTask;
    panel.querySelector('#ai-advisor-attach').disabled=pluginTask;
    if(selectedMode==='browser'&&!api.browserConnected?.())selectedMode='conversation';
    const scope=panel.querySelector('[data-browser-target]'),target=api.getProgress?.()?.browserSite;if(scope){scope.hidden=!target;scope.textContent=target?'目标网站 · '+target:'';}
    input.placeholder=pluginTask?'填写插件名称、用途和功能…':selectedMode==='report'?'添加报告引用，说明想分析的问题…':selectedMode==='plan'?'告诉我目标、可用时间与当前进度…':selectedMode==='browser'?'说明要在当前网页完成的操作…':'聊聊今天的学习与想法…';
    modeButton.innerHTML=advisorIcon(pluginTask?'sparkles':selectedMode==='report'?'chart':selectedMode==='plan'?'calendar':selectedMode==='browser'?'link':'chat');modeButton.title='当前功能：'+(pluginTask?'制作插件':{conversation:'对话',report:'报告分析',plan:'学习计划',browser:'使用当前网页'}[selectedMode]);
    modeButton.setAttribute('aria-label',pluginTask?'制作插件任务':'选择功能或模式');
    if(pluginTask){const empty=messages.querySelector('.ai-advisor-empty');if(empty){empty.querySelector('h3').textContent='制作你的插件';empty.querySelector('p').textContent='补充需求后发送，生成结果将保存到个人区。';}}
    const configuredMode = data.config?.voice?.stt?.mode || 'off';
    if (lastVoiceConfig !== configuredMode) { voiceMode.value = ['browser', 'model'].includes(configuredMode) ? configuredMode : 'off'; lastVoiceConfig = configuredMode; }
    voiceMode.querySelector('option[value="model"]').disabled = !modelVoiceReady(policy);
    voiceMode.title = modelVoiceReady(policy) ? '语音转写方式' : '模型识别需先在顾问设置启用并配置 endpoint 与 model；浏览器识别可按本次同意使用';
    renderProposals(data);if(focusedCardControl?.isConnected)focusedCardControl.focus({preventScroll:true}); renderReferences(); renderDrafts(); paint(); paintBusy();if(stick&&chatPending)body.scrollTop=body.scrollHeight;
  }
  function mount() {
    lastVoiceConfig = Symbol('initial voice config');
    lastProposalFingerprint = Symbol('initial proposals');
    root = node('div', null, { 'data-ai-advisor-root': '' }); root.append(node('style', advisorWindowStyles+advisorCardStyles));
    launcher = iconButton('sparkles', '打开顾问；方向键移动，Shift 微调', event => {
      if (suppressLauncherClick && event.detail > 0) { suppressLauncherClick = false; return; }
      suppressLauncherClick = false;if(pageMode){open();return;}if(launcher.getAttribute('aria-expanded')==='true')close();else open();
    }, { id: 'ai-advisor-launcher', 'aria-controls': 'ai-advisor-window', 'aria-expanded': 'false' });
    panel = node('section', null, { id: 'ai-advisor-window', role: 'dialog', 'aria-label': '全局顾问', 'aria-modal': 'false' }); panel.hidden = true;
    const header = node('header', null, { class: 'ai-advisor-header' }), titleLine = node('div', null, { class: 'ai-advisor-title-line' });
    const dragHandle = button('知星顾问', '移动窗口；方向键移动，Shift 微调', () => {}, { 'data-advisor-drag': '' });
    listen(dragHandle,'dblclick',editConversationTitle);
    titleLine.append(iconButton('chat','选择聊天对话',showConversations,{'data-advisor-action':'conversations'}),dragHandle,iconButton('plus','新建对话',()=>perform(async()=>{await api.createConversation?.();render();input.focus();},'正在新建对话…'),{'data-advisor-action':'new'}),iconButton('settings','AI 顾问设置',()=>showSettings(),{'data-advisor-action':'settings'}),iconButton('minus','最小化',()=>{geometry.minimized=true;paint();persist();},{'data-advisor-action':'minimize'}),iconButton('maximize','最大化或恢复浮动',()=>{if(geometry.maximized)restore();else{geometry.maximized=true;geometry.minimized=false;paint();persist();}},{'data-advisor-action':'maximize'}),iconButton('close','关闭窗口',close,{'data-advisor-action':'close'}));header.append(titleLine);
    popover=node('div',null,{class:'ai-advisor-popover',role:'region','aria-label':'顾问操作菜单'});popover.hidden=true;
    body = node('div', null, { class: 'ai-advisor-body' });
    messages = node('div', null, { id: 'ai-advisor-messages', role: 'log', 'aria-live': 'polite', 'aria-relevant': 'additions text', 'aria-label': '顾问聊天记录' });
    referencesView = node('div', null, { id: 'ai-advisor-references', 'aria-label': '独立引用' });
    proposalsView = node('div', null, { id: 'ai-advisor-proposals', 'aria-label': '修改提案预览' }); body.append(messages, proposalsView);
    draftsView = node('div', null, { id: 'ai-advisor-pending-drafts', 'aria-label': '未自动发送的待发送草稿' }); body.prepend(draftsView);
    composer = node('form', null, { class: 'ai-advisor-composer', 'aria-label': '顾问输入' });
    input = node('textarea', null, { id: 'ai-advisor-input', rows: '2', 'aria-label': '给顾问的消息',placeholder:'聊聊今天的学习与想法…' });
    status = node('div', '', { id: 'ai-advisor-status', role: 'status', 'aria-live': 'polite' });
    const controls = node('div', null, { class: 'ai-advisor-actions' });
    sendButton = iconButton('send', '发送消息', send, { id: 'ai-advisor-send' });
    stopButton = iconButton('stop', '取消当前异步请求', cancel, { id: 'ai-advisor-stop' });
    voiceButton = iconButton('mic', '选择语音输入方式；录音时点击停止', ()=>{if(voiceSession)voice();else showVoiceChoices();}, { id: 'ai-advisor-voice' });
    voiceMode = node('select', null, { id: 'ai-advisor-voice-mode', 'aria-label': '语音转写方式' });
    voiceMode.append(node('option', '关闭语音输入', { value: 'off' }), node('option', '浏览器识别', { value: 'browser' }), node('option', '接入的 STT 模型', { value: 'model' }));
    listen(voiceMode, 'change', () => {
      if (voiceSession) cancel(); else clearConsent();
      if (voiceMode.value === 'model' && !modelVoiceReady()) announce('请先在顾问设置启用 STT 模型并配置识别 endpoint 与 model；当前不会请求麦克风', true);
      else if(voiceMode.value!=='off')voice();
      paintBusy();
    });
    voiceMode.hidden=true;const voiceStorage=node('div',null,{hidden:''});voiceStorage.append(voiceMode);
    const attach=iconButton('attach','添加文件或内部资料',showAttachments,{id:'ai-advisor-attach'}),spacer=node('span',null,{class:'ai-advisor-spacer'});
    controls.append(attach,spacer,voiceButton,sendButton,stopButton);const inputBox=node('div',null,{class:'ai-advisor-input-box'});inputBox.append(input,controls);
    const footer=node('div',null,{class:'ai-advisor-composer-footer'});modelButton=button('','选择模型与用量',showModels,{id:'ai-advisor-model'});modeButton=iconButton('chat','选择功能或模式',showModes,{id:'ai-advisor-mode'});footer.append(modelButton,modeButton);const browserTarget=node('small',null,{'data-browser-target':'',role:'status'});browserTarget.hidden=true;browserTarget.style.overflowWrap='anywhere';composer.append(browserTarget,referencesView,inputBox,footer,status,voiceStorage);
    listen(composer, 'submit', event => { event.preventDefault(); send(); });
    listen(input,'paste',event=>{const files=[...(event.clipboardData?.files||[])];if(files.length){event.preventDefault();attachFiles(files).catch(onError);}});
    listen(input, 'keydown', event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); send(); } });
    panel.append(header, body, composer,popover);
    for (const direction of (embedded?[]:['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'])) {
      const handle = button('', '调整窗口尺寸 ' + direction + '；方向键调整，Shift 微调', () => {}, { class: 'ai-advisor-resize', 'data-advisor-resize': direction });
      panel.append(handle); bindGeometry(handle, direction);
    }
    if(!embedded){bindGeometry(dragHandle, 'move'); bindGeometry(launcher, 'launcher');}else{root.dataset.advisorEmbedded='';launcher.hidden=true;panel.setAttribute('role','region');panel.setAttribute('aria-label','知识库顾问');dragHandle.setAttribute('aria-label','对话名称；双击重命名');dragHandle.title='对话名称；双击重命名';for(const button of titleLine.querySelectorAll('[data-advisor-action=minimize],[data-advisor-action=maximize]'))button.remove();}
    listen(panel, 'keydown', event => { if (event.key === 'Escape') { event.preventDefault();if(previewView){closePreview();input.focus();}else if(!popover.hidden){popover.hidden=true;menuAnchor?.focus();}else close(); } });
    dockPreview=node('div',null,{class:'ai-advisor-dock-preview','aria-hidden':'true',hidden:''});listen(document,'pointerdown',event=>{if(!popover.contains(event.target)&&!menuAnchor?.contains(event.target))popover.hidden=true;});
    if(!embedded)listen(window,'mindstellar-page-changed',()=>{if(pageHost?.classList.contains('active'))openPage();});
    listen(window, 'resize', paint); root.append(dockPreview,launcher, panel); (options.embeddedHost||document.body).append(root);usageTimer=setInterval(()=>{refreshUsage();if(installed&&!panel.hidden)render();},60000); render();
  }
  function open({ reference, text, preservePage = false } = {}) {
    if (!installed || disposed) return false;
    if(pageMode && !preservePage){geometry.maximized=false;geometry.dock='none';setPageMode(false);if(pageHost?.classList.contains('active'))options.onLeavePage?.();}
    if (reference != null) { try { references.push(freeze(clone(reference))); } catch (error) { onError(error); return false; } }
    if (text != null) input.value = String(text);
    const wasClosed=panel.hidden||launcher.getAttribute('aria-expanded')==='false';geometry.minimized = false; panel.hidden = false; launcher.setAttribute('aria-expanded', 'true'); render();if(wasClosed)animateWindow(true);void refreshUsage();input.focus(); return true;
  }
  function setPageMode(value){
    pageMode=value;windowAnimation?.cancel();panel.toggleAttribute('data-advisor-page',value);
    panel.setAttribute('role',value?'region':'dialog');panel.setAttribute('aria-label',value?'AI 顾问会话':'全局顾问');
    (value?pageHost:root).append(panel);
    for(const control of panel.querySelectorAll('[data-advisor-action=minimize],[data-advisor-action=maximize],[data-advisor-resize]'))control.hidden=value;
    const title=panel.querySelector('[data-advisor-drag]');title.setAttribute('aria-label',value?'对话名称；双击重命名':'移动窗口；方向键移动，Shift 微调');title.title=title.getAttribute('aria-label');
    launcher.setAttribute('aria-expanded',String(!value&&!panel.hidden));
  }
  function openPage(){
    if(!installed||disposed||embedded)return false;
    if(!pageHost){pageHost=node('main',null,{id:'page-ai-advisor',class:'page','aria-label':'AI 顾问'});document.body.append(pageHost);}
    setPageMode(true);panel.hidden=false;render();void refreshUsage();return true;
  }
  async function submit(options = {}) {
    if (!installed || disposed) return;
    if (busy) {
      let draft;
      try { draft = retainDraft(options.text, options.reference == null ? [] : [options.reference]); }
      catch (error) { onError(error); throw error; }
      open(); body.scrollTop = 0;
      announce('顾问正在处理当前请求；新内容已保留为待发送草稿，完成或取消后可载入，不会自动发送');
      return { status: 'queued', draftId: draft.id };
    }
    if (!open(options)) return;
    return send();
  }
  function unmount() {
    const wasBusy=busy||!!voiceSession;
    clearInterval(usageTimer);closePreview();lastMessageFingerprint='';proposalNodes.clear();selectedMessages.clear();selectingMessages=false;
    operation++; busy = false;
    clearConsent(); releaseVoice(voiceSession, true); voiceSession = null;
    if(!embedded||wasBusy)stopApi();
    if (gesture) { try { gesture.el.releasePointerCapture(gesture.id); } catch {} gesture = null; }
    cleanup.forEach(remove => remove()); cleanup = [];
    if(pageHost?.classList.contains('active'))options.onLeavePage?.();
    pageHost?.remove();pageHost=null;pageMode=false;root?.remove();
    root = launcher = panel = status = draftsView = null; references = []; pendingDrafts = [];
  }
  function setInstalled(value) {
    if (disposed || installed === Boolean(value)) return;
    installed = Boolean(value); if (installed) mount(); else unmount();
  }
  function dispose() { if (disposed) return; if (installed) { installed = false; unmount(); } disposed = true; }
  async function locateSearchResult(result) {
    if (!installed || disposed) throw new Error('AI 顾问已停用，请先启用');
    if (panel?.querySelector('[data-message-editor]') || titleEditing) throw new Error('请先保存或取消当前未保存的编辑');
    const data = api.getData(), conversationId = result.kind === 'conversation' ? result.id : result.parentId;
    if (!data.conversations?.some(c => c.id === conversationId)) throw new Error('会话已删除，请刷新搜索');
    if (result.kind === 'message' && !data.messages?.some(m => m.id === result.id && (m.conversationId || 'default') === conversationId)) throw new Error('消息已删除，请刷新搜索');
    await api.selectConversation(conversationId);
    open(); render();
    const target = result.kind === 'message' ? [...messages.querySelectorAll('[data-message-id]')].find(el => el.dataset.messageId === result.id) : panel.querySelector('[data-advisor-drag]');
    if (!target) throw new Error('消息定位尚未就绪，请刷新后重试');
    target.classList.add('global-search-highlight'); target.scrollIntoView({block:'center'}); target.focus?.({preventScroll:true});
    setTimeout(() => target.classList.remove('global-search-highlight'), 6000);
    return true;
  }
  return { open, openPage, close, submit, render, setInstalled, dispose, locateSearchResult };
}
