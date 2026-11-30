import {classifyWebsite} from '../flow-extension/rules.mjs';
import {createFlowMonitorClient} from './flow-monitor-client.mjs';
import {hasBrowserFlow} from './flow-component.mjs';

const browserPermission='mindstellar.flow.browser-monitor';
export function browserFlowTransport(win){
 let session=null,rules=[],current=null,sequence=0;
 const enabled=()=>win.localStorage.getItem(browserPermission)==='allowed';
 async function status(){
  const expected=session;
  const browser=await win.chrome.windows.getLastFocused();
  const [tab]=browser.focused?await win.chrome.tabs.query({active:true,windowId:browser.id}):[];
  let url;try{url=new URL(tab?.url);}catch{}
  const ready=!!session&&session===expected&&enabled()&&['http:','https:'].includes(url?.protocol);
  if(ready){
   const value=url.origin+url.pathname,classification=classifyWebsite(value,rules);
   if(current?.value!==value||classification!==current.classification)current={kind:'website',value,classification,enteredAt:Date.now(),eventId:session+':'+(++sequence)};
  }else current=null;
  return {active:!!session,ready,current,events:[],reason:ready?null:'browser_unavailable'};
 }
 return async(action,payload={},lease)=>{
  if(action==='enable'||action==='disable')win.localStorage.setItem(browserPermission,action==='enable'?'allowed':'denied');
  if(['permission','enable','disable'].includes(action))return {enabled:enabled()};
  if(action==='stop'){if(lease===session){session=null;current=null;}return {active:false,ready:false,events:[]};}
  if(!enabled())throw Object.assign(Error('请先允许浏览器内监测。'),{code:'flow_permission'});
  if(action==='start'){session=payload.sessionId;rules=payload.rules;sequence=0;current=null;try{return {lease:session,status:await status()};}catch(error){session=null;throw error;}}
  if(!session||session!==lease)throw Error('请重新连接浏览器监测。');
  if(action==='rules')rules=payload.rules;
  return action==='presentation'?{}:status();
 };
}

export function activate(api){
 const win=window,browser=hasBrowserFlow(win);
 return {
  createMonitor(options){return createFlowMonitorClient({...options,window:win,...(browser?{transport:browserFlowTransport(win),permissionMessage:'心流期间允许读取前台网页的域名和路径？'}:{})});},
  open(){api.workspace.navigate('learning-clock');win.MindStellarExperience.timer.toggleFlow();},
  async prepareDeactivate(reason){if(reason!=='dispose')await win.MindStellarExperience?.timer?.releaseFlowMonitor();}
 };
}
