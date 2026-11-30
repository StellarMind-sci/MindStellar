import {createTabPicker} from './tab-picker.mjs';
import {connectControl} from './control-client.mjs';
import {channel,endSession,grantKey,hostPattern,onceKey,publicUrl,rememberHost} from './sidebar-state.mjs';
import {inspectOrAct} from './page-access.mjs';
import {downloadCapture,findDownloads} from './capture-file.mjs';
import {systemForUrl} from './academic/systems.mjs';
import {collectEams} from './academic/collect-eams.mjs';
import {captureTables} from './academic/capture.mjs';

const $=id=>document.getElementById(id);
const desktop=location.pathname==='/desktop-academic.html';
const picker=createTabPicker(chrome,document);
const app=$('app'),delegated=location.pathname==='/control.html',panelId=delegated?location.hash.slice(1):crypto.randomUUID();
let client;
const browserWindow=await chrome.windows.getCurrent();
let windowId=browserWindow.id;
const jobKey='sidebar-job/'+windowId;
const activeTab=async()=>delegated?client.activeTab():(await chrome.tabs.query({active:true,windowId}))[0];
const safeError=e=>/^[\u4e00-\u9fff]/.test(e?.message)?e.message:'浏览器无法访问此页，请在普通网页点击知星扩展后重试';
const appOrigin=location.origin;
let academicTarget=null,launchedSchool=null;
let ready=false,advisor=false,current=null,epoch=0,confirmations=new Map(),cancelConsent=null;
let activeJob=null,delivered=null,ackTimer,operationBusy=false,readController=null,instruction=false;
let port;
let manualTarget=null;
const reservedTabs=new Set();
function clearReservation(id){
  if(reservedTabs.delete(id))void endSession(chrome,panelId+'.next-'+id);
}
function stopManual(id){
  if(manualTarget?.id!==id)return;
  manualTarget.invalid=true;readController?.abort();cancelConsent?.();
  if($('files')?.open)$('files').close('cancel');
}
function notice(message){$('status').textContent=message;$('feedback').hidden=!message;}
function jobError(message){
  if(message.startsWith('已取消')||message==='授权已取消'){notice(message);return;}
  $('operation-error-detail').textContent=message;
  if(!$('operation-error').open)$('operation-error').showModal();
}
$('dismiss').onclick=()=>notice('');
const post=data=>delegated?client?.notify(data):app.contentWindow.postMessage({channel,...data},appOrigin);
async function settings(method,params={},origin=appOrigin){
  const result=await chrome.runtime.sendMessage({type:'sidebar-settings',channel,method,params,origin});
  if(!result?.ok)throw Error(result?.error||'浏览器连接已中断');
  return result.result;
}
function reset(notify=true,clearReservations=true){
  const previous=current;
  epoch++;instruction=false;current=null;confirmations.clear();readController?.abort();cancelConsent?.();
  if($('files')?.open)$('files').close('cancel');
  if(notify&&appOrigin)post({type:'page-stopped'});
  return clearReservations?endSession(chrome,panelId):previous?endSession(chrome,panelId+'.'+previous.grantSession):Promise.resolve();
}
chrome.tabs.onRemoved.addListener(id=>{if(academicTarget?.tabId===id)academicTarget=null;clearReservation(id);stopManual(id);if(current?.id===id)void reset(true,false);});
chrome.tabs.onUpdated.addListener((id,change)=>{
  if(change.status==='loading'||change.url)clearReservation(id);
  if(change.status==='loading'||(change.url&&change.url!==manualTarget?.url))stopManual(id);
  if(current?.id!==id || !(change.status==='loading'||(change.url && change.url!==current.url)))return;
  const previous=current,url=publicUrl(change.url||previous.url);
  if(!url){void reset();return;}
  const crossed=url.origin!==previous.origin;
  confirmations.clear();cancelConsent?.();readController?.abort();
  current={...previous,url:url.href,origin:url.origin,documentId:null,session:crypto.randomUUID(),grantSession:crossed?crypto.randomUUID():previous.grantSession,requireGrant:previous.requireGrant||crossed};
  if(crossed)void endSession(chrome,panelId+'.'+previous.grantSession);
  if(instruction){
    if(crossed)notice('目标标签页已进入 '+url.origin+'，继续读取前需要核对授权');
    post({type:'page-navigation',url:url.href,crossOrigin:crossed});
  }
});
function clearDelivery(){const job=delivered;delivered=null;clearTimeout(ackTimer);return job;}
function connect(){
  if(port)return;
  const next=chrome.runtime.connect({name:'sidebar-'+panelId});
  port=next;
  next.onDisconnect.addListener(()=>{
    if(port!==next)return;
    void chrome.runtime.lastError;
    port=null;
    setTimeout(connect,200);
  });
  void handleJob();
}
// Keep consent and in-progress instructions attached while the user is deciding.
setInterval(()=>{
  if(!port||!(current||manualTarget||reservedTabs.size))return;
  try{port.postMessage({type:'keepalive'});}catch{/* onDisconnect handles recovery */}
},15000);
async function checkTab(target){
  const tab=await chrome.tabs.get(target.id).catch(()=>null);
  if(!tab || target.invalid || tab.windowId!==(target.windowId??windowId) || tab.url!==target.url || target.epoch!==epoch || target.tracked && target!==current)throw Error('目标网页已变化，请重新读取');
}
async function bind(expected,{newInstruction=false,manual=false,chosen=null}={}){
  const tab=chosen||await activeTab();
  if(!Number.isInteger(tab?.id)||!publicUrl(tab.url))throw Error('请切换到普通网页后重试');
  if(expected && (tab.id!==expected.tabId||tab.url!==expected.url))throw Error('右键操作对应的网页已切换，请重新选择');
  if(newInstruction){
    const adopt=current && !instruction && !confirmations.size && current.id===tab.id && current.url===tab.url;
    if(current && !adopt)await reset(false,false);
    instruction=true;
  }
  if(manual || current && !newInstruction && instruction && (current.id!==tab.id||current.url!==tab.url)){
    return {id:tab.id,title:tab.title||'',windowId:tab.windowId,url:tab.url,origin:new URL(tab.url).origin,epoch,session:crypto.randomUUID(),grantSession:crypto.randomUUID(),documentId:null};
  }
  if(current && (current.id!==tab.id||current.url!==tab.url))await reset();
  current??={id:tab.id,title:tab.title||'',url:tab.url,origin:new URL(tab.url).origin,epoch,session:crypto.randomUUID(),grantSession:crypto.randomUUID(),documentId:null,tracked:true};
  return current;
}
function askGrant(origin,capability,requested,needsHost,host,restore=false,pageTitle=''){
  if(cancelConsent)throw Error('请先处理当前授权请求');
  client?.focus();
  $('consent-title').textContent=restore?'恢复浏览器对此网站的访问权限？':capability==='read'?'允许知星读取这个网站？':'允许知星操作这个网站？';
  if(!restore&&pageTitle)$('consent-title').textContent='允许知星读取「'+pageTitle.slice(0,64)+'」所在的网站？';
  $('site').textContent=origin;
  $('once').hidden=requested==='always';$('always').hidden=requested==='once';$('consent').hidden=false;
  return new Promise((resolve,reject)=>{
    let settled=false;
    const finish=(value,error)=>{
      if(settled)return;settled=true;
      $('consent').hidden=true;cancelConsent=null;
      for(const id of ['deny','once','always'])$(id).onclick=null;
      error?reject(Error(error)):resolve(value);
    };
    cancelConsent=()=>finish(null,'授权已取消');
    $('deny').onclick=cancelConsent;
    for(const scope of ['once','always'])$(scope).onclick=async()=>{
      try{
        if (scope==='always'||needsHost) {
          if(!await chrome.permissions.request({origins:[hostPattern(origin)]}))return finish(null,'浏览器未授予网站权限，请在需要时重试');
          if(!host)await rememberHost(chrome,origin);
        }
        finish(scope);
      }catch{finish(null,'网站权限申请失败，请检查扩展的网站访问设置');}
    };
    (requested==='always'?$('always'):$('once')).focus();
  });
}
async function authorize(target,capability,{scope,origin=target.origin,needsHost=false,reserve=false}={}){
  if(delegated)needsHost=true;
  await checkTab(target);
  const always=grantKey(origin,capability),once=onceKey(panelId+'.'+target.grantSession,origin,capability);
  const next=onceKey(panelId+'.next-'+target.id,origin,capability);
  const [local,temporary,host]=await Promise.all([chrome.storage.local.get(always),chrome.storage.session.get([once,next]),chrome.permissions.contains({origins:[hostPattern(origin)]})]);
  target.grants??=new Set();
  if(!scope && !target.requireGrant && ((local[always] && host) || temporary[once] && (!needsHost||host))){
    target.grants.add(local[always]&&host?always:once);return;
  }
  if(!scope&&!target.requireGrant&&temporary[next]&&(!needsHost||host)){
    await chrome.storage.session.set({[once]:true});target.grants.add(once);await chrome.storage.session.remove(next);
    await checkTab(target);return;
  }
  const restore=!scope&&!host&&local[always]===true;
  const granted=await askGrant(origin,capability,restore?'always':scope,needsHost||target.requireGrant||restore,host,restore,target===manualTarget?target.title:'');
  await checkTab(target);
  if(granted==='always')await chrome.storage.local.set({[always]:true});
  else await chrome.storage.session.set({[reserve?next:once]:true});
  if(reserve){
    if(granted==='once'){reservedTabs.add(target.id);await chrome.storage.local.remove(always);}
    else await chrome.storage.session.remove(next);
  }
  if(!reserve)target.grants.add(granted==='always'?always:once);
  target.requireGrant=false;
  if(!reserve)await checkTab(target);
}
async function script(target,func,args) {
  await checkTab(target);
  if(func===inspectOrAct||func===collectEams||func===captureTables){
    const reply=await chrome.runtime.sendMessage({type:'control-execute',tabId:target.id,targetWindowId:target.windowId??windowId,url:target.url,documentId:target.documentId,
      panelId,grantSession:target.grantSession,session:target.session,command:func===inspectOrAct?'page':'academic',action:func===inspectOrAct?args[2]:undefined});
    if(!reply?.ok)throw Error(reply?.error||'网页读取失败，请重试。');
    target.documentId=reply.result.documentId;return reply.result.data;
  }
  let results;
  try {
    if(!target.documentId){
      const [document]=await chrome.scripting.executeScript({target:{tabId:target.id,frameIds:[0]},func:expected=>location.href===expected,args:[target.url]});
      if(!document?.result||!document.documentId)throw Error();
      target.documentId=document.documentId;
    }
    await checkTab(target);
    results=await chrome.scripting.executeScript({target:{tabId:target.id,documentIds:[target.documentId]},func,args});
  } catch { throw Error('浏览器未开放此页，请在该标签页点击知星扩展后重试'); }
  const result=results?.[0];
  if(!result?.documentId || !result.result)throw Error('网页未返回结果，请重新读取');
  if(result.result.error)throw Error(result.result.error);
  target.documentId=result.documentId;
  return result.result;
}
async function readAuthorizedPage(target,collector,args,{needsHost=false}={}){
  await authorize(target,'read',{needsHost});
  const data=await script(target,collector,args);
  await checkTab(target);
  return data;
}
async function readPage(target,mode='read'){
  const data=await readAuthorizedPage(target,inspectOrAct,[target.url,target.session,{action:mode}]);
  if(mode==='read')confirmations.clear();
  return data;
}
async function readTimetable(params){
  const expected=academicTarget;academicTarget=null;
  let chosen;
  if(expected){
    chosen=await chrome.tabs.get(expected.tabId).catch(()=>null);
    if(!chosen||chosen.url!==expected.url||chosen.windowId!==windowId)throw Error('右键选择的课表页已切换，请重新选择。');
  }else if(!delegated){
    const adjacent=desktop?null:await activeTab();
    chosen=await picker.choose({
      academic:true,allNormalWindows:!desktop,incognito:browserWindow.incognito===true,active:adjacent?.id,
      suggested:params?.targetId===launchedSchool?.token?launchedSchool?.id:null,origin:desktop?params?.origin:null
    });
  }
  const target=manualTarget=await bind(null,{manual:true,chosen});
  try {
    const school=systemForUrl(target.url);
    const capture=await readAuthorizedPage(target,school?collectEams:captureTables,school?[school]:[],{needsHost:true});
    if(school){
      if(!capture.activities?.length)throw Error('当前学期没有排课，请切换到有课程的学期后重试。');
      return capture;
    }
    if(!capture.tables?.length)throw Error(capture.blockedFrames?'课表在其他框架内，请在新标签页打开该课表再读取。':'未识别到个人课表。请登录教务并打开含课程和星期的个人课表，再点击读取。');
    return {schema:capture.schema,tables:capture.tables.map(table=>table.html)};
  } finally {
    manualTarget=null;await endSession(chrome,panelId+'.'+target.grantSession);
  }
}
const actions=new Set(['scroll','jump','follow','fill','click','expand']);
async function request(method,params={}){
  if(method==='academic.read')return readTimetable(params);
  if(method==='academic.launch'&&!delegated){
    const url=publicUrl(params.url);if(!url)throw Error('请输入有效的高校教务网址。');
    const tab=await chrome.tabs.create({windowId,url:url.href,active:true});launchedSchool={id:tab.id,origin:url.origin,token:crypto.randomUUID()};return {opened:true,targetId:launchedSchool.token};
  }
  if(method==='permissions.list')return settings(method,{},publicUrl((await activeTab())?.url)?.origin||null);
  if(method==='permissions.revoke'){const result=await settings(method,params);if(params.origin===current?.origin)await reset(true,false);return result;}
  if(method==='page.stop'){await reset();return {ok:true,stopped:true};}
  if(method==='permissions.allow'){
    const tab=await bind(null,{manual:true});
    if(params.origin!==tab.origin||!['read','operate'].includes(params.capability)||!['once','always'].includes(params.scope))throw Error('仅可授权当前网页');
    await authorize(tab,params.capability,{scope:params.scope,reserve:true});return {allowed:true};
  }
  if(!advisor&&!delegated)throw Error('请先在知星安装 AI 顾问');
  if(method==='page.begin'){
    const target=await bind(null,{newInstruction:true});return {url:target.url,title:target.title};
  }
  if(method==='page.end'){
    instruction=false;
    if(!confirmations.size && current){const ended=current;current=null;await endSession(chrome,panelId+'.'+ended.grantSession);}
    return {ok:true};
  }
  if(method==='page.cancel'){
    confirmations.delete(params.token);
    if(!instruction&&!confirmations.size&&current)await reset(false,false);
    return {ok:true};
  }
  if(method==='page.read'){
    if(!instruction||!current)throw Error('请重新发起网页指令');
    return readPage(current);
  }
  if(method==='page.act'&&!instruction)throw Error('此网页指令已结束');
  if(!['page.act','page.confirm'].includes(method) || !current?.documentId)throw Error('请先读取当前网页');
  const target=current;
  let action;
  if(method==='page.confirm'){
    const pending=confirmations.get(params.token);confirmations.delete(params.token);
    if(!pending || pending.deadline<Date.now() || pending.target!==target)throw Error('确认已过期，请重新选择操作');
    if(delegated){
      client.focus();
      const consent=$('confirm-action');$('confirm-summary').textContent=pending.summary;
      consent.returnValue='';consent.showModal();
      await new Promise(resolve=>consent.addEventListener('close',resolve,{once:true}));
      if(consent.returnValue!=='approve')throw Error('已取消此项网页操作。');
    }
    action={...pending.action,confirmed:true};
  }else{
    if(!actions.has(params.action))throw Error('不支持此网页操作');
    action={action:params.action,id:params.id,direction:params.direction,value:params.value};
  }
  let result;
  try{
    await authorize(target,'operate');
    result=await script(target,inspectOrAct,[target.url,target.session,action]);
  }finally{
    if(method==='page.confirm'&&!instruction&&!confirmations.size&&current===target)await reset(false,false);
  }
  if(result.approvalRequired){
    const token=crypto.randomUUID();confirmations.clear();confirmations.set(token,{target,action,summary:result.summary,deadline:Date.now()+60000});
    setTimeout(()=>{
      if(!confirmations.delete(token))return;
      if(!instruction&&!confirmations.size&&current===target)void reset(false,false);
    },60000);
    return {...result,token};
  }
  return result;
}
async function handleJob(){
  if(activeJob||delivered||operationBusy)return;
  activeJob=true;
  let job,target,pending=false;
  try{
    job=(await chrome.storage.session.get(jobKey))[jobKey];
    if(!job)return;
    if(!ready||!port){pending=true;return;}
    if(Date.now()-job.time>30*60*1000)throw Error('操作已过期，请重新打开教务导入或使用右键菜单。');
    if(job.error)throw Error(job.error);
    if(job.action.startsWith('ask-')&&!advisor)throw Error('请先在知星安装 AI 顾问');
    if(job.action==='academic-open'||job.action==='timetable'){
      academicTarget=job.action==='timetable'?{tabId:job.tabId,url:job.url}:null;
      post({type:'academic-open',read:job.action==='timetable'});
      return;
    }
    target=manualTarget=await bind(job,{manual:true});
    let capture={title:job.title,url:target.url,capturedAt:new Date().toISOString()};
    if(job.action.endsWith('selection')){
      await authorize(target,'read');
      if(!job.selection?.trim())throw Error('选段为空，请重新选中文字');
      capture.text=job.selection;
    }else if(job.action.endsWith('page')){
      const page=await readPage(target,job.action==='save-page'?'capture':'reference');
      capture.title=page.title;capture.text=page.text;capture.truncated=page.truncated;
      if(!capture.text)throw Error('未找到可见正文，请选中文字后重试');
    }else if(job.action==='save-file'){
      let choice={href:job.link};
      if(job.discover){
        await authorize(target,'read');
        const {files}=await script(target,findDownloads,[target.url]);
        if(!files.length)throw Error('没有找到文件链接，请在下载链接上右键，或下载后从知识库导入');
        if(files.length===1)choice=files[0];
        else{
          const dialog=$('files'),select=$('file-list');
          select.replaceChildren(...files.map((file,i)=>new Option(file.name,String(i))));
          dialog.returnValue='cancel';const closed=new Promise(resolve=>{
            const form=dialog.querySelector('form');
            const finish=()=>{form.onsubmit=null;dialog.removeEventListener('close',finish);resolve();};
            form.onsubmit=event=>{event.preventDefault();dialog.close(event.submitter?.value||'cancel');finish();};
            dialog.addEventListener('close',finish,{once:true});
          });
          dialog.showModal();await closed;
          if(dialog.returnValue!=='select')throw Error('已取消下载');
          choice=files[Number(select.value)];
        }
      }
      let file;try{file=new URL(choice.href);}catch{}
      if(!file||(!publicUrl(file.href)&&!(file.protocol==='blob:'&&file.origin===target.origin)))throw Error('请在可下载的文件链接上重试');
      const sameSite=file.origin===target.origin;
      await authorize(target,'read',{origin:file.origin,needsHost:!sameSite});
      let downloaded;
      if(sameSite){
        downloaded=await script(target,downloadCapture,[file.href,target.url,null,choice.filename||'']);
      }else{
        readController=new AbortController();
        downloaded=await downloadCapture(file.href,null,readController.signal);
      }
      if(downloaded.error)throw Error(downloaded.error);
      capture={...capture,...downloaded,url:file.protocol==='blob:'?target.url:file.href};
    }else throw Error('右键操作无效，请重试');
    await checkTab(target);
    delivered=job;post({type:'capture',id:job.id,action:job.action,capture});
    ackTimer=setTimeout(()=>{
      if(delivered!==job)return;
      clearDelivery();
      jobError('知星未确认接收。请先核对知识库，再重新选择。');
    },12000);
  }catch(error){if(delivered===job)clearDelivery();jobError(safeError(error));}
  finally{
    manualTarget=null;if(target)await endSession(chrome,panelId+'.'+target.grantSession).catch(()=>{});
    try{
      if(!pending && job && (await chrome.storage.session.get(jobKey))[jobKey]?.id===job.id)await chrome.storage.session.remove(jobKey);
    }catch(error){jobError(safeError(error));
    }finally{
      readController=null;activeJob=null;
      if(pending&&ready&&port)void handleJob();
      else if(!pending&&job)void chrome.storage.session.get(jobKey).then(jobs=>{
        if(jobs[jobKey]&&jobs[jobKey].id!==job.id)void handleJob();
      }).catch(()=>{});
    }
  }
}
chrome.storage.onChanged.addListener((changes,area)=>{
  if(manualTarget && Object.entries(changes).some(([key,c])=>manualTarget.grants?.has(key)&&c.oldValue===true&&!c.newValue))stopManual(manualTarget.id);
  if(area==='session' && changes[jobKey]?.newValue)void handleJob();
  if(current && Object.entries(changes).some(([key,change])=>change.oldValue===true && !change.newValue &&
    ['read','operate'].some(cap=>key===grantKey(current.origin,cap)||key===onceKey(panelId+'.'+current.grantSession,current.origin,cap))))void reset(true,false);
});
window.addEventListener('message',async event=>{
  if(!app||event.source!==app.contentWindow||event.origin!==appOrigin||event.data?.channel!==channel)return;
  try{if(app.contentWindow.location.pathname!=='/workspace/index.html')return;}catch{return;}
  const data=event.data;
  if(data.type==='ready'){
    ready=true;advisor=data.advisorInstalled===true;
    void settings('advisor.status',{installed:advisor}).catch(()=>{});void handleJob();return;
  }
  if(data.type==='workspace-unloading'){
    ready=false;advisor=false;picker.cancel();void reset(false).catch(()=>{});
    if(clearDelivery())jobError('知星工作区已中断，请核对知识库后再试。');
    return;
  }
  if(data.type==='capture-result' && data.id===delivered?.id){
    clearDelivery();
    if(!data.ok)jobError(safeError(Error(data.error||'知星未能接收，请重试')));
    else if(data.status==='saved')notice('已保存到知识库');
    else if(data.status==='draft')notice('已追加到当前文档，请保存修改');
    else if(data.cancelled)notice('已取消');
    void handleJob();return;
  }
  if(data.type==='capture-received' && data.id===delivered?.id){clearTimeout(ackTimer);return;}
  if(!ready||data.type!=='request'||typeof data.id!=='string'||data.id.length>128)return;
  const serial=['academic.read','page.begin','page.read','page.act','page.confirm','permissions.allow'].includes(data.method);
  if(serial && (operationBusy||activeJob && (data.method!=='academic.read'||manualTarget))){post({type:'result',id:data.id,ok:false,error:'请先完成当前网页操作'});return;}
  if(serial)operationBusy=true;
  try{const result=await request(data.method,data.params);post({type:'result',id:data.id,ok:true,result});}
  catch(e){post({type:'result',id:data.id,ok:false,error:safeError(e)});}
  finally{if(serial){operationBusy=false;void handleJob();}}
});
if(desktop){
  const {runDesktopRead}=await import('./desktop-academic.mjs');
  await runDesktopRead({read:origin=>readTimetable({origin}),status:notice});
}else if(delegated){
  client=connectControl({request,reset:()=>reset(false),setWindow:value=>{windowId=value;},isPending:()=>instruction||confirmations.size>0,report:safeError});
}else{
  app.src=chrome.runtime.getURL('workspace/index.html?mindstellarSidebar=1');
  connect();
}
