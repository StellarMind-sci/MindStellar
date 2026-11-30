import {createTabPicker} from './tab-picker.mjs';
import {publicUrl} from './sidebar-state.mjs';

export function connectControl({request,reset,isPending,setWindow,report}){
  const port=chrome.runtime.connect({name:'control-ui'});
  const $=id=>document.getElementById(id);
  let permissionsWindow,sourceWindow,sourceTab,targetId,busy=false,closed=false;
  const picker=createTabPicker(chrome,document);
  let selectedUrl,selectedWindow,incognito=false;
  chrome.windows.getCurrent().then(win=>permissionsWindow=win.id);
  function focus(){if(permissionsWindow)void chrome.windows.update(permissionsWindow,{focused:true}).catch(()=>{});}
  async function choose(suggested,academic){
    const tab=await picker.choose({windowId:sourceWindow,allNormalWindows:academic,academic,incognito,source:sourceTab,suggested,focus});
    targetId=tab.id;selectedUrl=tab.url;selectedWindow=academic?tab.windowId:sourceWindow;
  }
  async function activeTab(){
    if(!Number.isInteger(targetId))throw Error('请先选择目标网页。');
    const tab=await chrome.tabs.get(targetId).catch(()=>null);
    if(!tab||tab.windowId!==selectedWindow||Boolean(tab.incognito)!==incognito||!publicUrl(tab.url))throw Error('目标网页已关闭或不支持读取，请重新选择。');
    if(selectedUrl&&tab.url!==selectedUrl)throw Error('目标网页已跳转，请重新选择。');
    selectedUrl=null;return tab;
  }
  port.onMessage.addListener(async msg=>{
    if(msg.type==='init'){
      sourceWindow=msg.windowId;sourceTab=msg.source;incognito=msg.incognito===true;setWindow(msg.windowId);
      $('source').textContent=msg.origin;return;
    }
    if(closed)return;
    if(msg.method==='page.stop'){picker.cancel();await reset();port.postMessage({id:msg.id,ok:true,result:{stopped:true},finished:true});return;}
    if(busy){port.postMessage({id:msg.id,ok:false,error:'请先完成当前网页操作。'});return;}
    busy=true;
    let result,error;
    try{
      if(msg.method==='page.begin'||msg.method==='academic.read')await choose(msg.targetTabId,msg.method==='academic.read');
      result=await request(msg.method,msg.params);
    }catch(e){error=report(e);}
    finally{busy=false;}
    const finished=msg.method==='academic.read'||msg.method==='page.begin'&&error||
      ['page.end','page.cancel','page.confirm'].includes(msg.method)&&!isPending();
    if(!closed){
      port.postMessage({id:msg.id,ok:!error,result,error,finished:!!finished});
      if(!finished)void chrome.windows.update(sourceWindow,{focused:true}).catch(()=>{});
    }
  });
  port.onDisconnect.addListener(()=>{closed=true;picker.cancel();void reset();window.close();});
  const keep=setInterval(()=>{try{port.postMessage({type:'keepalive'});}catch{clearInterval(keep);}},15000);
  return {activeTab,focus,notify:data=>port.postMessage({type:'event',data})};
}
