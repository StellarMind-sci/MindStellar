import {channel,endSession,hostPattern,listPermissions,publicUrl,releaseUnusedHosts,rememberHost,revoke} from './sidebar-state.mjs';

const webPatterns = ['http://*/*','https://*/*'];
export const menus = [
  {id:'save-selection',title:'摘入知识库',contexts:['selection']},
  {id:'ask-selection',title:'用选段提问',contexts:['selection']},
  {id:'save-page',title:'将此页存入知识库',contexts:['page']},
  {id:'ask-page',title:'就此页提问',contexts:['page']},
  {id:'save-file',title:'下载文件存入知识库',contexts:['link','image','audio','video']},
  {id:'save-document',title:'下载文件存入知识库',contexts:['page']},
  {id:'timetable',title:'导入当前课表',contexts:['page'],documentUrlPatterns:['https://*/student/for-std/course-table*']}
];
export function createSidebarBackground(chrome) {
  const panelUrl = chrome.runtime.getURL('sidepanel.html');
  const updateMenus = async () => {
    const {panelAdvisor=false} = await chrome.storage.local.get('panelAdvisor');
    for (const menu of menus) {
      const visible = !menu.id.startsWith('ask-') || panelAdvisor;
      await chrome.contextMenus.update(menu.id,{visible}).catch(()=>{});
    }
  };
  async function install() {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({id:'mindstellar',title:'知星',contexts:['page','selection','link','image','audio','video'],documentUrlPatterns:webPatterns});
    for (const menu of menus) chrome.contextMenus.create({parentId:'mindstellar',documentUrlPatterns:webPatterns,...menu,...(menu.id.startsWith('ask-')?{visible:false}:{})});
    await updateMenus();
  }
  chrome.runtime.onInstalled.addListener(details=>{
    void install();
    if(details?.reason==='update'){
      void chrome.scripting.unregisterContentScripts({ids:['academic-online']}).catch(()=>{});
      void chrome.storage.session.remove(['capture','requestId']);
      void (async()=>{
        const {academicOrigins=[]}=await chrome.storage.local.get('academicOrigins');
        for(const origin of academicOrigins)if(publicUrl(origin)?.origin===origin)await rememberHost(chrome,origin);
        const {modules}=await chrome.storage.local.get('modules');
        if(modules?.flow){
          const {grants}=await listPermissions(chrome);
          await chrome.scripting.unregisterContentScripts({ids:['flow-notice']}).catch(()=>{});
          await chrome.permissions.remove({origins:webPatterns}).catch(()=>{});
          const origins=[...new Set(grants.map(g=>hostPattern(g.origin)))];
          if(origins.length)await chrome.permissions.request({origins}).catch(()=>{});
        }
        await chrome.storage.local.remove(['browserAppUrl','browserAdvisor','academicOrigins','flowHostOrigin','modules']);
        await releaseUnusedHosts(chrome);
      })();
    }
  });
  chrome.storage.onChanged.addListener((changes,area)=>{
    if (area==='local' && changes.panelAdvisor) void updateMenus();
  });
  // Let the browser dispatch the toolbar gesture to this tab before opening the panel.
  // The built-in panel toggle consumes the click without granting activeTab in Edge.
  chrome.action.onClicked.addListener(tab=>{
    if(Number.isInteger(tab.windowId))void chrome.sidePanel.open({windowId:tab.windowId}).catch(()=>{});
  });
  void chrome.sidePanel?.setPanelBehavior?.({openPanelOnActionClick:false}).catch(()=>{});
  chrome.contextMenus.onClicked.addListener((info,tab)=>{
    if (!menus.some(menu=>menu.id===info.menuItemId) || !Number.isInteger(tab?.id) || !publicUrl(tab.url)) return;
    const action = info.menuItemId==='save-document'?'save-file':info.menuItemId;
    // Chrome requires the native user gesture before any await.
    void chrome.sidePanel.open({windowId:tab.windowId}).catch(()=>{});
    const job = {id:crypto.randomUUID(),action,tabId:tab.id,url:tab.url,title:(tab.title||'').slice(0,300),time:Date.now()};
    if (info.frameId && info.frameId!==0) job.error='请在新标签页打开该框架，再使用右键菜单';
    if (action.endsWith('-selection')){
      const selection=String(info.selectionText||'');
      if(selection.length>1000000)job.error='选段超过 100 万字符，请缩小选区后重试';
      else job.selection=selection;
    }
    if (action==='save-file'){
      const link=info.linkUrl||info.srcUrl||'';
      job.discover=info.menuItemId==='save-document';
      try{const url=new URL(link);job.link=publicUrl(link)?.href || (url.protocol==='blob:'&&url.origin===new URL(tab.url).origin?url.href:'');}catch{job.link='';}
    }
    void chrome.storage.session.set({['sidebar-job/'+tab.windowId]:job});
  });
  chrome.runtime.onConnect.addListener(port=>{
    if(port.sender?.url!==panelUrl || !/^sidebar-[0-9a-f-]{36}$/.test(port.name))return;
    port.onMessage.addListener(()=>{});
    port.onDisconnect.addListener(()=>{void endSession(chrome,port.name.slice(8));});
  });
  function trustedTab(sender){
    if(sender.frameId!==0||!Number.isInteger(sender.tab?.id))return false;
    const url=publicUrl(sender.url);
    return url && (url.origin==='https://mindstellar.pages.dev'||url.hostname==='127.0.0.1'||url.hostname==='localhost');
  }
  async function handle(data,sender) {
    const fromPanel=sender.url===panelUrl;
    if(!fromPanel&&!trustedTab(sender))throw Error('请从知星工作区操作。');
    if(data.channel!==channel)throw Error('操作请求无效。');
    if(data.method==='advisor.status'&&fromPanel){
      const installed=data.params?.installed===true;
      const {panelAdvisor}=await chrome.storage.local.get('panelAdvisor');
      if(installed!==panelAdvisor)await chrome.storage.local.set({panelAdvisor:installed});
      return {};
    }
    if(data.method==='permissions.list')return {...await listPermissions(chrome,fromPanel?(publicUrl(data.origin)?.origin||null):null)};
    if(data.method==='permissions.revoke')return revoke(chrome,data.params?.origin,data.params?.capability);
    throw Error('此操作需要在知星侧栏中进行。');
  }
  return {handle};
}
