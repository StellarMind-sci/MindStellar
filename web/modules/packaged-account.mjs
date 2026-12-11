import {createCommunityPlugins} from './community-plugins.mjs';
import {createPackagedAccountView} from './account-portal-view.mjs';
import {accountPluginLibrary} from './account-plugin-library.mjs';
export function packagedAccount(){
 const listeners=new Set();
 let state={status:'loading',user:null,accounts:[],busy:false,message:'',flow:null,deletion:null};

 const snapshot=()=>structuredClone(state);
 function update(user){
  state={...state,user,status:user?'signed-in':'signed-out'};
  accountView?.identity(user);
  for(const fn of listeners)fn(snapshot());
 }
 let accountView,sequence=0;
 const initial=sequence;
 chrome.runtime.sendMessage({channel:'study-account',method:'identity'}).then(reply=>{
  if(!reply?.ok)throw Error();
  if(sequence===initial)update(reply.result);
 }).catch(async()=>{
  const cached=await chrome.storage.local.get('studyIdentity');
  if(sequence===initial)update(cached.studyIdentity||null);
 });
 const changed=(changes,area)=>{
  if(area!=='local')return;
  if(changes.studyIdentity){sequence++;update(changes.studyIdentity.newValue);}
  if(changes.studyOAuthResult)accountView?.oauthFinished(changes.studyOAuthResult.newValue?.success===true);
  if(changes.studyPluginLibraryRevision)window.dispatchEvent(new Event('mindstellar-plugin-library-changed'));
 };
 chrome.storage.onChanged.addListener(changed);
 const restore=()=>{if(navigator.onLine)void chrome.runtime.sendMessage({channel:'study-account',method:'account-ui',params:{action:'state',args:[]}}).catch(()=>{});};
 restore();window.addEventListener('online',restore);
 const account={enabled:true,communityPlugins:createCommunityPlugins(),getState:snapshot,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
  render(host=document.querySelector('[data-account-panel]')){
   if(!host)return;
   accountView??=createPackagedAccountView(window.MindStellarAccountConfig,state.user);
   accountView.render(host);
  },
  async pluginLibraryRequest(owner,action,payload={}){
   if(!owner||state.user?.id!==owner)throw Error('账号已切换');
   const reply=await chrome.runtime.sendMessage({channel:'study-account',method:'plugin-library',params:{owner,action,payload}});
   if(!reply?.ok||state.user?.id!==owner)throw Error('插件清单暂不可用');
   return reply.result;
  },
  dispose(){releaseLibrary();accountView?.dispose?.();window.removeEventListener('online',restore);chrome.storage.onChanged.removeListener(changed);listeners.clear();},
  async studyExchange(owner,entries,seen={}){
    if(owner!==state.user?.id)throw Error('账号已切换');
    const reply=await chrome.runtime.sendMessage({channel:'study-account',method:'cloud',params:{owner,entries,seen}});
    if(!reply?.ok)throw Error('云端暂不可用');
    return reply.result;
  }
 };
 const releaseLibrary=accountPluginLibrary.bind(account);
 return account;
}
