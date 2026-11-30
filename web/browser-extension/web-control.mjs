import {publicUrl,endSession,grantKey,onceKey} from './sidebar-state.mjs';
import {inspectOrAct} from './page-access.mjs';
import {captureTables} from './academic/capture.mjs';
import {collectEams} from './academic/collect-eams.mjs';
import {systemForUrl} from './academic/systems.mjs';

export const webMethods=['academic.read','page.begin','page.read','page.act','page.confirm','page.cancel','page.end','page.stop'];
const failure=error=>({ok:false,error});
const targetKey=id=>'web-school/'+id;

function executionError(error,command){
 const reason=String(error?.message||'');
 const target=command==='academic'?'个人课表页':'目标网页';
 if(/cannot access|permission|not allowed|not permitted|access denied|restricted/i.test(reason)){
   const login=command==='academic'?'如已跳转到登录页，请先登录并重新打开课表。':'';
   return Error('浏览器未允许知星访问所选页面。'+login+'请在'+target+'点击工具栏的知星 Browser，在网站访问设置中允许当前网站，然后返回知星重试。');
 }
 if(/frame|document|discarded|navigat|tab was closed|no tab/i.test(reason))
   return Error('所选页面已切换或休眠。请切到'+target+'，等页面加载完成后重新选择。');
 return Error('浏览器未能执行网页操作。请刷新'+target+'，重新选择此页并授权。');
}

export function createWebControl(chrome){
  const clients=new Map(),panelUrl=chrome.runtime.getURL('sidepanel.html'),controlUrl=chrome.runtime.getURL('control.html');
  const controlId=url=>url?.startsWith(controlUrl+'#')?url.slice(controlUrl.length+1):null;
  const trustedWeb=sender=>{
    const origin=publicUrl(sender.url)?.origin;
    return sender.frameId===0&&sender.documentId&&Number.isInteger(sender.tab?.id)
      &&(origin==='https://mindstellar.pages.dev'||/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin));
  };
  async function openSchool(sender,url){
    if(!trustedWeb(sender))throw Error('请在知星打开教务网站。');
    const destination=publicUrl(url);if(!destination)throw Error('请输入有效的高校教务网址。');
    const tab=await chrome.tabs.create({windowId:sender.tab.windowId,url:destination.href,active:true,openerTabId:sender.tab.id});
    const targetId=crypto.randomUUID(),key=targetKey(sender.tab.id);
    await chrome.storage.session.set({[key]:{targetId,tabId:tab.id,origin:destination.origin,documentId:sender.documentId}});
    return {opened:true,targetId};
  }
  chrome.tabs.onRemoved?.addListener(id=>{void chrome.storage.session.remove(targetKey(id));});
  function controller(sender){return clients.get(controlId(sender.url));}
  function trustedController(sender,client){return client&&client.uiTabId===sender.tab?.id&&client.uiDoc===sender.documentId;}
  async function execute(input,sender){
    const via=controller(sender);
    const desktop=sender.frameId===0&&sender.url?.split('#')[0]===chrome.runtime.getURL('desktop-academic.html')&&input.command==='academic';
    if(!desktop&&sender.url!==panelUrl&&!trustedController(sender,via))throw Error('请求来源已失效。');
    const {tabId,url,documentId,session,panelId,grantSession,command,action}=input;
    if(!publicUrl(url)||!['academic','page'].includes(command)||via&&panelId!==via.id)throw Error('网页请求无效。');
    const origin=new URL(url).origin;
    const cap=command==='academic'||['read','reference','capture'].includes(action?.action)?'read':'operate';
    const local=grantKey(origin,cap),once=onceKey(panelId+'.'+grantSession,origin,cap);
    const check=async()=>{
      const [tab,a,b]=await Promise.all([chrome.tabs.get(tabId).catch(()=>null),chrome.storage.local.get(local),chrome.storage.session.get(once)]);
      if(!tab||tab.url!==url||tab.windowId!==input.targetWindowId)throw Error('目标网页已变化，请重新选择并读取。');
      if(via){
        const allowedWindow=command==='academic'
          ?[...via.pending.values()].some(item=>item.method==='academic.read')&&Boolean(tab.incognito)===Boolean(via.sender.tab.incognito)
          :tab.windowId===via.sender.tab.windowId;
        if(!allowedWindow||tab.id===via.sender.tab.id||!clients.has(via.id)||!trustedController(sender,via))throw Error('目标网页已变化，请重新选择并读取。');
      }
      if(!a[local]&&!b[once])throw Error('网页权限已撤销，请重新授权。');
    };
    await check();
    let doc=documentId;
    if(!doc){
      const [first]=await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},func:expected=>location.href===expected,args:[url]}).catch(error=>{throw executionError(error,command);});
      if(!first?.result||!first.documentId)throw Error('目标网页已变化，请重试。');
      doc=first.documentId;
    }
    await check();
    const school=command==='academic'&&systemForUrl(url);
    const func=command==='page'?inspectOrAct:school?collectEams:captureTables;
    const args=command==='page'?[url,session,action]:school?[school]:[];
    const [result]=await chrome.scripting.executeScript({target:{tabId,documentIds:[doc]},func,args}).catch(error=>{throw executionError(error,command);});
    if(cap==='read')await check();
    if(!result?.result||result.documentId!==doc)throw Error('网页未返回结果，请重新读取。');
    if(result.result.error)throw Error(result.result.error);
    return {documentId:doc,data:result.result};
  }
  function send(port,message){try{port.postMessage(message);}catch{/* document is gone */}}
  function stopUi(client,error){
    const ui=client.ui;client.ui=null;client.uiDoc=null;client.opening=false;
    for(const id of client.pending.keys())send(client.web,{id,...failure(error)});
    client.pending.clear();
    if(ui)ui.disconnect();
    if(client.windowId)void chrome.windows.remove(client.windowId).catch(()=>{});
    client.windowId=null;client.uiTabId=null;
    void endSession(chrome,client.id);
  }
  function bindUi(port){
    const client=controller(port.sender);
    if(!client||port.sender.frameId!==0||!Number.isInteger(port.sender.tab?.id)||client.ui){port.disconnect();return;}
    client.ui=port;client.uiTabId=port.sender.tab.id;client.uiDoc=port.sender.documentId;client.windowId=port.sender.tab.windowId;
    send(port,{type:'init',windowId:client.sender.tab.windowId,source:client.sender.tab.id,incognito:client.sender.tab.incognito===true,origin:new URL(client.sender.url).origin});
    for(const item of client.pending.values())send(port,item);
    port.onMessage.addListener(data=>{
      if(client.ui!==port)return;
      if(data.type==='event'){send(client.web,data);return;}
      if(!client.pending.delete(data.id))return;
      send(client.web,data);
      if(data.finished)stopUi(client,'网页操作已结束。');
    });
    port.onDisconnect.addListener(()=>{if(client.ui===port)stopUi(client,'网页操作窗口已关闭，请重新发起。');});
  }
  function attach(port){
    if(port.name==='control-ui'){bindUi(port);return;}
    if(port.name!=='web-control')return;
    if(!trustedWeb(port.sender)){port.disconnect();return;}
    const client={id:crypto.randomUUID(),sender:port.sender,web:port,ui:null,pending:new Map()};
    clients.set(client.id,client);
    port.onDisconnect.addListener(()=>{clients.delete(client.id);stopUi(client,'发起页已关闭。');});
    port.onMessage.addListener(async data=>{
      if(!webMethods.includes(data?.method)||typeof data.id!=='string'||data.id.length>100)return;
      try{
        if(client.pending.size&&data.method!=='page.stop')throw Error('请先完成当前网页操作。');
        if(['page.stop','page.end','page.cancel'].includes(data.method)&&!client.ui){send(port,{id:data.id,ok:true,result:{ok:true}});return;}
        if(!client.ui&&!['academic.read','page.begin'].includes(data.method))throw Error('网页操作已结束，请重新发送指令。');
        const item={id:data.id,method:data.method,params:data.params||{}};
        if(data.method==='academic.read'&&item.params.targetId){
          const key=targetKey(client.sender.tab.id),binding=(await chrome.storage.session.get(key))[key];
          if(binding?.documentId===client.sender.documentId&&binding.targetId===item.params.targetId)item.targetTabId=binding.tabId;
        }
        if(!clients.has(client.id))return;
        client.pending.set(item.id,item);
        if(client.ui){send(client.ui,item);return;}
        if(client.opening)return;
        client.opening=true;
        const win=await chrome.windows.create({type:'popup',width:420,height:330,focused:true,url:controlUrl+'#'+client.id});
        if(!clients.has(client.id)){await chrome.windows.remove(win.id).catch(()=>{});return;}
        if(client.opening)client.windowId=win.id;
      }catch(error){client.pending.delete(data.id);client.opening=false;send(port,{id:data.id,...failure(/^[一-鿿]/.test(error.message)?error.message:'无法打开网页操作窗口，请重试。')});}
    });
  }
  chrome.runtime.onConnect.addListener(attach);
  return {execute,openSchool};
}
