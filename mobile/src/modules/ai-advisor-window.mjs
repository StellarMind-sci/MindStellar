import { advisorWindowStyles } from './ai-advisor-window-styles.mjs';
import { advisorIcon, readAdvisorFile, advisorUsageView } from './ai-advisor-ui.mjs';
import { advisorError } from './ai-advisor-errors.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
const finite = (value, fallback) => typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));
const docks = ['none', 'left', 'right', 'bottom'];

/** UI-only adapter. getData/updateData refer to state.aiAdvisor, never the whole business state. */
export function initializeAdvisorWindow(api) {
  let installed = false, disposed = false, root, launcher, panel, body, composer, input, status, messages, referencesView, proposalsView, draftsView, popover, modelButton, modeButton, dockPreview;
  let references = [], cleanup = [], gesture, suppressLauncherClick = false, writeQueue = Promise.resolve();
  let busy = false, operation = 0, sendButton, stopButton;
  let voiceButton, voiceMode, consentView, consentContext, voiceSession, lastVoiceConfig, lastProposalFingerprint;
  let pendingDrafts = [], nextDraftId = 0;
  const conversationDrafts=new Map();let displayedConversation,selectedMode='conversation',windowAnimation;
  let cachedModelGroups=[];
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
  function menu(title,rows){
    popover.replaceChildren(node('strong',title));popover.hidden=false;
    for(const row of rows){const item=iconButton(row.icon||'chat',row.label,async()=>{popover.hidden=true;try{await row.action?.();render();}catch(error){onError(error);}},row.attrs||{});item.append(node('span',row.label));popover.append(item);}
  }
  async function switchConversation(id){
    if(!api.selectConversation)return;
    await api.selectConversation(id);render();input.focus();
  }
  function showConversations(){const data=api.getData();menu('对话',[
    {icon:'plus',label:'新建对话',action:async()=>{await api.createConversation?.();},attrs:{'data-conversation-new':''}},
    ...(data.conversations||[]).map(c=>({label:c.title,action:()=>switchConversation(c.id),attrs:{'data-conversation-id':c.id,'aria-current':String(c.id===data.activeConversationId)}}))
  ]);}
  function showSettings(tab){panel.hidden=true;launcher.setAttribute('aria-expanded','false');api.openSettings?.(tab);}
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
    menu('选择模型',[{icon:'settings',label:'管理连接',action:()=>showSettings('connection'),attrs:{'data-advisor-manage-connections':''}}]);
    const label=node('label','提供方与连接'),select=node('select',null,{'data-advisor-model-picker':'','aria-label':'选择已保存连接的模型'}),note=node('p','正在读取缓存模型目录…',{'data-advisor-model-picker-status':'',role:'status','aria-live':'polite'});
    label.append(select);popover.insertBefore(label,popover.querySelector('button'));label.after(note);fillModelChooser(select,cachedModelGroups);
    const current=()=>installed&&!disposed&&select.isConnected&&popover.contains(select)&&!popover.hidden&&!panel.hidden;
    select.addEventListener('change',()=>{
      const option=select.selectedOptions[0];if(busy||!current()||!option?.dataset.connectionId||typeof api.selectConnection!=='function')return;
      const connectionId=option.dataset.connectionId,model=option.dataset.model;popover.hidden=true;
      perform(async()=>{try{const result=await api.selectConnection({connectionId,model});if(result?.error||result?.configured===false)throw safeModelError(result.error||'not_configured');return result;}catch(error){throw safeModelError(error);}},'正在切换已保存连接与模型…');
    });
    if(typeof api.modelCatalog!=='function'){note.textContent='模型缓存暂不可用，请打开管理连接。';return;}
    try{
      const result=await api.modelCatalog({refresh:false});if(!current())return;if(result?.error)throw safeModelError(result.error);
      cachedModelGroups=Array.isArray(result?.groups)?result.groups:[];const count=fillModelChooser(select,cachedModelGroups);
      note.textContent=count?'来自已保存连接的缓存模型；切换不发测试请求。':'暂无缓存模型，请在管理连接中填写模型 ID 或主动刷新。';
      if(!busy)select.focus();
    }catch(error){if(current()){fillModelChooser(select,cachedModelGroups);note.textContent='目录读取失败，保留已有缓存；可打开管理连接。'+safeModelError(error).message;}}
  }
  async function attachFiles(files){
    const attached=[];for(const file of files)attached.push(await readAdvisorFile(file));
    const all=[...references,...attached].filter(r=>r.kind==='file');if(all.length>5)throw new Error('最多添加 5 个外部文件');
    if(all.reduce((n,r)=>n+r.text.length,0)>100000)throw new Error('附件文本合计不能超过 100000 字符');
    references.push(...attached.map(r=>freeze(r)));renderReferences();announce('已添加文件；发送消息时才会传给当前模型');
  }
  function showAttachments(){menu('添加引用或文件',[
    ...(api.listReferenceSources?.()||[]).map(r=>({icon:r.kind==='timetable'?'calendar':r.kind==='knowledge'?'book':'chart',label:r.label||'报告',action:()=>{references.push(freeze(clone(r)));renderReferences();}})),
    {icon:'file',label:'选择外部文件',action:()=>{const picker=node('input',null,{type:'file',accept:'.txt,.md,.markdown,.json,.csv',multiple:''});picker.addEventListener('change',()=>attachFiles([...picker.files]).catch(onError),{once:true});picker.click();}}
  ]);}
  function showModes(){menu('本次功能',[
    {icon:'chat',label:'对话',action:()=>{selectedMode='conversation';input.placeholder='聊聊今天的学习与想法…';}},
    {icon:'chart',label:'报告分析',action:()=>{selectedMode='report';input.placeholder='添加报告引用，说明想分析的问题…';}},
    {icon:'calendar',label:'学习计划',action:()=>{selectedMode='plan';input.placeholder='告诉我目标、可用时间与当前进度…';}},
    {icon:'mic',label:'语音输入方式',action:()=>{popover.replaceChildren(node('strong','本次语音输入方式'),voiceMode);popover.hidden=false;voiceMode.hidden=false;}}
  ]);}
  function animateWindow(opening){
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
    announce(error?.message || String(error), true);
    try { api.onError?.(error); } catch { /* An error observer must not break cleanup. */ }
  }
  function persist() {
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
    for (const handle of panel.querySelectorAll('[data-advisor-resize]')) handle.hidden = geometry.minimized || geometry.maximized || geometry.dock !== 'none';
  }
  function restore() { geometry.dock = 'none'; geometry.maximized = geometry.minimized = false; paint(); persist(); }
  function close() { if (busy || consentView) cancel();popover.hidden=true; const animation=animateWindow(false);const target=panel;if(animation)animation.finished.then(()=>{if(launcher?.getAttribute('aria-expanded')==='false')target.hidden=true;}).catch(()=>{});else panel.hidden=true; launcher.setAttribute('aria-expanded', 'false'); launcher.focus(); }
  function modify(kind, dx, dy, base) {
    if (kind === 'launcher') {
      const v = viewport(); geometry.launcher = { x: clamp(base.x + dx, 0, v.width - 48), y: clamp(base.y + dy, 0, v.height - 48) };
    } else if (kind === 'move') {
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
  function renderReferences() {
    referencesView.replaceChildren();
    references.forEach((reference, index) => {
      const card = node('article', null, { class: 'ai-advisor-reference' });
      const detail=node('details'),summary=node('summary',reference.label||reference.name||'报告引用');detail.append(summary,node('pre',JSON.stringify(reference,null,2)));card.append(detail,iconButton('close','移除引用',()=>{references.splice(index,1);renderReferences();},{'data-reference-remove':index}));
      referencesView.append(card);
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
      for (const reference of draft.references) card.append(node('pre', JSON.stringify(reference, null, 2)));
      draftsView.append(card);
    }
  }
  function paintBusy() {
    if (!panel) return;
    panel.setAttribute('aria-busy', String(busy)); sendButton.disabled = busy;sendButton.hidden=busy;stopButton.hidden=!busy&&!consentView;
    stopButton.disabled = !busy && !consentView;
    voiceMode.disabled = busy;
    modelButton.disabled = busy;
    const modelSelect=popover.querySelector('[data-advisor-model-picker]');if(modelSelect)modelSelect.disabled=busy||modelSelect.options.length<=1||typeof api.selectConnection!=='function';
    voiceButton.disabled = busy && !voiceSession?.recording && !voiceSession?.recognition;
    voiceButton.innerHTML=advisorIcon(voiceSession?.recording||voiceSession?.recognition?'stop':'mic');voiceButton.title=voiceSession?.recording||voiceSession?.recognition?'停止并转写':'语音输入';
    for (const control of proposalsView.querySelectorAll('button, textarea')) control.disabled = busy;
    for (const control of draftsView.querySelectorAll('button')) control.disabled = busy;
  }
  async function perform(action, pending, complete) {
    if (busy || !installed || disposed) return;
    const ticket = ++operation; busy = true; announce(pending); paintBusy();
    try {
      const result = await action();
      if (ticket !== operation || !installed || disposed) return;
      complete?.(result); render(); announce('已返回，请核对记录与提案状态');
    } catch (error) {
      if (ticket === operation && installed && !disposed) { render(); onError(error); }
    } finally {
      if (ticket === operation) { busy = false; paintBusy(); }
    }
  }
  function cancel() {
    operation++; busy = false;
    clearConsent(); releaseVoice(voiceSession, true); voiceSession = null;
    stopApi();
    paintBusy(); announce('已取消当前请求；已有提案状态以记录为准');
  }
  function stopApi() {
    try { Promise.resolve(api.stop?.()).catch(onError); } catch (error) { onError(error); }
  }
  function send() {
    const text = input.value.trim();
    if (!text || busy) return;
    const attached = Object.freeze(references.slice());
    const conversation=displayedConversation;
    return perform(() => api.send(text, attached), '顾问正在回复，可取消…', () => {
      if(conversation!==displayedConversation){const draft=conversationDrafts.get(conversation);if(draft?.text.trim()===text)draft.text='';if(draft)draft.references=draft.references.filter(r=>!attached.includes(r));return;}
      if (input.value.trim() === text) input.value = '';
      references = references.filter(reference => !attached.includes(reference));
    });
  }
  function voicePolicy(data = api.getData() || {}) {
    const voice = data.config?.voice || {}, stt = voice.stt || {};
    return { mode: stt.mode || 'off', consent: stt.consent === true, endpoint: stt.baseUrl || '', model: stt.model || '', provider: stt.provider || '', protocol: stt.protocol || '', region: stt.region || '', language: voice.language || 'zh-CN' };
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
    const session = { conversationId:displayedConversation, ticket: ++operation, policy: JSON.stringify(voicePolicy()) }; voiceSession = session; busy = true;
    try {
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      session.recognition = new Recognition();
      const recognition = session.recognition, language = api.getData()?.config?.voice?.language || 'zh-CN';
      recognition.lang = language; recognition.continuous = false; recognition.interimResults = false;
      recognition.onresult = event => {
        if (!currentVoice(session)) return;
        const parts = [];
        for (let index = event.resultIndex || 0; index < event.results.length; index++) {
          if (event.results[index].isFinal !== false) parts.push(event.results[index][0]?.transcript || '');
        }
        const text = parts.join(' ').trim();
        if (text) transcribe({ browser: { text, language } }, session);
      };
      recognition.onerror = event => failVoice(session, new Error('浏览器识别失败：' + (event.error || '未知错误')));
      recognition.onend = () => {
        if (!currentVoice(session) || session.submitting) return;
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
      else requestVoiceConsent('model');
      return;
    }
    if (!window.SpeechRecognition && !window.webkitSpeechRecognition) { announce('此浏览器不支持语音识别；可选择自定义 STT 或手动输入', true); return; }
    requestVoiceConsent('browser');
  }
  function requestVoiceConsent(mode) {
    clearConsent();
    const context = { mode, policy: JSON.stringify(voicePolicy()) }; consentContext = context;
    consentView = node('section', null, { id: 'ai-advisor-voice-consent', 'aria-label': '浏览器语音隐私说明' });
    consentView.append(node('p', mode === 'model'
      ? '录音停止后，音频将发送到你配置的 STT 模型服务，该服务可能在远程处理音频。是否同意本次录音与转写？'
      : '浏览器语音识别可能将音频发送到浏览器厂商的远程服务，并非纯本地处理。是否同意本次识别？自定义 STT 则发送到你配置的服务。'));
    const agree = button('同意本次并开始', '同意本次远程音频处理', () => {
      if (consentContext !== context || !installed || disposed || busy) return;
      if (context.policy !== JSON.stringify(voicePolicy())) { clearConsent(); announce('语音设置已变更，请重新核对并同意本次处理'); paintBusy(); return; }
      if (mode === 'model') startRecording(true); else startBrowserRecognition();
    }, { 'data-voice-consent': 'agree' });
    consentView.append(agree, button('不同意', '取消浏览器识别', () => { clearConsent(); announce('未启动识别'); paintBusy(); }, { 'data-voice-consent': 'cancel' }));
    composer.append(consentView); paintBusy(); agree.focus();
  }
  function validateArgs(text) {
    if (text.length > 100000) throw new Error('参数 JSON 过大');
    const args = JSON.parse(text);
    if (!args || Array.isArray(args) || typeof args !== 'object') throw new Error('参数必须是 JSON 对象');
    const check = value => {
      if (!value || typeof value !== 'object') return;
      for (const [key, child] of Object.entries(value)) {
        if (['__proto__', 'prototype', 'constructor'].includes(key)) throw new Error('参数包含不安全字段');
        check(child);
      }
    };
    check(args); return args;
  }
  function renderProposals(data) {
    const current=data.activeConversationId||'default',visible=(Array.isArray(data.proposals)?data.proposals:[]).filter(p=>(p.conversationId||'default')===current);const fingerprint = JSON.stringify([current,visible]);
    // Polling/chat refreshes must not throw away an unsaved editor or its focus.
    if (fingerprint === lastProposalFingerprint) return;
    lastProposalFingerprint = fingerprint;
    proposalsView.replaceChildren();
    const labels = { pending: '待批准 · 尚未执行', applied: '已执行（以领域记录为准）', approved: '已应用 · 用户批准', cancelled: '已取消', rejected: '已拒绝', conflict: '快照冲突 · 未执行', failed: '执行失败' };
    for (const proposal of visible) {
      const card = node('article', null, { class: 'ai-advisor-proposal', 'data-proposal-id': proposal.id });
      const metadata = node('div', null, { class: 'ai-advisor-proposal-meta' });
      metadata.append(node('span', labels[proposal.status] || '状态：' + proposal.status), node('span', '操作：' + proposal.tool));
      card.append(node('strong', proposal.summary || '修改提案'), metadata);
      if (proposal.status === 'pending') {
        const actions = node('div', null, { class: 'ai-advisor-actions' });
        actions.append(button('√ 批准', '批准此提案', () => perform(() => api.decide(proposal.id, 'approve'), '正在核对快照并提交批准…'), { 'data-proposal-action': 'approve' }), button('× 取消', '取消此提案，不修改业务数据', () => perform(() => api.decide(proposal.id, 'cancel'), '正在取消提案…'), { 'data-proposal-action': 'cancel' }));
        actions.append(button('✏ 编辑', '编辑提案参数 JSON', () => {
          if (busy || card.querySelector('.ai-advisor-editor')) return;
          const label = node('label', '参数 JSON（保存仅刷新预览，仍需 √ 批准）'), editor = node('textarea', null, { class: 'ai-advisor-editor', rows: 4, 'aria-label': '提案参数 JSON' });
          editor.value = JSON.stringify(proposal.args || {}, null, 2); label.append(editor);
          const save = button('保存预览', '保存编辑参数并重新预览', () => {
            let args; try { args = validateArgs(editor.value); } catch (error) { onError(error); return; }
            perform(() => api.editProposal(proposal.id, args), '正在重新生成提案预览…');
          }, { 'data-proposal-save': '' });
          const dismiss = button('放弃编辑', '放弃参数编辑', () => { label.remove(); save.remove(); dismiss.remove(); });
          card.append(label, save, dismiss); editor.focus();
        }, { 'data-proposal-action': 'edit' }));
        card.append(actions);
      }
      card.append(node('h4', '修改前 · 当前快照'), node('pre', JSON.stringify(proposal.before ?? null, null, 2), { 'data-proposal-before': '' }));
      card.append(node('h4', '修改后 · 预览'), node('pre', JSON.stringify(proposal.after ?? null, null, 2), { 'data-proposal-after': '' }));
      proposalsView.append(card);
    }
  }
  function render() {
    if (!installed || !panel) return;
    const data = api.getData() || {}; messages.replaceChildren();
    const current=data.activeConversationId||'default';if(displayedConversation!==current){if(voiceSession){cancel();announce('已切换对话；麦克风已关闭，本次语音识别已取消');}else clearConsent();if(displayedConversation)conversationDrafts.set(displayedConversation,{text:input.value,references});const draft=conversationDrafts.get(current);input.value=draft?.text||'';references=draft?.references||[];displayedConversation=current;}
    const policy = voicePolicy(data), fingerprint = JSON.stringify(policy);
    if (voiceSession && voiceSession.policy !== fingerprint) revokeChangedVoice();
    else if (consentContext && consentContext.policy !== fingerprint) { clearConsent(); announce('语音设置已变更，请重新核对并同意本次处理'); }
    for (const message of Array.isArray(data.messages) ? data.messages : []) {
      if((message.conversationId||'default')!==current)continue;
      const role = String(message.role || 'unknown');
      const card = node('article', null, { class: 'ai-advisor-message', 'data-message-role': role });
      card.append(node('span', ({ user: '用户', assistant: '顾问', system: '系统', tool: '工具' }[role] || role), { class: 'ai-advisor-role' }), node('p', message.text || ''));
      if (role === 'assistant' && message.text) card.append(iconButton('volume', '播报此顾问消息', () => perform(() => api.speak(String(message.text)), '正在播报，可取消…'), { 'data-message-speak': '' }));
      messages.append(card);
    }
    panel.querySelector('[data-advisor-drag]').textContent = data.config?.advisorName || '知星顾问';
    if(!messages.children.length){const empty=node('div',null,{class:'ai-advisor-empty'});empty.innerHTML=advisorIcon('sparkles');empty.append(node('h3','把想法变成下一步'),node('p','聊聊目标、引用一份报告，或一起安排今天。'));messages.append(empty);}
    modelButton.replaceChildren();const brain=node('span',null,{class:'ai-advisor-model-symbol'});brain.innerHTML=advisorIcon('brain');modelButton.append(brain,node('span',data.config?.model||'选择模型'),node('span','⌄'));
    const usage=advisorUsageView(data);modelButton.append(node('small',usage.label,{class:'ai-advisor-usage-label'}));
    if(usage.ratio!==null){brain.dataset.usageRatio=String(usage.ratio);brain.style.background=`conic-gradient(var(--accent,#53B559) ${usage.ratio*360}deg, var(--soft-line,#e2ded2) 0deg)`;brain.style.borderRadius='50%';brain.style.padding='4px';brain.title='当前密钥剩余 '+Math.round(usage.ratio*100)+'%';}
    composer.querySelector('[data-advisor-manage-usage]')?.remove();if(usage.manageUrl){const link=node('a','管理用量',{'data-advisor-manage-usage':'',href:usage.manageUrl,target:'_blank',rel:'noopener noreferrer'});modelButton.after(link);}
    modeButton.innerHTML=advisorIcon(selectedMode==='report'?'chart':selectedMode==='plan'?'calendar':'chat');modeButton.title='当前功能：'+({conversation:'对话',report:'报告分析',plan:'学习计划'}[selectedMode]);
    const configuredMode = data.config?.voice?.stt?.mode || 'off';
    if (lastVoiceConfig !== configuredMode) { voiceMode.value = ['browser', 'model'].includes(configuredMode) ? configuredMode : 'off'; lastVoiceConfig = configuredMode; }
    voiceMode.querySelector('option[value="model"]').disabled = !modelVoiceReady(policy);
    voiceMode.title = modelVoiceReady(policy) ? '语音转写方式' : '模型识别需先在顾问设置启用并配置 endpoint 与 model；浏览器识别可按本次同意使用';
    renderProposals(data); renderReferences(); renderDrafts(); paint(); paintBusy();
  }
  function mount() {
    lastVoiceConfig = Symbol('initial voice config');
    lastProposalFingerprint = Symbol('initial proposals');
    root = node('div', null, { 'data-ai-advisor-root': '' }); root.append(node('style', advisorWindowStyles));
    launcher = iconButton('sparkles', '打开顾问；方向键移动，Shift 微调', event => {
      if (suppressLauncherClick && event.detail > 0) { suppressLauncherClick = false; return; }
      suppressLauncherClick = false; open();
    }, { id: 'ai-advisor-launcher', 'aria-controls': 'ai-advisor-window', 'aria-expanded': 'false' });
    panel = node('section', null, { id: 'ai-advisor-window', role: 'dialog', 'aria-label': '全局顾问', 'aria-modal': 'false' }); panel.hidden = true;
    const header = node('header', null, { class: 'ai-advisor-header' }), titleLine = node('div', null, { class: 'ai-advisor-title-line' });
    const dragHandle = button('知星顾问', '移动窗口；方向键移动，Shift 微调', () => {}, { 'data-advisor-drag': '' });
    titleLine.append(iconButton('chat','选择聊天对话',showConversations,{'data-advisor-action':'conversations'}),dragHandle,iconButton('plus','新建对话',()=>perform(async()=>{await api.createConversation?.();render();input.focus();},'正在新建对话…'),{'data-advisor-action':'new'}),iconButton('settings','AI 顾问设置',()=>showSettings(),{'data-advisor-action':'settings'}),iconButton('minus','最小化',()=>{geometry.minimized=true;paint();persist();},{'data-advisor-action':'minimize'}),iconButton('maximize','最大化或恢复浮动',()=>{if(geometry.maximized)restore();else{geometry.maximized=true;geometry.minimized=false;paint();persist();}},{'data-advisor-action':'maximize'}),iconButton('close','关闭窗口',close));header.append(titleLine);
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
    voiceButton = iconButton('mic', '开始语音输入或停止并转写', ()=>{if(voiceMode.value==='off'){popover.replaceChildren(node('strong','选择本次语音输入方式'),voiceMode);popover.hidden=false;voiceMode.hidden=false;voice();}else voice();}, { id: 'ai-advisor-voice' });
    voiceMode = node('select', null, { id: 'ai-advisor-voice-mode', 'aria-label': '语音转写方式' });
    voiceMode.append(node('option', '关闭语音输入', { value: 'off' }), node('option', '浏览器识别', { value: 'browser' }), node('option', '接入的 STT 模型', { value: 'model' }));
    listen(voiceMode, 'change', () => {
      if (voiceSession) cancel(); else clearConsent();
      if (voiceMode.value === 'model' && !modelVoiceReady()) announce('请先在顾问设置启用 STT 模型并配置识别 endpoint 与 model；当前不会请求麦克风', true);
      else announce('已选择本次语音输入方式；持久配置仍由顾问设置管理');
      paintBusy();
    });
    voiceMode.hidden=true;const voiceStorage=node('div',null,{hidden:''});voiceStorage.append(voiceMode);
    const attach=iconButton('attach','添加文件或内部资料',showAttachments,{id:'ai-advisor-attach'}),spacer=node('span',null,{class:'ai-advisor-spacer'});
    controls.append(attach,spacer,voiceButton,sendButton,stopButton);const inputBox=node('div',null,{class:'ai-advisor-input-box'});inputBox.append(input,controls);
    const footer=node('div',null,{class:'ai-advisor-composer-footer'});modelButton=button('','选择模型与用量',showModels,{id:'ai-advisor-model'});modeButton=iconButton('chat','选择功能或模式',showModes,{id:'ai-advisor-mode'});footer.append(modelButton,modeButton);composer.append(referencesView,inputBox,footer,status,voiceStorage);
    listen(composer, 'submit', event => { event.preventDefault(); send(); });
    listen(input, 'keydown', event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); send(); } });
    panel.append(header, body, composer,popover);
    for (const direction of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) {
      const handle = button('', '调整窗口尺寸 ' + direction + '；方向键调整，Shift 微调', () => {}, { class: 'ai-advisor-resize', 'data-advisor-resize': direction });
      panel.append(handle); bindGeometry(handle, direction);
    }
    bindGeometry(dragHandle, 'move'); bindGeometry(launcher, 'launcher');
    listen(panel, 'keydown', event => { if (event.key === 'Escape') { event.preventDefault(); close(); } });
    dockPreview=node('div',null,{class:'ai-advisor-dock-preview','aria-hidden':'true',hidden:''});listen(document,'pointerdown',event=>{if(!panel.contains(event.target))popover.hidden=true;});
    listen(window, 'resize', paint); root.append(dockPreview,launcher, panel); document.body.append(root); render();
  }
  function open({ reference, text } = {}) {
    if (!installed || disposed) return false;
    if (reference != null) { try { references.push(freeze(clone(reference))); } catch (error) { onError(error); return false; } }
    if (text != null) input.value = String(text);
    const wasClosed=panel.hidden||launcher.getAttribute('aria-expanded')==='false';geometry.minimized = false; panel.hidden = false; launcher.setAttribute('aria-expanded', 'true'); render();if(wasClosed)animateWindow(true); input.focus(); return true;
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
    operation++; busy = false;
    clearConsent(); releaseVoice(voiceSession, true); voiceSession = null;
    stopApi();
    if (gesture) { try { gesture.el.releasePointerCapture(gesture.id); } catch {} gesture = null; }
    cleanup.forEach(remove => remove()); cleanup = []; root?.remove();
    root = launcher = panel = status = draftsView = null; references = []; pendingDrafts = [];
  }
  function setInstalled(value) {
    if (disposed || installed === Boolean(value)) return;
    installed = Boolean(value); if (installed) mount(); else unmount();
  }
  function dispose() { if (disposed) return; if (installed) { installed = false; unmount(); } disposed = true; }
  return { open, submit, render, setInstalled, dispose };
}
