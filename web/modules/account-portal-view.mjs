import {createAccountView} from './account-view.mjs';
import {portalActions} from './account-portal-actions.mjs';

export function createPackagedAccountView(config,cachedIdentity){
 const listeners=new Set();
 let state={status:'loading',accounts:[],user:cachedIdentity,busy:false},sequence=0,pending=0;
 function update(next){
  state=next;
  for(const listener of listeners)listener(next);
 }
 async function request(action,args=[]){
  const order=++sequence,owner=state.user?.id||null;
  pending++;
  if(!['state','cancelFlow','beginAdd'].includes(action))update({...state,busy:action,message:''});
  try{
   if(action==='saveAvatar'){
    const blob=args[0];
    if(blob?.type!=='image/webp'||blob.size>524288)throw Error();
    const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';
    for(const byte of bytes)binary+=String.fromCharCode(byte);
    args=[btoa(binary)];
   }
   const reply=await chrome.runtime.sendMessage({channel:'study-account',method:'account-ui',params:{action,args,owner}});
   if(!reply?.ok||!reply.result?.state)throw Error();
   if(order===sequence)update(reply.result.state);
   return reply.result.value!==false;
  }catch{
   if(order===sequence)update({...state,busy:false,status:state.user?'signed-in':'signed-out',message:'账号服务暂不可用，请检查网络后重试。'});
   return false;
  }finally{pending--;}
 }
 const manager={getState:()=>state,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);}};
 for(const action of portalActions)manager[action]=(...args)=>request(action,args);
 // Provider redirects need a top-level web page for the browser's OAuth flow.
 for(const action of ['loginGitHub','linkGitHub','replaceGitHub'])manager[action]=async(identityId=null)=>{
  try{
   const reply=await chrome.runtime.sendMessage({channel:'study-account',method:'start-oauth',params:{action,owner:state.user?.id||null,adding:state.flow?.kind==='add',identityId}});
   if(!reply?.ok)throw Error();
   update({...state,message:'请完成 GitHub 授权，完成后将自动返回。'});
   return true;
  }catch{update({...state,message:'未能打开 GitHub 授权，请重试。'});return false;}
 };
 const view=createAccountView({manager,config});
 void request('state');
 window.addEventListener('online',()=>{if(!pending)void request('state');});
 return {...view,refresh:()=>request('state'),identity(user){
  if(user?.id!==state.user?.id){sequence++;update({status:user?'signed-in':'signed-out',user,accounts:[],busy:false,message:''});}
  else if(user&&(user.name!==state.user.name||user.email!==state.user.email))update({...state,user:{...state.user,...user}});
 },oauthFinished(success){void request('state').then(()=>{if(!success)update({...state,message:'GitHub 授权未完成，可重新登录。'});});}};
}
