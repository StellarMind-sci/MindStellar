import {replica} from './study-replica.mjs';
const site='https://mindstellar.pages.dev';
const accountHost=chrome.runtime.getURL('account-host.html');
let openingHost;
async function useAccountHost(method,params){
 if(method==='exchange'||method==='plugin-library'){
  const current=await replica('identity');
  if(!current?.id||current.id!==params.owner)throw Error('账号已切换');
 }
 if(!(await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[accountHost]})).length){
  openingHost??=chrome.offscreen.createDocument({url:'account-host.html',reasons:['IFRAME_SCRIPTING'],justification:'在关闭学习网页后，通过正式账号服务同步侧栏中的学习记录。'}).finally(()=>{openingHost=null;});
  await openingHost;
 }
 return chrome.runtime.sendMessage({channel:'account-host',method,params});
}
const oauthKey='mindstellarBrowserOAuth';
const oauthPage=site+'/account-portal.html';
async function startOAuth(params,sender){
 const {action,owner=null,identityId=null,adding=false}=params||{};
 if(!['loginGitHub','linkGitHub','replaceGitHub'].includes(action))throw Error();
 const previous=(await chrome.storage.session.get(oauthKey))[oauthKey];
 if(previous){
  const tab=await chrome.tabs.get(previous.tabId).catch(()=>null);
  if(tab&&Date.now()-previous.started<600000&&previous.owner===owner&&previous.action===action&&previous.identityId===identityId&&previous.adding===adding){
   await chrome.tabs.update(tab.id,{active:true});return true;
  }
 }
 const active=sender.tab??(await chrome.tabs.query({active:true,lastFocusedWindow:true}))[0];
 const tab=await chrome.tabs.create({url:'about:blank',...(active?.windowId!=null?{windowId:active.windowId}:{})});
 const flow={action,owner,identityId,adding,tabId:tab.id,returnId:active?.id,started:Date.now()};
 await chrome.storage.session.set({[oauthKey]:flow});
 await chrome.tabs.update(tab.id,{url:oauthPage+'#browser-github'});
 return true;
}
async function oauthPageRequest(method,sender,params){
 const flow=(await chrome.storage.session.get(oauthKey))[oauthKey];
 const path=new URL(sender.url).pathname;
 if(!flow||sender.tab?.id!==flow.tabId||!['/account-portal','/account-portal.html'].includes(path)||Date.now()-flow.started>600000)throw Error();
 if(method==='oauth-intent')return {action:flow.action,owner:flow.owner,identityId:flow.identityId,adding:flow.adding};
 await chrome.storage.session.remove(oauthKey);
 await chrome.storage.local.set({studyOAuthResult:{success:params?.success===true,at:Date.now()}});
 if(flow.returnId!=null)await chrome.tabs.update(flow.returnId,{active:true}).catch(()=>{});
 await chrome.tabs.remove(flow.tabId);
 return true;
}
chrome.tabs.onRemoved.addListener(async tabId=>{
 const flow=(await chrome.storage.session.get(oauthKey))[oauthKey];
 if(flow?.tabId===tabId){
  await chrome.storage.session.remove(oauthKey);
  await chrome.storage.local.set({studyOAuthResult:{success:false,at:Date.now()}});
 }
});
chrome.runtime.onMessage.addListener((data,sender,respond)=>{
 if(data?.channel!=='study-account')return;
 const fromSite=sender.frameId===0&&sender.origin===site&&new URL(sender.url).origin===site;
 const fromPanel=sender.origin===new URL(chrome.runtime.getURL('/')).origin&&sender.url&&new URL(sender.url).pathname==='/workspace/index.html';
 if(sender.id!==chrome.runtime.id){respond({ok:false});return;}
 if(sender.url===accountHost&&data.method==='plugin-library-changed'){
  chrome.storage.local.set({studyPluginLibraryRevision:crypto.randomUUID()}).then(()=>respond({ok:true}),()=>respond({ok:false}));return true;
 }
 if(fromPanel&&data.method==='start-oauth'){
  startOAuth(data.params,sender).then(()=>respond({ok:true}),()=>respond({ok:false}));return true;
 }
 if(fromSite&&['oauth-intent','oauth-finish'].includes(data.method)){
  oauthPageRequest(data.method,sender,data.params).then(result=>respond({ok:true,result}),()=>respond({ok:false}));return true;
 }
 if(fromPanel&&['cloud','account-ui','plugin-library'].includes(data.method)){
  useAccountHost(data.method==='cloud'?'exchange':data.method,data.params).then(respond,()=>respond({ok:false}));return true;
 }
 const fromHost=sender.url===accountHost&&data.method==='select';
 if(sender.id!==chrome.runtime.id||(!fromSite&&!fromPanel&&!fromHost)||!['identity','select','merge'].includes(data.method)){
  respond({ok:false});return;
 }
 const params=data.params||{};
 if(data.method==='select'&&params.user!=null){
  const {id,email,name}=params.user;
  if(typeof id!=='string'||id.length>128){respond({ok:false});return;}
  params.user={id,email:String(email||''),name:String(name||'')};
 }
 replica(data.method,params,true).then(async result=>{
  if(data.method==='select')await chrome.storage.local.set({studyIdentity:params.user??null});
  respond({ok:true,result});
 },()=>respond({ok:false}));
 return true;
});
