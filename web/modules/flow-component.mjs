export const FLOW_COMPONENT_ORIGIN='http://127.0.0.1:48765';
export const FLOW_SITE='https://mindstellar.pages.dev';
export const FLOW_BROWSER='chrome-extension://bbigkcighbgfalmlffmkojlncoachiip';
export const FLOW_DESKTOP='app://mindstellar-windows';

export function hasBrowserFlow(win=window){
 return win.location?.origin===FLOW_BROWSER&&typeof win.chrome?.tabs?.query==='function';
}
export function supportsFlowComponent(win=window){
 return !!win.__mindstellarFlow?.request||hasBrowserFlow(win);
}
export function createComponentTransport(win=window){
 return async(action,payload={},lease)=>{
  if(!win.__mindstellarFlow?.request)throw Object.assign(Error('当前网页可使用普通专注。使用知星 Browser 侧栏可监测网页，Windows 客户端可监测前台应用。'),{code:'flow_unsupported'});
  const response=await win.__mindstellarFlow.request({action,payload,lease}).catch(()=>null);
  if(!response?.ok)throw Object.assign(Error(response?.message||'设备监测暂时不可用，请重试或改用普通专注。'),{code:'flow_connection'});
  return response.data;
 };
}
