import {mountModulePermissions} from './module-advisor-permissions.mjs';
import {moduleForCapability,setModuleCapability} from './advisor-module-policy.mjs';
import {BUILTIN_STYLES,availableAdvisorStyles,removeAdvisorStyle} from './ai-advisor-prompts.mjs';
import {getProviderCatalog,getProvider,normalizeProviderConfig} from './ai-provider-catalog.mjs';
import {advisorIcon} from './ai-advisor-ui.mjs';
import {renderAdvisorUsage,advisorUsageStyles} from './ai-advisor-usage-view.mjs';
import {advisorError,userFacingError} from './ai-advisor-errors.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const clone=value=>JSON.parse(JSON.stringify(value));
const categories={learning:'学习任务与日志',timetable:'时间表',health:'作息与锻炼',events:'事务与事件日期',plugins:'已安装插件',settings:'软件设置（页面、目标与顾问偏好；不含密钥和权限）'};
const styles=BUILTIN_STYLES;
const events=[['skill.milestone','技能阶段完成'],['task.completed','任务完成'],['timer.ended','倒计时结束'],['job.executed','定时任务执行后'],['session.completed','学习记录保存'],['health.recorded','作息记录保存'],['timetable.changed','课表修改']];
const css=`.advisor-settings{color:var(--accent-ink);font:calc(14px * var(--appearance-font-scale, 1))/1.65 var(--sans);max-width:100%;overflow-wrap:anywhere}.advisor-settings *{box-sizing:border-box}.advisor-settings details,.advisor-settings section{border:1px solid var(--border);border-radius:18px;background:var(--bg-card);padding:20px;margin:0 0 15px}.advisor-settings summary{cursor:pointer;font-weight:650;color:var(--accent-ink)}.advisor-settings h2{font-size:calc(17px * var(--appearance-font-scale, 1));margin:0 0 14px}.advisor-settings label{display:flex;flex-direction:column;gap:5px;font-size:calc(12px * var(--appearance-font-scale, 1));color:var(--accent-ink)}.advisor-settings input:not([type=checkbox]),.advisor-settings select,.advisor-settings textarea{width:100%;min-width:0;border:1px solid var(--border);border-radius:11px;background:var(--bg-card);color:var(--accent-ink);padding:10px;font:calc(13px * var(--appearance-font-scale, 1))/1.5 var(--sans)}.advisor-settings textarea{resize:vertical}.advisor-settings .as-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 0}.advisor-settings .as-wide{grid-column:1/-1}.advisor-settings button{border:1px solid var(--border);border-radius:11px;padding:8px 12px;background:var(--bg-card);color:var(--accent-ink);font:calc(13px * var(--appearance-font-scale, 1)) var(--sans);cursor:pointer}.advisor-settings button:disabled{opacity:.5;cursor:wait}.advisor-settings .as-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.advisor-settings p{margin:9px 0;color:var(--text-muted);font-size:calc(12px * var(--appearance-font-scale, 1))}.advisor-settings .as-check{display:flex;flex-direction:row;align-items:center;gap:8px;padding:6px 0}.advisor-settings input[type=checkbox]{width:16px;height:16px;accent-color:#728d66}.advisor-settings .as-providers{display:flex;flex-wrap:wrap;gap:7px;margin:14px 0}.advisor-settings .as-provider{display:flex;align-items:center;gap:7px}.advisor-settings .as-provider span{width:24px;height:24px;display:grid;place-items:center;background:var(--bg-card);border:1px solid var(--border);border-radius:8px;font-weight:700;font-size:calc(12px * var(--appearance-font-scale, 1))}.advisor-settings .as-provider img{width:22px;height:22px;object-fit:contain}.advisor-settings .as-provider[aria-pressed=true]{border-color:var(--accent);background:var(--accent-soft)}.advisor-settings a{color:var(--accent-ink)}.advisor-settings .as-status{padding:10px;border-radius:10px;background:var(--bg-card);white-space:pre-wrap;font-size:calc(12px * var(--appearance-font-scale, 1))}.advisor-settings .as-status[data-error=true]{color:#9b4c43;background:#fcf0e7}.advisor-settings .as-job{display:flex;gap:8px;align-items:center;justify-content:space-between;border-top:1px solid var(--border);padding:12px 0}.advisor-settings .as-job div{min-width:0}.advisor-settings .as-job small{display:block;color:var(--text-muted)}.advisor-settings .as-tools{max-height:240px;overflow:auto;display:grid;grid-template-columns:1fr 1fr;gap:0 10px}.advisor-settings [hidden]{display:none!important}@media(max-width:650px){.advisor-settings .as-grid,.advisor-settings .as-tools{grid-template-columns:1fr}.advisor-settings section,.advisor-settings details{padding:15px}.advisor-settings .as-wide{grid-column:auto}.advisor-settings .as-job{align-items:start;flex-direction:column}}
@media(max-width:700px){.advisor-settings .as-grid{grid-template-columns:minmax(0,1fr)}.advisor-settings .as-apply-bar button{height:auto;min-height:44px}.advisor-settings .as-style-row{min-width:0}}
`;

/** Only provider-facing fields enter the credential gateway. */
export function modelConnectionConfig(input={}){
 const providerId=input.providerId||input.provider||'openai',provider=getProvider(providerId);if(!provider)throw new Error('请选择模型提供方');
 const region=provider.regions?(input.region||'global'):null;
 const baseUrl=(provider.regions?.[region]?.baseUrl||provider.baseUrl);
 const local=['ollama','lmstudio','vllm','custom-openai','custom-anthropic'].includes(providerId);
 const stt=input.stt||(input.voice?.stt?.mode==='model'?{endpoint:input.voice.stt.baseUrl,model:input.voice.stt.model}:null);
 return normalizeProviderConfig({providerId,...(input.connectionId?{connectionId:input.connectionId}:{}),model:String(input.model||''),baseUrl:local?(input.baseUrl||baseUrl):baseUrl,region,protocol:provider.protocol,authMode:input.authMode||(local?'local':'apiKey'),...(input.authMode==='chatgpt'?{accountId:input.accountId}:{}),maxTokens:input.maxTokens??null,...(stt?.endpoint?{stt}:{} )});
}

// These surfaces stay cream in both OS schemes, so their foregrounds must stay dark.
const surfaceCss=`.advisor-settings{color-scheme:inherit;background:var(--bg-card)}.advisor-settings label,.advisor-settings p,.advisor-settings .as-job small{color:var(--text-muted)}`;

const preferenceCss=`.advisor-settings .as-subscription-choice{padding:12px 0;border-top:1px solid var(--soft-line,var(--border))}.advisor-settings .as-subscription-choice p{line-height:1.7}.advisor-settings .as-subscription-choice button{margin-left:12px;margin-top:8px}.advisor-settings .as-apply-bar button{width:auto;min-width:96px;height:44px;padding:0 16px;--soft-radius-control:12px;border-radius:12px;background:var(--accent-soft);color:var(--accent-ink);border:1px solid var(--border);box-shadow:0 3px 10px color-mix(in srgb, var(--accent) 7%, transparent)}.advisor-settings .as-apply-bar button:hover{background:var(--accent-soft);border-color:var(--accent)}.advisor-settings .as-apply-bar button .advisor-icon{width:23px;height:23px}.advisor-settings .as-apply-bar button:focus-visible{outline:2px solid var(--accent);outline-offset:3px}.advisor-settings .as-style-tools{grid-column:1/-1;justify-content:flex-start;margin:0 0 12px}.advisor-settings .as-subscription-warning{font-size:calc(11px * var(--appearance-font-scale, 1));line-height:1.6;margin:18px 0 0}.advisor-settings [data-as-catalog-status]:empty{display:none}.advisor-settings .as-style-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--soft-line,var(--border))}.advisor-settings .as-style-row>input,.advisor-settings .as-style-row>strong{flex:1;min-width:100px}.advisor-settings .as-style-row-actions{display:flex;gap:6px}.advisor-settings .as-style-row-actions button,.advisor-settings .as-style-confirm button{width:40px;height:40px;padding:8px;border-radius:50%}.advisor-settings .as-style-confirm{display:flex;gap:8px;align-items:center;flex:1 0 100%;padding:6px 0;color:var(--text-muted)}.advisor-settings .as-style-confirm span{flex:1}`;

export function initializeAdvisorSettings(api){
 let modulePanels=[];
 let host,operation=0,busy=false,selectedTab='persona',statusVersion=0,styleDraft={},styleBaseline='{}',editingStyle,baseline=new Map();
 let runtimeStatus=null,connectionResult=null,connectionRevision=0,statusRead=0,connectionDetailsOpen=false,providersExpanded=false,authEpoch=0,authTimer,authPending=false;
 let savedConnections=[],catalogGroups=[],registryRead=0,catalogRead=0,viewEpoch=0,loadedConnection=null;
 const tabs=[['persona','个性','sparkles'],['connection','模型连接','brain'],['permissions','权限','shield'],['autonomy','自主行动','modes'],['jobs','定时任务','calendar'],['voice','语音','mic']];
 const actionIcons={'save-persona':'check','add-style':'plus',configure:'check',models:'brain',test:'link',disconnect:'close',status:'refresh','save-permissions':'check','save-autonomy':'check',notification:'clock','create-job':'plus','save-voice':'check','test-voice':'volume','clear-voice-consent':'shield','refresh-usage':'refresh',apply:'check','restore-style':'refresh'};
 const redesignCss=`.advisor-settings{color:var(--text,var(--text-muted));padding-bottom:0}.advisor-settings [hidden]{display:none!important}.advisor-settings h2{display:flex;align-items:center;gap:9px;font-weight:550;color:var(--text,var(--text-muted))}.advisor-settings label,.advisor-settings p{color:var(--text-muted)}.advisor-settings .advisor-icon{width:19px;height:19px;flex-shrink:0;vertical-align:middle}.advisor-settings button{display:inline-flex;align-items:center;justify-content:center;gap:7px;color:var(--accent-ink);background:var(--accent-soft,var(--bg-card));border-color:var(--accent)}.advisor-settings input[type=checkbox]{accent-color:var(--accent,#53b559)}.advisor-settings a{color:var(--accent-ink)}.advisor-settings .as-provider[aria-pressed=true]{border-color:var(--accent);background:var(--accent-soft,var(--bg-card))}.advisor-settings .as-provider span{background:transparent;border:0}.advisor-settings section,.advisor-settings details{background:var(--soft-surface,var(--bg-card));border-color:var(--soft-line,var(--border))}.advisor-settings input:not([type=checkbox]),.advisor-settings textarea,.advisor-settings select{color:var(--text,var(--text-muted));background:var(--bg-card);border-color:var(--soft-line,var(--border))}.advisor-settings .as-tabs{display:flex;gap:5px;overflow-x:auto;padding:6px;margin:14px 0 20px;border:1px solid var(--soft-line,var(--border));border-radius:17px;background:var(--soft-surface,var(--bg-card))}.advisor-settings .as-tabs button{border:0;background:transparent;white-space:nowrap;flex:1;min-height:42px;padding:8px 12px;font-size:calc(12px * var(--appearance-font-scale, 1));color:var(--text-muted)}.advisor-settings .as-tabs button[aria-selected=true]{background:var(--accent-soft,var(--bg-card));color:var(--accent-ink)}.advisor-settings .as-apply-bar{position:static;display:flex;justify-content:flex-end;align-items:center;gap:12px;margin-top:18px}.advisor-settings .as-apply-bar button{pointer-events:auto;background:var(--accent);color:var(--on-accent,var(--accent-ink));border:2px solid var(--soft-surface,var(--border));border-radius:50%;width:48px;height:48px;padding:0;box-shadow:0 6px 20px color-mix(in srgb, var(--accent) 15%, transparent)}.advisor-settings .as-dirty{background:var(--soft-surface,var(--bg-card));border-radius:12px;padding:5px 10px;font-size:calc(12px * var(--appearance-font-scale, 1))}.advisor-settings .as-status{color:var(--accent-ink);background:var(--accent-soft,var(--bg-card))}.advisor-settings .as-status[data-error=true]{color:#923b30;background:#fcf0e7}.advisor-settings .as-provider{min-height:44px}.advisor-settings [data-as-panel=connection]>section{margin-top:20px}.advisor-settings .as-style-tools{display:flex;justify-content:flex-end;margin-top:8px}@media(max-width:600px){.advisor-settings section{padding:14px}.advisor-settings .as-tabs button{flex:0 0 auto;padding:8px 10px}.advisor-settings .as-grid{grid-template-columns:1fr}}`;
 const layoutCss=`.advisor-settings{padding-bottom:140px}.advisor-settings .as-apply-bar{max-width:100%;gap:8px;padding:8px 0 8px 8px}.advisor-settings .as-apply-bar button{border-radius:999px;width:auto;min-width:96px;max-width:none;height:44px;min-height:44px;padding:0 18px;gap:7px;flex-shrink:0;box-shadow:none;font-weight:600}.advisor-settings .as-dirty{min-width:0;overflow-wrap:anywhere}.advisor-settings .as-connection-heading{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px}.advisor-settings .as-connection-heading h2{margin:0}.advisor-settings .as-connection-chip{border-radius:999px;font-size:calc(12px * var(--appearance-font-scale, 1));min-height:32px;padding:5px 12px}.advisor-settings .as-connection-chip[data-state=failed]{color:#923b30;background:#fcf0e7;border-color:#e9c8bd}.advisor-settings .as-connection-chip:not([data-state=verified]):not([data-state=failed]){color:#626878;background:#eeedf3;border-color:#d9d8e3}.advisor-settings [data-as-connection-details]{white-space:pre-wrap;overflow-wrap:anywhere}.advisor-settings [data-as-provider-toggle]{min-height:44px;min-width:44px}.advisor-settings [data-as-provider-toggle] span{font-size:calc(18px * var(--appearance-font-scale, 1));line-height:1}.advisor-settings [data-as-provider-toggle][aria-expanded=true] span{transform:rotate(180deg)}@media(max-width:420px){.advisor-settings .as-dirty{display:none}}`;
 const data=()=>api.getData(),config=()=>data().config;
 const button=(action,text)=>`<button type="button" data-as-action="${action}" title="${text}" aria-label="${text}">${advisorIcon(actionIcons[action]||'sparkles')}<span>${text}</span></button>`;
 const field=(name,title,value,type='text',extra='')=>`<label>${title}<input name="${name}" type="${type}" value="${escape(value)}" ${extra}></label>`;
 const check=(name,label,checked,attr='')=>`<label class="as-check"><input type="checkbox" name="${name}" ${checked?'checked':''} ${attr}>${escape(label)}</label>`;
 const value=name=>host.querySelector(`[name="${name}"]`)?.value||'';
 const checked=name=>host.querySelector(`[name="${name}"]`)?.checked===true;
 function status(text,error=false){statusVersion++;const node=host?.querySelector('[data-as-status]');if(node){node.textContent=text;node.dataset.error=String(error);}}
 async function act(action){if(busy)return;busy=true;const ticket=++operation,controls=new Map([...host.querySelectorAll('button,input,select,textarea')].map(el=>[el,el.disabled]));controls.forEach((disabled,el)=>el.disabled=true);status('处理中…');const version=statusVersion;try{const message=await action();if(ticket===operation&&statusVersion===version)status(message||'操作成功');}catch(error){if(ticket===operation)status(userFacingError(error),true);}finally{if(ticket===operation){controls.forEach((disabled,el)=>el.disabled=disabled);busy=false;const chooser=host.querySelector('[data-as-model-chooser]');if(chooser)chooser.disabled=chooser.options.length<=1;paintDirty();}}}
 const inputState=el=>el.type==='checkbox'?el.checked:el.value;
 function dirtyPanels(){const changed=new Set();if(JSON.stringify(styleDraft)!==styleBaseline)changed.add('persona');for(const el of host?.querySelectorAll('[name]')||[])if(baseline.has(el.name)&&baseline.get(el.name)!==inputState(el))changed.add(el.closest('[data-as-panel]')?.dataset.asPanel);return changed;}
 function paintDirty(){const node=host?.querySelector('[data-as-dirty]');if(node)node.textContent=dirtyPanels().size?'有未应用的设置':'';paintConnection();paintCredential();}
 function submittedState(panel){return {panel,styles:JSON.stringify(styleDraft),fields:new Map([...host.querySelectorAll(`[data-as-panel="${panel}"] [name]`)].filter(el=>!['customStyleName','customStylePrompt'].includes(el.name)).map(el=>[el.name,el.type==='password'?'':inputState(el)]))};}
 function safeConnectionError(error,fallback='模型服务请求失败，请检查连接设置后重试。'){
  const code=typeof error==='string'?error:error?.code||error?.error?.code||error?.error;
  return advisorError(typeof code==='string'?code:'advisor_failed',fallback,error?.diagnostic);
 }
 async function callGateway(method,...args){try{return await api[method](...args);}catch(error){throw safeConnectionError(error);}}
 function connectionKey(c={connectionId:value('connectionId'),provider:value('provider'),region:value('region'),baseUrl:value('baseUrl'),model:value('model'),authMode:value('authMode'),accountId:value('accountId'),maxTokens:value('maxTokens')||null}){return JSON.stringify([c.connectionId||c.connection?.connectionId||'',c.providerId||c.provider,c.region||null,c.baseUrl||'',c.model||'',c.authMode==='api-key'?'apiKey':c.authMode||'apiKey',c.accountId||'',c.maxTokens==null||c.maxTokens===''?null:Number(c.maxTokens)]);}
 const connectionSnapshot=saved=>JSON.stringify([saved?.status,saved?.error,saved?.checkedAt,saved?.configured]);
 function recordConnection(state,error){connectionRevision++;connectionResult={key:connectionKey(),saved:connectionSnapshot(config().connection),state,error:error?safeConnectionError(error):null};paintConnection();}
 function paintConnection(){
  const chip=host?.querySelector('[data-as-connection-status]'),details=host?.querySelector('[data-as-connection-details]');if(!chip||!details)return;
  const editing=loadedConnection?.connectionId===value('connectionId')&&value('connectionId')!==config().connectionId?loadedConnection:null;
  const saved=editing?{status:editing.connectionStatus||'configured',error:editing.error,configured:true,diagnostic:editing.diagnostic}:config().connection||{},persistedChanged=connectionResult&&!editing&&connectionResult.saved!==connectionSnapshot(saved),local=connectionResult?.key===connectionKey()&&!persistedChanged?connectionResult:null;
  const remote=runtimeStatus?.config,remoteMatches=!remote||((remote.providerId||remote.provider)===config().provider&&remote.model===config().model);
  const service=!editing&&remoteMatches?runtimeStatus:null;
  let state=local?.state||(persistedChanged?saved.status:null)||service?.connectionStatus||saved.status||(saved.configured?'configured':'disconnected');
  if(state==='connected')state='configured';if(!['verified','configured','failed','pending','disconnected'].includes(state))state='configured';
  const error=persistedChanged?saved.error:service?.error||saved.error;
  let reason=local?.error?.message||(error?safeConnectionError({code:error,diagnostic:service?.diagnostic||saved.diagnostic}).message:'');
  if(runtimeStatus?.runtimeAvailable===false){state='disconnected';reason='当前运行环境不可用，请在应用中检查模型连接。';}
  const draft=dirtyPanels().has('connection');if(draft){state='draft';reason='模型连接有未应用的更改，请应用设置后重新测试。'+(reason?'\n上次失败：'+reason:'');}
  const labels={verified:'已连接',configured:'已配置 · 未验证',failed:'连接失败',pending:'连接中 · 未验证',disconnected:'未连接',draft:'未应用 · 未验证'};
  chip.dataset.state=state;chip.textContent=labels[state];chip.title=reason||(state==='verified'?'当前模型连接已通过测试。':'配置或登录完成不代表模型连接已通过测试。');
  chip.setAttribute('aria-expanded',String(connectionDetailsOpen));details.hidden=!connectionDetailsOpen;details.textContent=chip.title;
 }
 async function refreshConnectionStatus(){
  if(!api.status)return;const ticket=++statusRead,revision=connectionRevision,epoch=viewEpoch;
  try{const result=await api.status();if(ticket!==statusRead||revision!==connectionRevision||epoch!==viewEpoch)return;runtimeStatus=result||null;if(Array.isArray(result?.connections))acceptRegistry(result);const active=savedConnections.find(r=>r.connectionId===(result?.activeConnectionId||result?.config?.connectionId));if(active&&!dirtyPanels().has('connection')&&!busy)fillConnection({...active,config:result.config||active.config},true);authUI();providerUI();paintWebEntry();paintConnection();}
  catch(error){if(ticket!==statusRead||revision!==connectionRevision||epoch!==viewEpoch)return;runtimeStatus={runtimeAvailable:false,error:safeConnectionError(error).code};paintConnection();}
 }
 function providerVisibility(){
  for(const card of host?.querySelectorAll('[data-as-provider]')||[])card.hidden=card.dataset.asProviderExtra==='true'&&!providersExpanded&&card.dataset.asProvider!==value('provider');
  const toggle=host?.querySelector('[data-as-provider-toggle]');if(toggle){toggle.setAttribute('aria-expanded',String(providersExpanded));toggle.setAttribute('aria-label',providersExpanded?'收起其他模型提供方':'展开其他模型提供方');toggle.title=providersExpanded?'收起其他模型提供方':'展开其他模型提供方';}
 }
 function markSaved(submitted){if(submitted.panel==='persona')styleBaseline=submitted.styles;for(const [name,state]of submitted.fields)baseline.set(name,state);paintDirty();}
 function selectTab(id){if(!tabs.some(t=>t[0]===id))return;selectedTab=id;const warning=host?.querySelector('[data-as-subscription-warning]');if(warning)warning.hidden=id!=='connection';for(const el of host?.querySelectorAll('[data-as-panel]')||[])el.hidden=el.dataset.asPanel!==id;for(const el of host?.querySelectorAll('[data-as-tab]')||[]){const active=el.dataset.asTab===id;el.setAttribute('aria-selected',String(active));el.tabIndex=active?0:-1;}}
 function buildTabs(){
  const sections=[...host.children].filter(n=>n.tagName==='SECTION'),nav=document.createElement('nav');nav.className='as-tabs';nav.setAttribute('role','tablist');nav.setAttribute('aria-label','AI 顾问设置分类');
  tabs.forEach(([id,label,icon],i)=>{const section=sections[i];section.dataset.asPanel=id;section.id='advisor-settings-'+id;section.setAttribute('role','tabpanel');section.setAttribute('aria-labelledby','advisor-tab-'+id);section.querySelector('h2').insertAdjacentHTML('afterbegin',advisorIcon(icon));const tab=document.createElement('button');tab.type='button';tab.dataset.asTab=id;tab.id='advisor-tab-'+id;tab.setAttribute('role','tab');tab.setAttribute('aria-controls',section.id);tab.innerHTML=advisorIcon(icon)+'<span>'+label+'</span>';tab.onclick=()=>selectTab(id);tab.onkeydown=event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const j=event.key==='Home'?0:event.key==='End'?tabs.length-1:(i+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;selectTab(tabs[j][0]);nav.children[j].focus();};nav.append(tab);});
  sections[1].append(sections[6]);host.insertBefore(nav,sections[0]);buildConnectionControls(sections[1]);
  const authMode=host.querySelector('[name=authMode]');const option=document.createElement('option');option.value='chatgpt';option.textContent='ChatGPT 套餐（官方授权）';authMode.append(option);authMode.value=config().authMode==='api-key'?'apiKey':config().authMode||'apiKey';
  const authBox=document.createElement('div');authBox.dataset.asAuth='';authBox.innerHTML='<label>已授权账户<select name="accountId"><option value="">登录 ChatGPT 账户</option></select></label><div class="as-actions">'+button('auth-begin','Continue with ChatGPT')+button('auth-status','刷新账户')+button('auth-cancel','取消登录')+button('auth-signout','退出所选账户')+'</div><p data-as-auth-status role="status" aria-live="polite"></p><a href="https://chatgpt.com/settings/usage" target="_blank" rel="noopener noreferrer">管理 ChatGPT 用量与授权</a>';
  sections[1].querySelector('[data-as-links]').after(authBox);
  const login=authBox.querySelector('[data-as-action=auth-begin]');login.style.cssText='background:#fff;color:#000;border:1px solid #000';const loginLogo=getProvider('openai')?.logo;if(loginLogo)login.querySelector('svg').outerHTML=`<img src="${escape(loginLogo)}" alt="" width="20" height="20">`;
  if(config().accountId){const saved=document.createElement('option');saved.value=config().accountId;saved.textContent='已选账户（读取列表查看名称）';authBox.querySelector('select').append(saved);authBox.querySelector('select').value=config().accountId;}
  authMode.onchange=()=>{authUI();providerUI();paintDirty();};host.querySelector('[name=provider]').addEventListener('change',authUI);for(const card of host.querySelectorAll('[data-as-provider]'))card.addEventListener('click',authUI);authUI();
  const styleField=document.createElement('label');styleField.className='as-wide';styleField.textContent='当前风格提示词（可微调）';const editor=document.createElement('textarea');editor.name='stylePrompt';editor.rows=3;editor.maxLength=6000;styleField.append(editor);sections[0].querySelector('.as-grid').append(styleField);
  styleDraft={...config().stylePromptOverrides};editingStyle=value('style');const promptFor=id=>styleDraft[id]??styles.find(s=>s[0]===id)?.[2]??config().customStyles?.find(s=>s.id===id)?.prompt??'';editor.value=promptFor(editingStyle);
  editor.oninput=()=>{styleDraft[editingStyle]=editor.value;};host.querySelector('[name=style]').addEventListener('change',()=>{editingStyle=value('style');editor.value=promptFor(editingStyle);paintDirty();});
  const reset=document.createElement('div');reset.className='as-style-tools';reset.innerHTML=button('restore-style','恢复此风格默认提示词');styleField.after(reset);buildStyleManager(sections[0]);
  for(const action of ['save-persona','save-permissions','save-autonomy','save-voice'])host.querySelector(`[data-as-action="${action}"]`).hidden=true;
  const apply=document.createElement('div');apply.className='as-apply-bar';apply.innerHTML='<span class="as-dirty" data-as-dirty aria-live="polite"></span><button type="button" data-as-action="apply" title="应用设置" aria-label="应用设置">'+advisorIcon('save')+'<span>应用</span></button>';host.append(apply);const warning=document.createElement('p');warning.className='as-subscription-warning';warning.dataset.asSubscriptionWarning='';warning.innerHTML=advisorIcon('info')+'<span>订阅套餐连接会读取模型并测试，消耗少量额度</span>';host.append(warning);
  styleBaseline=JSON.stringify(styleDraft);baseline=new Map([...host.querySelectorAll('[name]')].map(el=>[el.name,inputState(el)]));host.oninput=paintDirty;host.onchange=paintDirty;selectTab(selectedTab);paintDirty();
 }
 // IDs belong to a saved identity, not to whichever provider happens to be open.
 const identity=c=>JSON.stringify([c.providerId||c.provider,c.region||null,(c.baseUrl||'').replace(/\/$/,''),c.protocol||getProvider(c.providerId||c.provider)?.protocol,c.authMode==='api-key'?'apiKey':c.authMode||'apiKey',c.authMode==='chatgpt'?c.accountId||'':'']);
 function formIdentity(){return {providerId:value('provider'),region:getProvider(value('provider'))?.regions?value('region'):null,baseUrl:value('baseUrl'),protocol:getProvider(value('provider'))?.protocol,authMode:value('authMode'),accountId:value('accountId')};}
 function editingId(){const id=value('connectionId');return id&&loadedConnection&&identity(formIdentity())===identity(loadedConnection.config)?id:undefined;}
 function connectionLabel(record){const c=record.config||{},provider=getProvider(c.providerId||c.provider);return [provider?.name||c.providerId,c.authMode==='chatgpt'?'ChatGPT 套餐'+(c.accountId?' · '+c.accountId:''):c.authMode==='local'?'本地':'API Key',c.region,c.baseUrl,c.model].filter(Boolean).join(' · ');}
 function paintCredential(){const secret=host?.querySelector('[name=credential]');if(!secret)return;const record=savedConnections.find(r=>r.connectionId===editingId());secret.placeholder=record?.credentialStored?'已保存 · 留空复用现有密钥':'输入密钥（不会恢复原文）';}
 function paintWebEntry(){const link=host?.querySelector('[data-as-web-entry]');if(!link)return;link.hidden=!runtimeStatus?.webEntryUrl;if(runtimeStatus?.webEntryUrl)link.setAttribute('href',runtimeStatus.webEntryUrl);else link.removeAttribute('href');}
 function buildConnectionControls(section){
  const controls=document.createElement('div');controls.className='as-grid';controls.innerHTML='<input type="hidden" name="connectionId" value="'+escape(config().connectionId||config().connection?.connectionId||'')+'"><label>已保存的连接<select data-as-saved-connections aria-label="已保存的连接"><option value="">新连接</option></select></label><div class="as-actions">'+button('new-connection','添加连接')+'</div><label class="as-wide">按提供方选择模型<select data-as-model-chooser aria-label="按提供方选择模型"><option value="">选择已保存连接的模型</option></select></label><p class="as-wide" data-as-catalog-status role="status"></p><div class="as-actions">'+button('refresh-catalog','刷新所有连接的模型')+'</div><a data-as-web-entry class="as-wide" target="_blank" rel="noopener" hidden>浏览器中打开</a>';
  section.querySelector('[data-as-connection-details]').after(controls);
  controls.querySelector('[data-as-saved-connections]').onchange=event=>{const record=savedConnections.find(r=>r.connectionId===event.target.value);if(!allowReplaceConnection()){paintSavedConnections();return;}if(record)fillConnection(record);else newConnection();};
  controls.querySelector('[data-as-model-chooser]').onchange=event=>{const option=event.target.selectedOptions[0];if(!option?.dataset.connectionId)return;if(!allowReplaceConnection()){paintCatalog();return;}const connectionId=option.dataset.connectionId,model=option.dataset.model;act(async()=>{const epoch=viewEpoch,revision=++connectionRevision;catalogRead++;registryRead++;const result=await callGateway('selectConnection',{connectionId,model});if(epoch!==viewEpoch||revision!==connectionRevision)return;const record=savedConnections.find(r=>r.connectionId===connectionId);if(result?.error)throw safeConnectionError(result.error);const c=result?.config||record?.config;if(!c)throw new Error('连接已不存在，请刷新连接列表');await api.updateConfig({connectionId,connection:{...config().connection,connectionId}});fillConnection({...record,connectionId,config:{...c,connectionId,model}},true);recordConnection(result.connectionStatus||'configured');refreshSavedConnections();refreshCatalog();return '已切换连接与模型';});};
  const modelLabel=document.createElement('label');modelLabel.dataset.asDiscoveredLabel='';modelLabel.hidden=true;modelLabel.textContent='目录中的模型（显示名称 · API ID）';const select=document.createElement('select');select.dataset.asDiscoveredModels='';select.setAttribute('aria-label','目录中的模型');select.onchange=()=>{if(!select.value)return;host.querySelector('[name=model]').value=select.value;paintDirty();status('已选择 API ID；请保存连接后测试。');};modelLabel.append(select);host.querySelector('[name=model]').closest('label').after(modelLabel);
  paintSavedConnections();paintCatalog();paintWebEntry();
 }
 function allowReplaceConnection(){return !dirtyPanels().has('connection')||globalThis.confirm('模型连接有未应用的更改，放弃这些更改并切换连接吗？');}
 function fillConnection(record,acknowledge=true){
  loadedConnection=clone(record);const c=record.config||{};
  for(const [name,val]of Object.entries({connectionId:record.connectionId,provider:c.providerId||c.provider,region:c.region||'global',baseUrl:c.baseUrl||'',authMode:c.authMode==='api-key'?'apiKey':c.authMode||'apiKey',model:c.model||'',maxTokens:c.maxTokens??''})) {const el=host.querySelector('[name="'+name+'"]');if(el)el.value=val;}
  const account=host.querySelector('[name=accountId]');if(c.accountId&&!Array.from(account.options).some(o=>o.value===c.accountId)){const option=document.createElement('option');option.value=c.accountId;option.textContent=c.accountId;account.append(option);}account.value=c.accountId||'';
  host.querySelector('[name=credential]').value='';host.querySelector('#advisor-model-list').replaceChildren();for(const model of record.models||[]){const option=document.createElement('option');option.value=model.id;option.textContent=model.name||model.id;host.querySelector('#advisor-model-list').append(option);}
  providerUI();authUI();providerVisibility();if(acknowledge)for(const el of host.querySelectorAll('[data-as-panel=connection] [name]'))baseline.set(el.name,inputState(el));paintDiscoveredModels(record.models||[]);paintSavedConnections();paintCatalog();paintDirty();
 }
 function newConnection(){stopAuthPolling();loadedConnection=null;host.querySelector('[name=connectionId]').value='';host.querySelector('[name=credential]').value='';host.querySelector('[name=model]').value='';host.querySelector('[name=maxTokens]').value='';host.querySelector('[name=accountId]').value='';host.querySelector('#advisor-model-list').replaceChildren();paintDiscoveredModels([]);paintSavedConnections();paintDirty();}
 function paintSavedConnections(){
  const select=host?.querySelector('[data-as-saved-connections]');if(!select)return;select.replaceChildren();const fresh=document.createElement('option');fresh.value='';fresh.textContent='新连接';select.append(fresh);
  for(const record of savedConnections){const option=document.createElement('option');option.value=record.connectionId;option.textContent=connectionLabel(record)+(record.credentialStored?' · 已保存凭据':'')+' · '+({verified:'已连接',failed:'连接失败',pending:'连接中',configured:'未验证',disconnected:'未连接'}[record.connectionStatus]||'未验证');select.append(option);}select.value=value('connectionId');paintCredential();
 }
 function acceptRegistry(result){
  savedConnections=Array.isArray(result?.connections)?result.connections:[];const record=savedConnections.find(r=>r.connectionId===value('connectionId'));
  if(record&&(!loadedConnection||!dirtyPanels().has('connection')))loadedConnection=clone(record);paintSavedConnections();
 }
 async function refreshSavedConnections(){
  if(!api.connections)return;const ticket=++registryRead,revision=connectionRevision,epoch=viewEpoch;
  try{const result=await callGateway('connections');if(ticket!==registryRead||revision!==connectionRevision||epoch!==viewEpoch)return;acceptRegistry(result);}
  catch(error){if(ticket===registryRead&&revision===connectionRevision&&epoch===viewEpoch)status(safeConnectionError(error).message,true);}
 }
 function paintCatalog(note){
  const select=host?.querySelector('[data-as-model-chooser]');if(!select)return;select.replaceChildren();const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='选择已保存连接的模型';select.append(placeholder);
  let count=0;for(const group of catalogGroups){const models=(group.models||[]).filter(m=>m?.id&&m.connectionId);if(!models.length)continue;const node=document.createElement('optgroup');node.label=group.name||getProvider(group.providerId)?.name||group.providerId;for(const model of models){const option=document.createElement('option');option.value=JSON.stringify([model.connectionId,model.id]);option.dataset.connectionId=model.connectionId;option.dataset.model=model.id;option.textContent=(model.name||model.id)+(model.connectionLabel?' · '+model.connectionLabel:'');option.selected=model.connectionId===config().connectionId&&model.id===config().model;node.append(option);count++;}select.append(node);}
  select.disabled=busy||!count;const message=host.querySelector('[data-as-catalog-status]');if(message)message.textContent=note||'';
 }
 async function refreshCatalog(refresh=false){
  if(!api.modelCatalog){catalogGroups=[];paintCatalog();return;}
  const ticket=++catalogRead,revision=connectionRevision,epoch=viewEpoch;
  try{const result=await callGateway('modelCatalog',{refresh});if(ticket!==catalogRead||revision!==connectionRevision||epoch!==viewEpoch)return;if(result?.error)throw safeConnectionError(result.error);catalogGroups=Array.isArray(result?.groups)?result.groups:[];paintCatalog();}
  catch(error){if(ticket===catalogRead&&revision===connectionRevision&&epoch===viewEpoch)paintCatalog('模型目录读取失败，保留缓存；可手动填写模型 ID。'+safeConnectionError(error).message);}
 }
 function authUI(){
  const mode=host?.querySelector('[name=authMode]'),option=mode?.querySelector('[value=chatgpt]');if(!option)return;
  const supported=runtimeStatus?.supportsSubscription??(globalThis.window?.__mindstellarAdvisorNative?.supportsSubscription===true),isOpenAI=value('provider')==='openai',allowed=isOpenAI&&supported;
  option.disabled=!allowed;option.textContent=isOpenAI?(supported?'ChatGPT 套餐（可用）':'ChatGPT 套餐（此运行环境不可用）'):(getProvider(value('provider'))?.name||'当前提供方')+' 订阅套餐（暂不支持）';
  if(!allowed&&runtimeStatus&&mode.value==='chatgpt')mode.value='apiKey';
  const active=mode.value==='chatgpt';for(const name of ['baseUrl','maxTokens']){const field=host.querySelector('[name='+name+']');if(field)field.closest('label').hidden=active;}
  host.querySelector('[data-as-auth]').hidden=!active;const secret=host.querySelector('[name=credential]');secret.disabled=active;secret.closest('label').hidden=active;if(active)secret.value='';if(!active&&authPending)stopAuthPolling();
 }

 function showAccounts(result){const select=host.querySelector('[name=accountId]'),previous=select.value;select.replaceChildren();const fresh=document.createElement('option');fresh.value='';fresh.textContent='添加另一个账户';select.append(fresh);for(const account of result.accounts||[]){const option=document.createElement('option');option.value=account.id;option.textContent=(account.label||'ChatGPT 账户')+(account.signedIn?'':'（需重新登录）');select.append(option);}select.value=result.activeAccountId||previous;host.querySelector('[data-as-auth-status]').textContent=result.error?safeConnectionError(result.error).message:result.status==='connected'?'账户授权已完成，正在连接可用模型。':result.status==='pending'?'请在系统浏览器中完成授权；应用会自动读取结果。':({cancelled:'已取消登录',expired:'登录已超时，请重试',disconnected:'尚未登录',failed:'授权未完成，请重试'}[result.status]||'尚未登录');paintDirty();}
 function stopAuthPolling(){authEpoch++;authPending=false;clearTimeout(authTimer);authTimer=undefined;}
 function scheduleAuthPoll(epoch,expiresAt){clearTimeout(authTimer);authTimer=setTimeout(()=>pollAuthorization(epoch,expiresAt),500);}
 async function pollAuthorization(epoch,expiresAt){
  if(epoch!==authEpoch||!authPending)return;
  if(!host?.isConnected||value('provider')!=='openai'||value('authMode')!=='chatgpt'){stopAuthPolling();return;}
  if(Date.now()>=expiresAt){stopAuthPolling();try{await api.authCancel();}catch{}status(advisorError('chatgpt_login_expired').message,true);return;}
  if(busy){scheduleAuthPoll(epoch,expiresAt);return;}
  try{const result=await api.authStatus();if(epoch!==authEpoch||!authPending)return;showAccounts(result);
   if(result.error)throw safeConnectionError(result.error);
   if(result.status==='connected'){authPending=false;await act(()=>completeAuthorization(result,epoch));return;}
   if(result.status!=='pending'){stopAuthPolling();return;}
   scheduleAuthPoll(epoch,expiresAt);
  }catch(error){if(epoch===authEpoch){stopAuthPolling();const safe=safeConnectionError(error);status(safe.message,true);recordConnection('failed',safe);}}
 }
 async function completeAuthorization(result,epoch=authEpoch){
  if(epoch!==authEpoch)return;showAccounts(result);const accountId=result.activeAccountId||value('accountId'),account=(result.accounts||[]).find(a=>a.id===accountId);
  if(!accountId)throw advisorError('chatgpt_login_required');if(account?.planEnabled===false)throw advisorError('chatgpt_plan_permission_required');
  const current=()=>epoch===authEpoch&&host?.isConnected&&value('provider')==='openai'&&value('authMode')==='chatgpt';if(!current())return;
  try{
   const modelInput=host.querySelector('[name=model]');modelInput.value='';await handle('configure');if(!current())return;
   status('账户授权已完成，正在读取该账户的可用模型…');const models=await loadModels();if(!current())return;
   const available=models.filter(m=>typeof m==='string'?Boolean(m):m?.id&&m.available!==false&&m.enabled!==false);
   if(!available.length)throw new Error('账户未返回可用模型，请检查套餐授权。');
   modelInput.value=typeof available[0]==='string'?available[0]:available[0].id;await handle('configure');if(!current())return;
   status('账户授权已完成，正在测试模型响应…');await testCurrentConnection();if(!current())return;status('登录完成，当前模型已连接');host.querySelector('[data-as-auth-status]').textContent='登录完成，已选择可用模型并通过连接测试。';return '登录完成，当前模型已连接';
  }catch(error){if(!current())return;const safe=safeConnectionError(error,'账户模型连接未完成，请检查套餐授权后重试。');recordConnection('failed',safe);host.querySelector('[data-as-auth-status]').textContent='账户已授权，但模型连接尚未通过。'+safe.message+' 可以重新测试连接，无需重复授权。';throw safe;}
 }
 function paintDiscoveredModels(models){const select=host?.querySelector('[data-as-discovered-models]');if(!select)return;select.replaceChildren();const empty=document.createElement('option');empty.value='';empty.textContent='选择 API 模型 ID';select.append(empty);for(const row of models){const id=typeof row==='string'?row:row.id;if(!id)continue;const option=document.createElement('option');option.value=id;option.textContent=(row.name||id)+' · '+id;select.append(option);}select.value=value('model');select.closest('label').hidden=!models.length;}
 async function loadModels(){
  const c=connectionFromForm(),epoch=viewEpoch,revision=connectionRevision,ticket=++catalogRead,form=JSON.stringify(c);
  const result=await callGateway('listModels',c),models=Array.isArray(result)?result:result?.models||[];
  if(ticket!==catalogRead||revision!==connectionRevision||epoch!==viewEpoch||form!==JSON.stringify(connectionFromForm()))return [];
  if(result?.error)throw safeConnectionError(result.error);
  host.querySelector('#advisor-model-list').innerHTML=models.map(m=>{const id=typeof m==='string'?m:m.id;return '<option value="'+escape(id)+'">'+escape(m.name||id)+'</option>';}).join('');
  paintDiscoveredModels(models);refreshSavedConnections();refreshCatalog();
  status('模型列表读取成功，共 '+models.length+' 个；尚未进行推理测试。'+(models.length&&!models.some(m=>(typeof m==='string'?m:m.id)===value('model'))?' 当前模型 ID 不在目录中，请从“目录中的模型”选择后保存。':''));
  if(!models.length)throw new Error('服务未返回模型列表，可以手动填写官方模型 ID');return models;
 }
 async function testCurrentConnection(){
  if(dirtyPanels().has('connection'))throw new Error('模型连接有未应用的更改，请先保存连接或应用设置，再测试');recordConnection('pending');
  try{const result=await api.testConnection(connectionFromForm());if(result?.ok!==true)throw safeConnectionError(result?.error||result?.code,'连接测试未通过，服务未确认成功，请检查密钥、地址与模型。');recordConnection('verified');return '连接测试成功，当前模型可用';}
  catch(error){const safe=safeConnectionError(error,error?.code?undefined:'连接测试未通过，请检查密钥、地址与模型。');recordConnection('failed',safe);throw safe;}
 }
 function connectionFromForm(){const c=modelConnectionConfig({provider:value('provider'),region:value('region'),baseUrl:value('baseUrl'),model:value('model'),authMode:value('authMode'),accountId:value('accountId'),maxTokens:value('maxTokens')||null});const id=editingId();return {...c,...(id?{connectionId:id}:{})};}
 function providerUI(){
  const p=getProvider(value('provider'));if(!p)return;const region=value('region')||'global',official=!['ollama','lmstudio','vllm','custom-openai','custom-anthropic'].includes(p.id),endpoint=host.querySelector('[name=baseUrl]');
  endpoint.readOnly=official;if(official||!endpoint.value)endpoint.value=p.regions?.[region]?.baseUrl||p.baseUrl;host.querySelector('[data-as-region]').hidden=!p.regions;
  host.querySelector('[data-as-protocol]').textContent=value('authMode')==='chatgpt'?'Codex App Server':p.protocol==='anthropic'?'Anthropic Messages':p.protocol==='google'?'Google Generative Language':p.protocol==='ollama'?'Ollama 本地':'OpenAI 兼容';
  const links=host.querySelector('[data-as-links]');links.replaceChildren();for(const [label,url] of [['官方控制台 / 密钥',p.regions?.[region]?.consoleUrl||p.consoleUrl],['官方用量页',p.usageUrl]])if(url){if(links.childNodes.length)links.append(document.createTextNode(' · '));const a=document.createElement('a');a.textContent=label;a.href=url;a.target='_blank';a.rel='noopener noreferrer';links.append(a);}
  host.querySelectorAll('[data-as-provider]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.asProvider===p.id)));
 }
 const voiceDestination=stt=>JSON.stringify([stt?.baseUrl||'',stt?.model||'',stt?.provider||'',stt?.protocol||'openai',stt?.region||'global']);
 function rememberedVoiceStatus(){const stt=config().voice?.stt||{};return stt.browserConsent||stt.rememberedModelConsent?'已记住语音授权；可随时清除，下次录音将重新询问。':'未记住语音授权；录音时会按需询问。';}
 async function clearVoiceConsent(scope=host){const voice=clone(config().voice||{});voice.stt={...voice.stt,browserConsent:false,rememberedModelConsent:''};await api.updateConfig({voice});const status=scope?.querySelector('[data-as-voice-consent-status]');if(status)status.textContent=rememberedVoiceStatus();return '已清除记住的语音授权';}
 function buildStyleManager(section){
  const manager=section.querySelector('details');manager.dataset.asStyleManager='';manager.querySelector('summary').textContent='自定义&管理风格';
  const refreshAfterChange=()=>{if(!availableAdvisorStyles(config()).some(([id])=>id===value('style'))){baseline.delete('style');baseline.delete('stylePrompt');}render(host);};
  for(const [id,name] of availableAdvisorStyles(config())){
   const builtin=styles.some(s=>s[0]===id),row=document.createElement('div');row.className='as-style-row';row.dataset.styleId=id;
   const label=document.createElement(builtin?'strong':'input');if(builtin)label.textContent=name;else{label.value=name;label.maxLength=60;label.setAttribute('aria-label','风格名称：'+name);}row.append(label);
   const controls=document.createElement('div');controls.className='as-style-row-actions';
   const control=(icon,title,run)=>{const b=document.createElement('button');b.type='button';b.title=title;b.setAttribute('aria-label',title);b.innerHTML=advisorIcon(icon);b.onclick=run;return b;};
   if(!builtin)controls.append(control('check','保存风格名称：'+name,()=>act(async()=>{const next=label.value.trim();if(!next)throw new Error('请填写风格名称');await api.updateConfig(c=>{const item=c.customStyles.find(s=>s.id===id);if(!item)throw new Error('风格已不存在');item.name=next;});refreshAfterChange();return '已更新风格名称';})));
   const remove=control('trash',(builtin?'移除预设风格：':'删除风格：')+name,()=>{
    if(row.querySelector('[data-style-confirm]'))return;const confirm=document.createElement('div');confirm.dataset.styleConfirm='';confirm.className='as-style-confirm';
    const text=document.createElement('span');text.textContent=(builtin?'移除':'删除')+'“'+name+'”？';
    const cancel=control('close','取消删除风格',()=>confirm.remove()),accept=control('check','确认删除风格',()=>act(async()=>{await api.updateConfig(c=>Object.assign(c,removeAdvisorStyle(c,id)));delete styleDraft[id];refreshAfterChange();return builtin?'已移除预设风格，可在管理中恢复':'已删除自创风格';}));
    confirm.append(text,cancel,accept);row.append(confirm);
   });controls.append(remove);row.append(controls);manager.append(row);
  }
  if(config().hiddenStyles?.length){const restore=document.createElement('button');restore.type='button';restore.dataset.styleRestore='';restore.innerHTML=advisorIcon('refresh')+'<span>恢复预设风格</span>';restore.onclick=()=>act(async()=>{await api.updateConfig({hiddenStyles:[]});refreshAfterChange();return '已恢复预设风格';});manager.append(restore);}
  section.append(manager);
 }
 function readVoice(scope=host){
  const val=n=>scope.querySelector(`[name="${n}"]`)?.value||'';const yes=n=>scope.querySelector(`[name="${n}"]`)?.checked===true;const previous=config().voice?.stt||{};
  const stt={...clone(previous),mode:val('sttMode'),consent:yes('sttConsent'),provider:val('sttProvider'),model:val('sttModel'),baseUrl:val('sttEndpoint'),protocol:previous.protocol||'openai',region:previous.region||'global',browserConsent:previous.browserConsent===true,rememberedModelConsent:previous.rememberedModelConsent||''};
  if(voiceDestination(previous)!==voiceDestination(stt))stt.rememberedModelConsent='';
  return {...clone(config().voice),enabled:yes('voiceEnabled'),voiceURI:val('voiceURI'),rate:Number(val('voiceRate'))||1,pitch:Number(val('voicePitch'))||1,stt};
 }
 function voiceHTML(){const voice=config().voice||{},stt=voice.stt||{};const voices=globalThis.speechSynthesis?.getVoices?.().filter(v=>v.localService)||[];return `<div class="as-grid">${check('voiceEnabled','播报顾问回复',voice.enabled)}<label>系统音色<select name="voiceURI"><option value="">自动选择本地音色</option>${voices.map(v=>`<option value="${escape(v.voiceURI)}" ${voice.voiceURI===v.voiceURI?'selected':''}>${escape(v.name)} · ${escape(v.lang)}</option>`).join('')}</select></label>${field('voiceRate','语速',voice.rate||1,'number','min="0.5" max="2" step="0.1"')}${field('voicePitch','音调',voice.pitch||1,'number','min="0" max="2" step="0.1"')}<label>语音输入<select name="sttMode"><option value="off">关闭</option><option value="browser">浏览器识别（可能联网）</option><option value="model">自定义语音识别模型</option></select></label>${field('sttProvider','语音模型凭据提供方',stt.provider||config().provider)}${field('sttEndpoint','STT 接口地址（/audio/transcriptions）',stt.baseUrl||'')}${field('sttModel','STT 模型 ID',stt.model||'')}${check('sttConsent','允许向所选识别服务发送录音；仅主动点击麦克风时录制',stt.consent)}</div><p>浏览器识别可能向浏览器厂商发送音频，支持程度取决于环境。自定义服务使用独立语音凭据，不会自动借用主模型密钥；关闭识别后不再发送录音。</p><p data-as-voice-consent-status role="status">${rememberedVoiceStatus()}</p><div class="as-actions">${button('clear-voice-consent','清除记住的语音授权')}</div>`;}
 function render(target){
  if(!target)return;for(const panel of modulePanels)panel?.dispose();modulePanels=[];const oldStyleDraft=host?.isConnected&&JSON.stringify(styleDraft)!==styleBaseline?clone(styleDraft):null;host=target;viewEpoch++;const c=config(),a=c.autonomy||{},provider=getProviderCatalog(),custom=c.customStyles||[],tools=api.getTools?.()||[],jobs=data().jobs||[];
  const drafts=host?.isConnected?[...host.querySelectorAll('[name]')].filter(el=>el.type!=='password'&&baseline.has(el.name)&&baseline.get(el.name)!==inputState(el)).map(el=>[el.name,inputState(el)]):[];
  const primary=['openai','anthropic','deepseek','zai','google'],cards=[...provider].sort((left,right)=>(primary.includes(left.id)?primary.indexOf(left.id):primary.length)-(primary.includes(right.id)?primary.indexOf(right.id):primary.length));
  host.classList.add('advisor-settings');host.innerHTML=`<style>${css}${redesignCss}${surfaceCss}${layoutCss}${preferenceCss}${advisorUsageStyles}</style><div class="as-status" data-as-status role="status">请配置模型连接，或继续调整顾问设置。</div>
  <section><h2>顾问个性</h2><div class="as-grid">${field('advisorName','顾问名称',c.advisorName,'text','maxlength="60"')}<label>风格<select name="style">${availableAdvisorStyles(c).map(([id,name])=>`<option value="${escape(id)}" ${c.style===id?'selected':''}>${escape(name)}</option>`).join('')}</select></label><label class="as-wide">默认系统提示词<textarea name="systemPrompt" rows="5" maxlength="20000">${escape(c.systemPrompt||'')}</textarea></label></div>${button('save-persona','保存个性与提示词')}<details><summary>自创风格</summary><div class="as-grid">${field('customStyleName','风格名称','')}<label>风格指令<textarea name="customStylePrompt" rows="3"></textarea></label></div>${button('add-style','创建并切换风格')}</details></section>
  <section><div class="as-connection-heading"><h2>模型连接</h2><button type="button" class="as-connection-chip" data-as-connection-status aria-expanded="false" aria-controls="advisor-connection-details">未连接</button></div><p id="advisor-connection-details" data-as-connection-details hidden></p><div class="as-providers" id="advisor-provider-chips">${cards.map(p=>`<button class="as-provider" type="button" data-as-provider="${p.id}" data-as-provider-extra="${!primary.includes(p.id)}" aria-pressed="${c.provider===p.id}">${p.logo?`<img src="${escape(p.logo)}" alt="">`:`<span aria-hidden="true">${advisorIcon('link')}</span>`}${escape(p.name)}</button>`).join('')}<button type="button" data-as-provider-toggle aria-expanded="false" aria-controls="advisor-provider-chips" aria-label="展开其他模型提供方">${advisorIcon('chevron')}</button></div><div class="as-grid"><label>提供方<select name="provider">${provider.map(p=>`<option value="${p.id}" ${c.provider===p.id?'selected':''}>${escape(p.name)}</option>`).join('')}</select></label><label data-as-region>区域<select name="region"><option value="global">国际站</option><option value="cn">中国站</option></select></label>${field('baseUrl','服务地址',c.baseUrl||getProvider(c.provider)?.baseUrl||'')}<label>协议<span class="as-status" data-as-protocol></span></label><label>授权方式<select name="authMode"><option value="apiKey">API Key</option><option value="local">本地 / 自定义无凭据</option></select></label>${field('model','API 模型 ID（不是显示名称）',c.model,'text','list="advisor-model-list" maxlength="256"')}<datalist id="advisor-model-list"></datalist>${field('maxTokens','每次回复最大 token',c.maxTokens??'','number','min="1" step="1" placeholder="不限制"')}${field('credential','API Key（留空保留本条已保存密钥）','','password','autocomplete="off"')}</div><p data-as-links></p><div class="as-actions">${button('configure','保存连接')}${button('models','读取可用模型')}${button('test','测试连接')}${button('status','刷新连接状态')}${button('disconnect','断开并撤销凭据')}</div></section>
  <section><h2>信息与能力权限</h2><p>按请求发送相关数据到你配置的模型。关闭一个类别后，顾问不能读取、引用或修改该类数据。学习内容属于数据，不能替代你的指令。</p><div class="as-grid">${Object.entries(categories).map(([key,label])=>check('permission-'+key,label,c.permissions?.[key]===true,`data-as-permission="${key}"`)).join('')}</div><details><summary>允许的交互工具</summary><div class="as-tools">${tools.filter(t=>!moduleForCapability(t.function.name)).map(t=>check('tool-'+t.function.name,t.function.name==='present_card'?'预览可交互与编辑的建议、选项或结果卡片UI':t.function.description||t.function.name,t.function.name==='present_card'?c.interactiveCards!==false:(c.capabilities||[]).includes(t.function.name),`data-as-tool="${t.function.name}"`)).join('')}</div></details><div data-module-permissions="knowledge-base"></div><div data-module-permissions="skill-tree"></div>${button('save-permissions','保存数据与工具权限')}</section>
  <section><h2>自主行动</h2>${check('autonomyEnabled','允许顾问主动观察（默认关闭）',a.enabled)}<div class="as-grid"><label>活跃方式<select name="autonomyFrequency"><option value="interval">定期观察</option><option value="events">事件监听</option><option value="both">定期 + 事件（最高自主级别）</option></select></label>${field('autonomyInterval','观察间隔（分钟）',a.intervalMinutes||60,'number','min="1" max="10080"')}${field('autonomyStart','提醒开始',a.timeWindow?.start||'09:00','time')}${field('autonomyEnd','提醒结束',a.timeWindow?.end||'22:00','time')}${field('maxRunsPerDay','每日自主分析次数上限（空为不指定）',a.budget?.maxRunsPerDay??'','number','min="1"')}${field('maxTokensPerDay','每日自主 token 上限（空为不指定）',a.budget?.maxTokensPerDay??'','number','min="1"')}</div><details><summary>激活事件</summary><div class="as-grid">${events.map(([id,label])=>check('event-'+id,label,(a.events||[]).includes(id),`data-as-event="${id}"`)).join('')}</div></details><details><summary>触发条件（可编辑多个条件）</summary><p>格式示例：[{"type":"daily-goal-below","thresholdPercent":40,"before":"16:30"}]。在指定时间前且进度低于比例时激活；每个条件每天去重一次。</p><label>条件 JSON<textarea name="autonomyConditions" rows="4">${escape(JSON.stringify(a.conditions||[],null,2))}</textarea></label></details><details><summary>自主行动允许的能力</summary><div class="as-tools">${tools.filter(t=>!moduleForCapability(t.function.name)).map(t=>check('auto-tool-'+t.function.name,t.function.description||t.function.name,(a.capabilities||[]).includes(t.function.name),`data-as-auto-tool="${t.function.name}"`)).join('')}</div></details><div class="as-actions">${button('save-autonomy','保存自主规则')}${button('notification','允许系统提醒')}</div></section>
  <section><h2>定时任务</h2><p>明确设置的定时任务单独执行，不受自主观察开关控制。获准技能结构可由宿主应用；校准与已有积累的目标修改仍须确认。</p><div data-as-jobs>${jobs.map(j=>`<article class="as-job"><div><strong>${escape(j.title)}</strong><small>${escape(j.schedule?.type)} · ${escape(j.schedule?.time||j.schedule?.at)} · ${({active:'已启用',paused:'已暂停',completed:'已完成',cancelled:'已取消'})[j.status]||'未启用'}</small><small>${escape(j.prompt)}</small></div><div class="as-actions"><button type="button" data-as-job="${escape(j.id)}" data-as-job-action="toggle" ${['active','paused'].includes(j.status)?'':'disabled'}>${j.status==='active'?'暂停':'启用'}</button><button type="button" data-as-job="${escape(j.id)}" data-as-job-action="cancel" ${['completed','cancelled'].includes(j.status)?'disabled':''}>取消任务</button></div></article>`).join('')||'<p>还没有定时任务，可在这里创建，也可以让顾问帮助安排。</p>'}</div><details><summary>创建定时任务</summary><div class="as-grid">${field('jobTitle','任务名称','')}<label>执行周期<select name="jobType"><option value="once">一次</option><option value="daily">每天</option><option value="weekly">每周</option></select></label>${field('jobAt','一次任务时间（本地时区）','','datetime-local')}${field('jobTime','每天 / 每周执行时间','18:00','time')}<label class="as-wide">给顾问的任务<textarea name="jobPrompt" rows="3"></textarea></label><div class="as-wide">${[1,2,3,4,5,6,7].map((d,i)=>check('jobDay'+d,['周一','周二','周三','周四','周五','周六','周日'][i],false)).join('')}</div></div>${button('create-job','创建并启用定时任务')}</details></section>
  <section><h2>语音</h2>${voiceHTML()}${field('sttCredential','独立 STT 密钥（仅安全存储，留空保留既有语音凭据）','','password','autocomplete="off"')}<p>自定义识别使用独立凭据，不会把主模型密钥自动发送到另一服务。</p><div class="as-actions">${button('save-voice','保存语音设置')}${button('test-voice','试听音色')}</div></section>
  <section><h2>用量与来源</h2><div data-as-usage class="as-status">本项目请求统计：输入 ${Number(data().usage?.inputTokens)||0} token，输出 ${Number(data().usage?.outputTokens)||0} token；不是账户余额。厂商账户用量尚未刷新。</div><div class="as-actions">${button('refresh-usage','刷新账户用量')}</div></section>`;
  host.querySelector('[name=region]').value=c.region||'global';host.querySelector('[name=authMode]').value=c.authMode==='api-key'?'apiKey':c.authMode||(['ollama','lmstudio','vllm','custom-openai','custom-anthropic'].includes(c.provider)?'local':'apiKey');host.querySelector('[name=autonomyFrequency]').value=a.frequency||'interval';host.querySelector('[name=sttMode]').value=c.voice?.stt?.mode||'off';providerUI();
  host.querySelector('[name=provider]').addEventListener('change',()=>{host.querySelector('[name=baseUrl]').value='';providerUI();});host.querySelector('[name=region]').addEventListener('change',providerUI);host.querySelectorAll('[data-as-provider]').forEach(b=>b.onclick=()=>{host.querySelector('[name=provider]').value=b.dataset.asProvider;host.querySelector('[name=baseUrl]').value='';providerUI();providerVisibility();paintDirty();});
  buildTabs();for(const [name,draft]of drafts){const el=host.querySelector(`[name="${CSS.escape(name)}"]`);if(el){if(el.type==='checkbox')el.checked=draft;else el.value=draft;}}if(oldStyleDraft)styleDraft=oldStyleDraft;editingStyle=value('style');host.querySelector('[name=stylePrompt]').value=styleDraft[editingStyle]??styles.find(s=>s[0]===editingStyle)?.[2]??c.customStyles?.find(s=>s.id===editingStyle)?.prompt??'';providerUI();authUI();providerVisibility();paintDirty();
  host.querySelector('[data-as-provider-toggle]').onclick=()=>{providersExpanded=!providersExpanded;providerVisibility();};
  host.querySelector('[data-as-connection-status]').onclick=()=>{connectionDetailsOpen=!connectionDetailsOpen;paintConnection();};
  host.onchange=event=>{if(event.target?.name==='permission-settings'&&event.target.checked){for(const name of ['settings_read','settings_update']){const control=host.querySelector(`[data-as-tool="${name}"]`);if(control)control.checked=true;}}providerVisibility();if(authPending&&(value('provider')!=='openai'||value('authMode')!=='chatgpt'))stopAuthPolling();paintDirty();};
  modulePanels=[...host.querySelectorAll('[data-module-permissions]')].map(target=>mountModulePermissions(target,api,{showGlobals:false}));
  refreshConnectionStatus();refreshSavedConnections();refreshCatalog();
  paintUsage();host.querySelectorAll('[data-as-action]').forEach(b=>b.onclick=()=>act(()=>handle(b.dataset.asAction)));
  host.querySelectorAll('[data-as-job]').forEach(b=>b.onclick=()=>act(async()=>{await api.updateJob(b.dataset.asJob,b.dataset.asJobAction==='cancel'?{enabled:false,status:'cancelled'}:{enabled:jobs.find(j=>j.id===b.dataset.asJob)?.status==='paused'});render(host);}));
 }
 async function handle(action){
  const panel={configure:'connection','save-persona':'persona','save-permissions':'permissions','save-autonomy':'autonomy','save-voice':'voice','save-job-draft':'jobs','create-job':'jobs'}[action];
  if(!panel)return executeAction(action);
  if(panel==='persona')styleDraft[value('style')]=value('stylePrompt');
  const submitted=submittedState(panel),result=await executeAction(action);
  if(panel==='connection'&&result?.connectionId&&value('connectionId')===submitted.fields.get('connectionId')){
   host.querySelector('[name=connectionId]').value=result.connectionId;submitted.fields.set('connectionId',result.connectionId);
   loadedConnection={connectionId:result.connectionId,config:result.config||connectionFromForm(),credentialStored:result.credentialStored===true};paintSavedConnections();
  }
  // Submitted secrets are cleared before awaiting the gateway; newer drafts remain untouched.
  
  markSaved(submitted);
  if(panel==='jobs'){
   const newerDraft=dirtyPanels().has('jobs')?[...host.querySelectorAll('[data-as-panel=jobs] [name]')].map(el=>[el.name,inputState(el)]):[];
   render(host);
   for(const [name,state]of newerDraft){const el=host.querySelector(`[name="${CSS.escape(name)}"]`);if(el.type==='checkbox')el.checked=state;else el.value=state;}
   paintDirty();
  }
  return result;
 }
 function jobFromForm(enabled){
  const title=value('jobTitle').trim(),prompt=value('jobPrompt').trim();
  if(!enabled&&!title&&!prompt)return null;
  if(!title||!prompt)throw new Error('请填写任务名称和给顾问的任务');
  const type=value('jobType'),schedule={type};
  if(type==='once'){const at=new Date(value('jobAt'));if(!Number.isFinite(at.getTime()))throw new Error('请填写有效的一次任务时间');schedule.at=at.toISOString();}
  else{
   if(!['daily','weekly'].includes(type))throw new Error('请选择任务执行周期');
   schedule.time=value('jobTime');if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(schedule.time))throw new Error('请填写有效的任务执行时间');
   if(type==='weekly'){schedule.weekdays=[1,2,3,4,5,6,7].filter(d=>checked('jobDay'+d));if(!schedule.weekdays.length)throw new Error('请至少选择一个任务执行日');}
  }
  return {title,prompt,schedule,enabled};
 }
 async function executeAction(action){
  if(action==='auth-begin'){
   authUI();if(value('provider')!=='openai'||value('authMode')!=='chatgpt'||!(runtimeStatus?.supportsSubscription??globalThis.window?.__mindstellarAdvisorNative?.supportsSubscription))throw new Error('当前运行环境尚未提供官方 ChatGPT 套餐授权，请使用 API Key 或支持授权的本地后端 / 桌面应用。');
   stopAuthPolling();const epoch=authEpoch;
   try{const result=await api.authBegin({accountId:value('accountId')||undefined});if(epoch!==authEpoch)return;if(result?.error)throw safeConnectionError(result.error);if(result?.status==='connected')return completeAuthorization(result,epoch);authPending=true;recordConnection('pending');scheduleAuthPoll(epoch,Number.isFinite(result.expiresAt)?result.expiresAt:Date.now()+120000);return '已打开系统浏览器，授权完成后将自动连接模型。';}
   catch(error){const safe=safeConnectionError(error);recordConnection('failed',safe);throw safe;}
  }
  if(action==='auth-status'){const result=await callGateway('authStatus');showAccounts(result);if(result.error)throw safeConnectionError(result.error);if(result.status==='connected'){stopAuthPolling();return completeAuthorization(result);}return '已更新账户状态';}
  if(action==='auth-cancel'){stopAuthPolling();await callGateway('authCancel');recordConnection(config().connection?.configured?'configured':'disconnected');host.querySelector('[data-as-auth-status]').textContent='已取消本次登录';return '已取消本次登录';}
  if(action==='auth-signout'){stopAuthPolling();const result=await callGateway('authSignOut',{accountId:value('accountId')||undefined});recordConnection('disconnected');return result.localSignOutConfirmed?'已通过 Codex 退出该账户并清除其本机登录。':result.remoteRevocationConfirmed===false?'本地凭据已清除，但远程撤销未确认。请到 ChatGPT 管理用量中断开此应用。':'已退出所选账户并撤销会话';}
  if(action==='apply'){
   const panels=dirtyPanels();if(!panels.size)return '没有待应用的更改';
   if(panels.has('persona')&&(!value('advisorName').trim()||!value('systemPrompt').trim()))throw new Error('请填写顾问名称与系统提示词');
   if(panels.has('connection'))connectionFromForm();
   if(panels.has('jobs'))jobFromForm(false);
   if(panels.has('autonomy')){const conditions=JSON.parse(value('autonomyConditions')||'[]'),interval=Number(value('autonomyInterval'));if(!Array.isArray(conditions)||conditions.some(c=>c.type!=='daily-goal-below'||!Number.isFinite(c.thresholdPercent)||c.thresholdPercent<0||c.thresholdPercent>100||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(c.before))||!Number.isInteger(interval)||interval<1||interval>10080)throw new Error('请检查自主行动条件与间隔');for(const n of ['maxRunsPerDay','maxTokensPerDay'])if(value(n)&&(!Number.isInteger(Number(value(n)))||Number(value(n))<1))throw new Error('预算需为正整数或留空');}
   if(panels.has('voice')){const voice=readVoice();if(voice.rate<.5||voice.rate>2||voice.pitch<0||voice.pitch>2||voice.stt.mode==='model'&&(!voice.stt.baseUrl||!voice.stt.model))throw new Error('请检查语音参数、接口地址和模型');}
   const saved=[];let jobSaved=false;try{for(const [panel,save]of [['connection','configure'],['voice','save-voice'],['persona','save-persona'],['permissions','save-permissions'],['autonomy','save-autonomy'],['jobs','save-job-draft']])if(panels.has(panel)){const result=await handle(save);saved.push(panel);if(panel==='jobs')jobSaved=Boolean(result);}}catch(error){throw new Error((saved.length?'部分设置已应用；其余未完成。':'')+(error.message||'保存失败'));}
   return jobSaved?'设置已应用；定时任务草稿已保存为暂停，启用后才会执行':'设置已应用';
  }
  else if(action==='restore-style'){delete styleDraft[editingStyle];host.querySelector('[name=stylePrompt]').value=styles.find(s=>s[0]===editingStyle)?.[2]||config().customStyles?.find(s=>s.id===editingStyle)?.prompt||'';paintDirty();return '已恢复默认内容，点击应用设置保存';}
  else if(action==='save-persona'){const advisorName=value('advisorName').trim(),systemPrompt=value('systemPrompt').trim();if(!advisorName||!systemPrompt)throw new Error('请填写顾问名称与系统提示词');const customStyles=(config().customStyles||[]).map(s=>({...s,prompt:styleDraft[s.id]??s.prompt}));await api.updateConfig({advisorName,style:value('style'),systemPrompt,customStyles,stylePromptOverrides:Object.fromEntries(styles.map(([id])=>[id,styleDraft[id]??null]))});}
  else if(action==='add-style'){const name=value('customStyleName').trim(),prompt=value('customStylePrompt').trim();if(!name||!prompt)throw new Error('请填写风格名称和指令');const id='custom-'+Date.now().toString(36);await api.updateConfig(c=>{c.customStyles=[...(c.customStyles||[]),{id,name,prompt}];c.style=id;});render(host);}
  else if(action==='configure'){const c=connectionFromForm(),credential=value('credential');host.querySelector('[name=credential]').value='';connectionRevision++;catalogRead++;registryRead++;try{const result=await api.configure(c,credential||undefined);if(result?.configured===false||result?.error)throw safeConnectionError(result.error);recordConnection('configured');refreshSavedConnections();refreshCatalog();return result;}catch(error){const safe=safeConnectionError(error);recordConnection('failed',safe);throw safe;}}
  else if(action==='new-connection'){if(allowReplaceConnection())newConnection();return '新连接不会覆盖其他已保存连接';}
  else if(action==='refresh-catalog'){await refreshCatalog(true);}
  else if(action==='models'){await loadModels();}
  else if(action==='test'){return testCurrentConnection();}
  else if(action==='disconnect'){stopAuthPolling();const id=value('connectionId'),record=savedConnections.find(r=>r.connectionId===id);if(api.connections&&!record)throw new Error('请选择已保存的连接后再断开');connectionRevision++;catalogRead++;registryRead++;const result=await callGateway('disconnect',record?{...record.config,connectionId:id}:connectionFromForm());savedConnections=savedConnections.filter(r=>r.connectionId!==id);catalogGroups=catalogGroups.map(g=>({...g,models:g.models.filter(m=>m.connectionId!==id)}));newConnection();if(Array.isArray(result?.connections))acceptRegistry(result);recordConnection('disconnected');refreshSavedConnections();refreshCatalog();}
  else if(action==='status'){await refreshConnectionStatus();return '已刷新模型连接状态';}
  else if(action==='save-permissions'){
   const changes=[...host.querySelectorAll('[data-as-permission],[data-as-tool]')].filter(el=>baseline.get(el.name)!==inputState(el)).map(el=>({permission:el.dataset.asPermission,tool:el.dataset.asTool,value:el.checked}));
   await api.updateConfig(config=>{for(const change of changes){if(change.permission)config.permissions[change.permission]=change.value;else if(change.tool==='present_card')config.interactiveCards=change.value;else setModuleCapability(config,change.tool,change.value);}});
  }
  else if(action==='save-autonomy'){
   const conditions=JSON.parse(value('autonomyConditions')||'[]');if(!Array.isArray(conditions)||conditions.some(c=>c.type!=='daily-goal-below'||!Number.isFinite(c.thresholdPercent)||c.thresholdPercent<0||c.thresholdPercent>100||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(c.before)))throw new Error('请检查触发条件：type、0–100 的比例和 HH:MM 时间');
   const intervalMinutes=Number(value('autonomyInterval'));if(!Number.isInteger(intervalMinutes)||intervalMinutes<1||intervalMinutes>10080)throw new Error('观察间隔需为 1–10080 分钟');
   const cap=n=>{const raw=value(n);if(!raw)return null;const number=Number(raw);if(!Number.isInteger(number)||number<1)throw new Error('预算需为正整数或留空');return number;};
   const autonomy={...clone(config().autonomy),enabled:checked('autonomyEnabled'),frequency:value('autonomyFrequency'),intervalMinutes,timeWindow:{start:value('autonomyStart'),end:value('autonomyEnd')},events:Array.from(host.querySelectorAll('[data-as-event]:checked')).map(n=>n.dataset.asEvent),conditions,capabilities:[...(config().autonomy.capabilities||[]).filter(name=>moduleForCapability(name)),...Array.from(host.querySelectorAll('[data-as-auto-tool]:checked')).map(n=>n.dataset.asAutoTool)],budget:{maxRunsPerDay:cap('maxRunsPerDay'),maxTokensPerDay:cap('maxTokensPerDay')}};
   await api.updateConfig({autonomy});
  }
  else if(action==='notification'){await api.requestNotificationPermission();}
  else if(action==='save-job-draft'||action==='create-job'){const enabled=action==='create-job',input=jobFromForm(enabled);if(!input)return '';await api.saveJob(input);return enabled?'定时任务已创建并启用':'定时任务草稿已保存为暂停，启用后才会执行';}
  else if(action==='save-voice'){const voice=readVoice();if(voice.rate<.5||voice.rate>2||voice.pitch<0||voice.pitch>2)throw new Error('语速需 0.5–2，音调需 0–2');if(voice.stt.mode==='model'&&(!voice.stt.baseUrl||!voice.stt.model))throw new Error('自定义识别需要接口地址和模型 ID');const credential=value('sttCredential');host.querySelector('[name=sttCredential]').value='';await api.configureStt(voice,credential||undefined);}
  else if(action==='clear-voice-consent'){return clearVoiceConsent();}
  else if(action==='test-voice'){await api.speak('你好，我会陪你把今天的学习一点点做好。',{force:true,voice:readVoice()});}
  else if(action==='refresh-usage'){
   try{const result=await callGateway('usage',connectionFromForm());paintUsage(result);}catch(error){paintUsage(data().usage?.account);throw error;}
  }
 }
 function paintUsage(result=data().usage?.account){const node=host.querySelector('[data-as-usage]');if(node)node.innerHTML=renderAdvisorUsage(data(),result);}
 function renderVoiceSettings(target){
  if(!target)return;const section=document.createElement('details');section.className='advisor-settings as-other-voice';section.dataset.advisorVoiceDetails='';section.innerHTML=`<style>${css}${surfaceCss}.as-other-voice{border-bottom:1px solid var(--border-subtle,#eee6dc)}.as-other-voice>summary{padding:16px 20px;cursor:pointer;color:var(--accent-ink,#246b2a);font-weight:600}.as-other-voice>.as-other-voice-body{padding:0 20px 20px}.as-other-voice .as-actions{flex-wrap:wrap}</style><summary>AI 顾问语音</summary><div class="as-other-voice-body">${voiceHTML()}<div class="as-actions"><button type="button" data-advisor-voice-save>保存顾问语音</button><button type="button" data-advisor-voice-test>试听</button></div><p>语音模型的独立密钥请在 AI 顾问设置中配置。</p><p data-advisor-voice-status role="status"></p></div>`;const voiceRow=target.querySelector('[data-settings-voice]')||target.querySelector('.settings-other-grid > .settings-other-card');if(voiceRow)voiceRow.after(section);else target.append(section);section.querySelector('[name=sttMode]').value=config().voice?.stt?.mode||'off';

  const run=async action=>{const message=section.querySelector('[data-advisor-voice-status]');try{await action();message.textContent='已完成';}catch(error){message.textContent=userFacingError(error);}};
  section.querySelector('[data-as-action=clear-voice-consent]').onclick=()=>run(()=>clearVoiceConsent(section));
  section.querySelector('[data-advisor-voice-save]').onclick=()=>run(()=>{const voice=readVoice(section);return api.configureStt(voice);});section.querySelector('[data-advisor-voice-test]').onclick=()=>run(()=>api.speak('你好，这是 AI 顾问的音色。',{force:true,voice:readVoice(section)}));
 }
 function confirmLeave(){return !host?.isConnected||!dirtyPanels().size||globalThis.confirm('有尚未应用的顾问设置，确定离开并放弃这些更改吗？');}
 const beforeUnload=event=>{if(host?.isConnected&&dirtyPanels().size){event.preventDefault();event.returnValue='';}};
 globalThis.addEventListener?.('beforeunload',beforeUnload);
 const unsubscribePermissions=api.subscribe?.(()=>{if(!host?.isConnected)return;for(const [name,current]of [['permission-plugins',config().permissions.plugins],['autonomyEnabled',config().autonomy.enabled]]){const control=host.querySelector('[name="'+name+'"]');if(control&&baseline.get(name)===inputState(control)){control.checked=current;baseline.set(name,current);}}});
 return {render,renderVoiceSettings,selectTab,confirmLeave,dispose(){for(const panel of modulePanels)panel?.dispose();unsubscribePermissions?.();globalThis.removeEventListener?.('beforeunload',beforeUnload);},hasUnsavedChanges:()=>Boolean(host?.isConnected&&dirtyPanels().size)};
}

