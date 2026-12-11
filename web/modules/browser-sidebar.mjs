import {BROWSER_EXTENSION_ORIGIN,isPackagedWorkspace} from './browser-release.mjs';
import {ACCOUNT_CURRENT} from './account-session-store.mjs';

const channel='mindstellar-sidebar/v1';
const lastAccount='mindstellar-sidebar-account';
const routeKey=id=>'mindstellar-sidebar-page:'+encodeURIComponent(id||'guest');
const actionable=new Set(['save-selection','save-page','save-file','ask-selection','ask-page','timetable']);

export function inBrowserSidebar(win){
 return isPackagedWorkspace(win)&&win.parent!==win&&win.location.ancestorOrigins?.[0]===BROWSER_EXTENSION_ORIGIN;
}

// Only the account selection is shared. The normal account manager verifies the session.
export function prepareSidebarAccount(win){
 if(!inBrowserSidebar(win))return;
 const url=new URL(win.location.href),fragment=new URLSearchParams(url.hash.slice(1));
 const supplied=fragment.has('browserAccount');
 const candidate=supplied?fragment.get('browserAccount'):win.localStorage.getItem(lastAccount);
 if(candidate!==null&&(supplied||win.sessionStorage.getItem(ACCOUNT_CURRENT)===null))
  win.sessionStorage.setItem(ACCOUNT_CURRENT,candidate);
 if(supplied){fragment.delete('browserAccount');url.hash=fragment.toString();win.history.replaceState(win.history.state,'',url);}
}

export function sidebarCapture(action,capture){
 if(!actionable.has(action)||!capture||typeof capture!=='object')throw Error('无法识别网页内容，请重新选择。');
 if(action==='timetable')return capture.payload;
 const url=new URL(capture.url);
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('此网页地址不支持导入。');
 const item={kind:action.endsWith('selection')?'selection':action==='save-file'?'file':'page',
  title:String(capture.title||url.hostname),url:url.href,text:String(capture.text||'')};
 if(capture.truncated===true)item.truncated=true;
 if(item.kind==='file'){
  if(typeof capture.base64!=='string'||!capture.filename)throw Error('没有收到完整文件，请重新下载。');
  const bytes=Uint8Array.from(atob(capture.base64),c=>c.charCodeAt(0));
  item.file=new File([bytes],String(capture.filename).split(/[\\/]/).pop(),{type:String(capture.mime||'application/octet-stream')});
 }else if(!item.text.trim())throw Error('没有可读取的文字，请选中文字后重试。');
 return item;
}

async function timetablePreview(win,payload,id){
 await win.openTimetableImportModal();
 await win.selectTimetableImportSource('academic');
 if(!win.__mindstellarImportCenterReady)throw Error('课表导入未就绪，请重新打开知星。');
 return new Promise((resolve,reject)=>{
  const done=error=>{win.clearTimeout(timer);win.document.removeEventListener('mindstellar-academic-ack',ack);error?reject(Error(error)):resolve();};
  const ack=e=>{if(e.detail?.requestId===id)done(e.detail.ok?'':e.detail.error||'课表解析失败，请检查当前页面。');};
  const timer=win.setTimeout(()=>done('课表解析超时，请重新读取。'),30000);
  win.document.addEventListener('mindstellar-academic-ack',ack);
  win.document.dispatchEvent(new win.CustomEvent('mindstellar-academic-result',{detail:{requestId:id,payload}}));
 });
}

export function initializeBrowserSidebar({win=window,api,plugins,account}){
 const panel=inBrowserSidebar(win),pending=new Map(),receiving=new Map();
 let hasExplicitDestination=false;
 const post=message=>win.parent.postMessage({channel,...message},BROWSER_EXTENSION_ORIGIN);
 const dispatch=message=>win.document.dispatchEvent(new win.CustomEvent('mindstellar-browser-request',{detail:{channel,...message}}));
 const installed=id=>{const p=api.getState().settings?.plugins?.[id];return p?.status==='installed'&&p.enabled===true;};
 function request(method,params={}){
  if(!panel&&!['permissions.list','permissions.revoke','academic.launch','academic.read','page.begin','page.read','page.act','page.confirm','page.cancel','page.end','page.stop'].includes(method))
   return Promise.reject(Error('请在知星侧边栏使用此功能。'));
  return new Promise((resolve,reject)=>{
   const id=win.crypto.randomUUID();
   const timer=win.setTimeout(()=>{pending.delete(id);reject(Error('扩展未响应，请打开知星侧边栏后重试。'));},method==='permissions.list'?2200:120000);
   pending.set(id,{resolve,reject,timer});
   (panel?post:dispatch)({type:'request',id,method,params});
  });
 }
 function settle(message){
  if(message?.channel!==channel||message.type!=='result')return;
  const task=pending.get(message.id);if(!task)return;
  pending.delete(message.id);win.clearTimeout(task.timer);
  if(message.ok)task.resolve(message.result);else task.reject(Error(message.error||'操作未完成，请重新打开侧边栏。'));
 }
 const advisorBridge={request};
 function announce(){
  const advisorInstalled=installed('ai-advisor');
  plugins.getRuntime('ai-advisor')?.setBrowserBridge?.(advisorInstalled&&(panel||win.__mindstellarBrowserConnectedAt)?advisorBridge:null);
  if(panel)post({type:'ready',advisorInstalled});
 }
 async function handle(message){
  const {action,capture,id}=message,item=sidebarCapture(action,capture);
  if(action==='timetable'){
   if(!api.workspace.navigate('timetable'))throw Error('请先完成侧栏中正在编辑的内容。');
   return timetablePreview(win,item,id);
  }
  const ask=action.startsWith('ask-'),plugin=ask?'ai-advisor':'knowledge-base';
  if(!installed(plugin)){
   api.workspace.settings('plugins');
   throw Error('请先在插件市场安装并启用'+(ask?' AI 顾问':'知识库')+'，再重试。');
  }
  if(await plugins.open(plugin)===false)throw Error('请先完成侧栏中正在编辑的内容。');
  if(ask){
   const advisor=plugins.getRuntime(plugin);
   if(!advisor?.openBrowserDraft)throw Error('请更新 AI 顾问后重试。');
   await advisor.openBrowserDraft(item);
  }else{
   const workspace=await plugins.knowledgeWorkspace();
   if(!workspace?.importBrowserCapture)throw Error('请更新知识库后重试。');
   return await workspace.importBrowserCapture(item);
  }
 }
 function receive(event){
  if(!panel||event.origin!==BROWSER_EXTENSION_ORIGIN||event.source!==win.parent)return;
  const message=event.data;if(message?.channel!==channel)return;
  if(message.type==='result')return settle(message);
  if(message.type==='academic-open'){
   hasExplicitDestination=true;
   if(!api.workspace.navigate('timetable')){api.toast('请先完成当前编辑，再打开课表导入。');return;}
   Promise.resolve(win.openTimetableImportModal({readCurrent:message.read===true})).catch(()=>api.toast('请从课表页面重新打开导入。'));
   return;
  }
  if(message.type==='permissions-changed')return win.dispatchEvent(new win.Event('mindstellar-browser-permissions-changed'));
  if(message.type==='page-stopped'){
   const advisor=plugins.getRuntime('ai-advisor');
   advisor?.onBrowserStopped?.();
   // A later user instruction must begin a fresh tab session and obtain its own grants.
   if(installed('ai-advisor'))advisor?.setBrowserBridge?.(advisorBridge);
   return;
  }
  if(message.type==='page-navigation')return plugins.getRuntime('ai-advisor')?.onBrowserNavigation?.({url:message.url,crossOrigin:message.crossOrigin===true});
  if(message.type!=='capture'||typeof message.id!=='string'||receiving.has(message.id))return;
  hasExplicitDestination=true;
  const {id}=message;receiving.set(id,true);post({type:'capture-received',id});
  handle(message).then(value=>post({type:'capture-result',id,ok:true,cancelled:value===null,status:value?.status}),error=>{
   const feedback=error?.message||'接收未完成，请重新选择网页内容。';
   api.toast(feedback);post({type:'capture-result',id,ok:false,error:feedback});
  }).finally(()=>receiving.delete(id));
 }
 win.addEventListener('message',receive);
 if(panel)win.addEventListener('pagehide',()=>post({type:'workspace-unloading'}));
 if(!panel)win.document.addEventListener('mindstellar-browser-result',e=>settle(e.detail));
 win.addEventListener('mindstellar-plugins-changed',announce);
 win.document.addEventListener('mindstellar-academic-ready',()=>{win.__mindstellarBrowserConnectedAt=Date.now();announce();});
 if(!panel){
  win.document.addEventListener('mindstellar-browser-event',event=>{
   const message=event.detail;
   if(message?.type==='page-navigation')plugins.getRuntime('ai-advisor')?.onBrowserNavigation?.({url:message.url,crossOrigin:message.crossOrigin===true});
   if(message?.type==='page-stopped'){
    plugins.getRuntime('ai-advisor')?.onBrowserStopped?.();announce();
   }
  });
  win.document.dispatchEvent(new win.CustomEvent('mindstellar-academic-ping'));
 }
 if(panel){
  const bar=win.document.querySelector('.workspace-mobile-bar');
  const avatar=win.document.createElement('button');
  avatar.type='button';avatar.className='browser-sidebar-account';avatar.innerHTML=api.icon('user');
  avatar.onclick=()=>api.workspace.settings('account');
  bar?.append(avatar);
  let selected=win.sessionStorage.getItem(ACCOUNT_CURRENT),restored=false;
  const restore=state=>{
   const label=state.user?'切换账号 · '+(state.user.name||state.user.email||'当前账号'):'登录知星';
   avatar.title=label;avatar.setAttribute('aria-label',label);
   if(state.user?.avatarUrl?.startsWith('blob:')){
    if(avatar.firstElementChild?.src!==state.user.avatarUrl){
     const img=win.document.createElement('img');img.alt='';img.src=state.user.avatarUrl;avatar.replaceChildren(img);
    }
   }else if(avatar.firstElementChild?.tagName!=='svg')avatar.innerHTML=api.icon('user');
   if(state.status==='loading')return;
   const id=state.user?.id;
   if(id){win.localStorage.setItem(lastAccount,id);selected=id;}
   if(restored){if(!id&&state.status==='signed-out')win.localStorage.setItem(lastAccount,'');return;}
   restored=true;
   if(hasExplicitDestination)return;
   if(selected&&!id){api.workspace.settings('account');return;}
   const route=win.localStorage.getItem(routeKey(id));
   if(route&&win.document.getElementById('page-'+route))api.workspace.navigate(route);
  };
  Promise.resolve(win.MindStellarExperience.ready).then(()=>{account.subscribe(restore);restore(account.getState());});
  win.addEventListener('mindstellar-page-changed',e=>{
   if(restored&&e.detail?.pageId)win.localStorage.setItem(routeKey(account.getState().user?.id),e.detail.pageId);
  });
  win.__mindstellarBrowserConnectedAt=Date.now();
 }
 announce();
 return {panel,request(method,params){
  if(!['permissions.list','permissions.allow','permissions.revoke','academic.launch','academic.read'].includes(method))
   return Promise.reject(Error('此操作需要在 AI 顾问中发起。'));
  return request(method,params);
 }};
}
