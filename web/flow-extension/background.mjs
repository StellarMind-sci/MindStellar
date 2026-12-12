import {validateRules,classifyWebsite} from './rules.mjs';
export function isHostPage(value){try{const url=new URL(value);return url.protocol==='http:'&&url.hostname==='127.0.0.1'&&!!url.port&&!url.username&&!url.password&&['/','/知星MindStellar-v1.0.html'].includes(decodeURIComponent(url.pathname));}catch{return false;}}
export function createFlowExtension({chrome,now=Date.now,schedule=null,unschedule=clearInterval,listen=true}={}){
 let session=null,busy=false,timer=null;const blocked=new Map(),notices=new Map();
 function hide(id){chrome.tabs.sendMessage(id,{type:'flow-notice',notice:null}).catch(()=>{});notices.delete(id);}
 function clear(){session=null;blocked.clear();for(const id of notices.keys())hide(id);if(timer!==null)unschedule(timer);timer=null;}
 function host(sender){return sender?.frameId===0&&Number.isInteger(sender.tab?.id)&&isHostPage(sender.url);}
 function active(){if(session&&now()-session.lastSeen>10000)clear();return session;}
 async function inspect(){
  if(busy||!active())return;busy=true;
  try{
   const current=session;const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});if(!tab||!active()||session!==current)return;
   let url;try{url=new URL(tab.url===chrome.runtime.getURL('blocked.html')&&blocked.has(tab.id)?blocked.get(tab.id).url:tab.url);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)url=null;}catch{url=null;}
   const value=url?url.origin+url.pathname:null;const response=await chrome.tabs.sendMessage(current.tabId,{type:'observation',token:current.token,url:value,browser:/Edg\//.test(globalThis.navigator?.userAgent??'')?'edge':'chrome'});
   if(session===current&&response?.ok)current.lastSeen=now();
   for(const id of notices.keys())if(id!==tab.id||response?.foregroundBrowser!==true)hide(id);
   if(!active()||session!==current||!url||url.origin===current.origin||response?.ok!==true||response.foregroundBrowser!==true)return;
   if(response.current?.kind==='website'&&response.current.value===value){
    const target=response.current;
    if(target.classification==='allow'||target.noticePhase==='ended'){if(notices.has(tab.id))hide(tab.id);return;}
    const notice={...target,sessionId:response.sessionId};notices.set(tab.id,notice);
    try{const shown=await chrome.tabs.sendMessage(tab.id,{type:'flow-notice',notice});if(shown?.ok)return;}catch{}
    if(target.classification!=='block')return;
   }
   if(classifyWebsite(value,current.rules)==='block'&&tab.url!==chrome.runtime.getURL('blocked.html')){
    blocked.set(tab.id,{url:value,host:url.hostname});if(blocked.size>100)blocked.delete(blocked.keys().next().value);
    await chrome.tabs.update(tab.id,{url:chrome.runtime.getURL('blocked.html')});
   }
  }catch{clear();}finally{busy=false;}
 }
 async function message(data,sender){
  if(!data||typeof data!=='object')throw new Error('invalid_message');
  if(data.type==='notice-choice'){
   const current=active(),notice=notices.get(sender?.tab?.id);
   if(!current||sender?.frameId!==0||!notice||data.eventId!==notice.eventId||data.sessionId!==notice.sessionId||!['allow','block','return'].includes(data.choice))throw new Error('invalid_session');
   let senderURL;try{senderURL=new URL(sender.url);}catch{throw new Error('invalid_sender');}
   if(senderURL.origin+senderURL.pathname!==notice.value)throw new Error('invalid_sender');
   const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});if(tab?.id!==sender.tab.id)throw new Error('invalid_sender');
   const result=await chrome.tabs.sendMessage(current.tabId,{type:'external-choice',token:current.token,sessionId:notice.sessionId,eventId:notice.eventId,choice:data.choice});
   if(session!==current||!result?.ok)throw new Error('invalid_session');
   hide(sender.tab.id);
   if(data.choice==='return'){await chrome.tabs.update(current.tabId,{active:true});if(chrome.windows.update&&Number.isInteger(current.windowId))await chrome.windows.update(current.windowId,{focused:true});}
   await inspect();return {ok:true};
  }
  if(['blocked-info','choice'].includes(data.type)){
   if(sender?.url!==chrome.runtime.getURL('blocked.html')||!Number.isInteger(sender.tab?.id)||!active()||!blocked.has(sender.tab.id))throw new Error('invalid_sender');
   const target=blocked.get(sender.tab.id);
   const notice=notices.get(sender.tab.id);
   if(data.type==='blocked-info')return {host:target.host,active:true,notice};
   if(!['allow','block','return'].includes(data.choice))throw new Error('invalid_choice');
   if(!notice||data.eventId!==notice.eventId||data.sessionId!==notice.sessionId)throw new Error('invalid_session');
   const current=session;
   const result=await chrome.tabs.sendMessage(current.tabId,{type:'external-choice',token:current.token,sessionId:notice.sessionId,eventId:notice.eventId,choice:data.choice});
   if(session!==current||!result?.ok)throw new Error('invalid_session');
   if(data.choice==='return')await chrome.tabs.update(current.tabId,{active:true});
   else if(data.choice==='allow')await chrome.tabs.update(sender.tab.id,{url:target.url});
   return {ok:true};
  }
  if(!host(sender))throw new Error('invalid_sender');
  if(data.type==='start'){
   if(typeof data.token!=='string'||!/^[a-zA-Z0-9_-]{32,100}$/.test(data.token))throw new Error('invalid_token');
   if(active()&&session.tabId!==sender.tab.id)throw new Error('session_in_use');
   const rules=validateRules(data.rules);clear();session={tabId:sender.tab.id,windowId:sender.tab.windowId,origin:new URL(sender.url).origin,token:data.token,rules,lastSeen:now()};if(schedule)timer=schedule(inspect,2000);await inspect();return {ok:true};
  }
  if(!active()||session.tabId!==sender.tab.id||session.origin!==new URL(sender.url).origin)throw new Error('invalid_session');
  if(data.type==='stop'){clear();return {ok:true};}
  if(data.type==='rules')session.rules=validateRules(data.rules);
  if(!['rules','heartbeat'].includes(data.type))throw new Error('invalid_message');
  session.lastSeen=now();await inspect();return {ok:true};
 }
 if(listen)chrome.runtime.onMessage.addListener((data,sender,respond)=>{message(data,sender).then(respond,()=>respond({ok:false}));return true;});
 chrome.tabs.onActivated.addListener(()=>{void inspect();});
 chrome.tabs.onUpdated.addListener((_id,change,tab)=>{if(tab.active&&(change.url||change.status==='complete'))void inspect();});
 chrome.tabs.onRemoved.addListener(id=>{blocked.delete(id);if(session?.tabId===id)clear();});
 chrome.windows.onFocusChanged.addListener(()=>{void inspect();});
 return {message,inspect,clear};
}
if(globalThis.chrome?.runtime?.id)createFlowExtension({chrome:globalThis.chrome,schedule:setInterval});

