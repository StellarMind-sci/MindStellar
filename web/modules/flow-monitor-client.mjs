import {createComponentTransport} from './flow-component.mjs';

export function createFlowMonitorClient({transport,permissionMessage,window:win=globalThis.window,onStatus=()=>{},pollIntervalMs=1000}={}){
 const call=transport||createComponentTransport(win);
 let current={active:false,ready:false,reason:'not_started',events:[]},lease=null,interval=null,polling=false,disposed=false;
 const publish=status=>{current=status;onStatus(structuredClone(status));return structuredClone(status);};
 const clearPoll=()=>{if(interval)clearInterval(interval);interval=null;};
 async function poll(){
  if(!lease||disposed||polling)return structuredClone(current);
  const expected=lease;polling=true;
  try{const status=await call('status',{},expected);return expected===lease?publish(status):structuredClone(current);}
  catch{if(expected===lease)return publish({...current,ready:false,reason:'service_unavailable',native:{...current.native,connected:false}});return structuredClone(current);}
  finally{polling=false;}
 }
 async function stop(){
  clearPoll();if(!lease)return structuredClone(current);
  const previous=lease;lease=null;
  return publish(await call('stop',{},previous));
 }
 const unload=()=>{if(lease)void stop().catch(()=>{});};
 win?.addEventListener?.('pagehide',unload);
 return {
  status:()=>structuredClone(current),poll,stop,
  async permission(authorize=false){
   const result=await call(authorize?'enable':'permission');
   if(!result?.enabled)throw Object.assign(Error(permissionMessage||'心流期间需要监测前台应用及可识别的浏览器网站。'),{code:'flow_permission'});
  },
  async start({sessionId,rules=[]}){
   if(disposed)throw Error('监测已关闭。');
   if(lease)await stop().catch(()=>{});
   try{
    const result=await call('start',{sessionId,rules});lease=result.lease;
    if(disposed){await stop();throw Error('监测已关闭。');}
    if(pollIntervalMs>0)interval=setInterval(poll,pollIntervalMs);
    return publish(result.status);
   }catch(error){throw Object.assign(Error(error.message||'本机监测未就绪，请重试。'),{code:error.code||'flow_connection'});}
  },
  async presentation(payload){return call('presentation',payload,lease);},
  async rules(rules){return publish(await call('rules',{rules},lease));},
  dispose(){disposed=true;clearPoll();unload();win?.removeEventListener?.('pagehide',unload);}
 };
}
