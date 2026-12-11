export const FLOW_COMPONENT_ORIGIN='http://127.0.0.1:48765';
export const FLOW_INSTALLER='downloads/MindStellar-Flow-Setup.exe';
export const FLOW_SITE='https://mindstellar.pages.dev';
export const FLOW_BROWSER='chrome-extension://bbigkcighbgfalmlffmkojlncoachiip';
export const FLOW_DESKTOP='app://mindstellar-windows';

export function supportsFlowComponent(win=window){
 return !!win.__mindstellarFlow||/Windows|Win32|Win64/i.test(win.navigator?.userAgentData?.platform||win.navigator?.platform||win.navigator?.userAgent||'');
}
export function flowDownload(win=window){
 const url=win.location.protocol==='chrome-extension:'||win.location.protocol==='file:'?new URL(FLOW_INSTALLER,FLOW_SITE):new URL(FLOW_INSTALLER,win.location.href);
 return url.href;
}

export function createComponentTransport(win=window,request=globalThis.fetch){
 let csrf;
 return async(action,payload={},lease)=>{
  if(win.__mindstellarFlow){
   const response=await win.__mindstellarFlow.request({action,payload,lease}).catch(()=>null);
   if(!response?.ok)throw Object.assign(Error(response?.message||'未连接本机监测组件。请安装组件后重试。'),{code:'flow_connection'});
   return response.data;
  }
  if(!supportsFlowComponent(win))throw Object.assign(Error('这台设备暂不支持跨应用监测，可以改用普通专注。'),{code:'flow_unsupported'});
  const origin=win.location.origin;
  const local=win.location.protocol==='http:'&&['localhost','127.0.0.1'].includes(win.location.hostname);
  if(!local&&origin!==FLOW_SITE&&origin!==FLOW_BROWSER)throw Object.assign(Error('请在知星正式网页或侧栏使用本机监测，或改用普通专注。'),{code:'flow_connection'});
  let result;
  try{
   if(local&&!csrf){
    const response=await request('/api/knowledge/session',{credentials:'same-origin',signal:AbortSignal.timeout(4000)});
    csrf=(await response.json()).csrfToken;
   }
   const response=await request(local?'/api/flow/component':FLOW_COMPONENT_ORIGIN+'/v1/flow',{
    method:'POST',headers:{'content-type':'application/json',...(local?{'x-mindstellar-csrf':csrf}:{})},
    body:JSON.stringify({action,payload,...(lease?{lease}:{})}),credentials:local?'same-origin':'omit',
    cache:'no-store',redirect:'error',...(local?{}:{targetAddressSpace:'loopback'}),signal:AbortSignal.timeout(action==='start'?15000:6000)
   });
   result=await response.json();
   if(local&&(response.status===401||response.status===403))csrf=null;
   if(!result||typeof result.ok!=='boolean')throw Error();
  }catch{throw Object.assign(Error('未连接本机监测组件。请确认已安装，并允许浏览器访问本机后重试。'),{code:'flow_connection'});}
  if(!result.ok)throw Object.assign(Error(result.message||'本机监测未就绪，请重试。'),{code:'flow_connection'});
  return result.data;
 };
}
