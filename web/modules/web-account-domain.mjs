import {isPackagedWorkspace} from './browser-release.mjs';
export function supportsWebAccount(env=globalThis){
 if(env.__mindstellarDesktopIpc&&env.location?.protocol==='file:'&&!env.__mindstellarNativeStorage)return true;
 return !env.__mindstellarDesktopIpc&&!env.__mindstellarNativeStorage&&!env.Capacitor&&(['https:','http:'].includes(env.location?.protocol)||isPackagedWorkspace(env));
}
export function validAccountConfig(value){
 try{const url=new URL(value?.url);return url.protocol==='https:'&&!url.username&&!url.password&&url.pathname==='/'&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(value?.publishableKey||'');}catch{return false;}
}
export function accountError(error){
 const code=error?.code;
 if(code==='otp_expired'||code==='otp_disabled')return '验证码无效或已过期，请重新获取。';
 if(error?.status===429||code==='over_email_send_rate_limit')return '发送过于频繁，请稍后再试。';
 if(code==='email_address_invalid')return '邮箱格式不正确，请检查后重试。';
 if(error?.status===401||code==='session_not_found'||code==='refresh_token_not_found')return '登录已失效，请重新登录。';
 return '账号服务暂时不可用，请检查网络后重试。';
}
// Only this projection enters application state. Tokens remain inside the SDK.
const profile=user=>user?{id:user.id,email:user.email||'',name:String(user.user_metadata?.display_name||'')}:null;
export function createAccountController(auth,onChange=()=>{}){
 let state={user:null,busy:false,message:'',email:'',sent:false,pendingLogout:false,nameDraft:null},generation=0,subscription,disposed=false;
 const emit=patch=>{if(!disposed){state={...state,...patch};onChange({...state});}};
 async function validate(session,ticket){
  if(ticket!==generation||disposed||state.pendingLogout||!session)return;
  try{const {data,error}=await auth.getUser();if(ticket!==generation||disposed||state.pendingLogout)return;if(error)throw error;emit({user:profile(data.user)});}catch(error){if(ticket===generation)emit({user:null,message:accountError(error)});}
 }
 function receive(event,session){
  if(disposed)return;
  if(event==='SIGNED_OUT'){++generation;emit({user:null,nameDraft:null,email:'',sent:false,pendingLogout:false,message:'已退出登录。'});return;}
  if(!['INITIAL_SESSION','SIGNED_IN','TOKEN_REFRESHED','USER_UPDATED'].includes(event)||state.pendingLogout)return;
  const ticket=++generation;
  if(!state.user||state.user.id!==session?.user?.id)emit({user:null,nameDraft:null,message:'',email:'',sent:false});
  setTimeout(()=>validate(session,ticket),0);
 }
 async function run(work){if(state.busy||disposed)return;emit({busy:true,message:''});try{await work();}catch(error){emit({message:accountError(error)});}finally{emit({busy:false});}}
 return {
  getState:()=>({...state}),
  setNameDraft(name){state={...state,nameDraft:name};},
  start(){subscription=auth.onAuthStateChange(receive).data.subscription;},
  send(email){emit({email});return run(async()=>{const {error}=await auth.signInWithOtp({email,options:{shouldCreateUser:true}});if(error)throw error;emit({email,sent:true,message:'验证码已发送，请查看邮箱。'});});},
  verify(token){return run(async()=>{const {data,error}=await auth.verifyOtp({email:state.email,token,type:'email'});if(error)throw error;const ticket=++generation;emit({user:null});await validate(data.session,ticket);});},
  save(name){const owner=state.user?.id,ticket=generation;if(!owner||state.pendingLogout)return;return run(async()=>{const user=await auth.saveProfile(owner,name);if(ticket===generation&&state.user?.id===owner&&user.id===owner)emit({user:profile(user),nameDraft:null,message:'已保存。'});});},
  logout(){++generation;emit({user:null,nameDraft:null,email:'',sent:false,pendingLogout:true});return run(async()=>{const {error}=await auth.signOut({scope:'local'});if(error)throw error;emit({pendingLogout:false,message:'已退出登录。'});});},
  reset(){emit({email:'',sent:false,message:''});},
  dispose(){++generation;disposed=true;subscription?.unsubscribe();}
 };
}

// Capture one bearer token for one owner; never let a later shared SDK session
// redirect a profile mutation to another account. Tokens are not stored here.
export async function saveAccountProfile(auth,config,owner,name,request=fetch){
 const {data,error}=await auth.getSession();if(error)throw error;
 const token=data.session?.access_token;
 if(!token||data.session.user?.id!==owner)throw {status:401};
 const verified=await auth.getUser(token);if(verified.error)throw verified.error;
 if(verified.data.user?.id!==owner)throw {status:401};
 const response=await request(new URL('/auth/v1/user',config.url),{method:'PUT',headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({data:{display_name:name}})});
 if(!response.ok)throw {status:response.status};
 const user=await response.json();if(user?.id!==owner)throw {status:401};return user;
}
