import {createClient} from '@supabase/supabase-js';
import {createAccountManager} from './account-manager.mjs';
import {portalActions} from './account-portal-actions.mjs';
import {BROWSER_EXTENSION_ORIGIN} from './browser-release.mjs';
import {ACCOUNT_CURRENT,ACCOUNT_LAST} from './account-session-store.mjs';
const parentOrigin=BROWSER_EXTENSION_ORIGIN;
if(parent!==window && location.ancestorOrigins?.[0]===parentOrigin){
 const config=window.MindStellarAccountConfig;
 const manager=createAccountManager({createClient,config,storage:localStorage,tabStorage:sessionStorage,events:window});
 // The website owns the identity selection and the SDK's refresh lock.
 sessionStorage.removeItem(ACCOUNT_CURRENT);
 window.addEventListener('storage',event=>{
  if(event.key===ACCOUNT_LAST && (event.newValue||'')!==(sessionStorage.getItem(ACCOUNT_CURRENT)||''))location.reload();
 });
 const post=message=>parent.postMessage({channel:'study-portal',...message},parentOrigin);
 window.addEventListener('storage',event=>{if(event.key==='mindstellar.plugins.changed')post({event:'plugin-library-changed'});});
 const report=()=>{const state=manager.getState();
  if(state.busy||state.status==='logout-pending')return;
  // An empty storage partition has never selected an account. Only an explicit
  // sign-out marker can clear the browser's last verified offline identity.
  if(state.status==='signed-in'&&localStorage.getItem(ACCOUNT_LAST)===state.user?.id||state.status==='deleting'||state.status==='signed-out'&&localStorage.getItem(ACCOUNT_LAST)==='')
    post({event:'identity',user:state.user?{id:state.user.id,email:state.user.email,name:state.user.name}:null});
 };
 manager.subscribe(report);
 const ready=manager.start().then(()=>{report();post({event:'ready'});});
 window.addEventListener('message',async event=>{
  if(event.source!==parent||event.origin!==parentOrigin||event.data?.channel!=='study-portal')return;
  const {method,id,owner,entries}=event.data;
  if(method==='plugin-library'&&typeof id==='string'){
   try{
    await ready;
    const {action,payload}=event.data;
    if(!['list','add','enabled','remove','autoRestore'].includes(action))throw Error();
    post({id,ok:true,rows:await manager.pluginLibraryRequest(owner,action,payload)});
   }catch{post({id,ok:false});}
   return;
  }
  if(method==='account-ui'&&typeof id==='string'){
   try{
    await ready;
    const {action,args}=event.data;
    if(!Array.isArray(args)||action!=='state'&&(!portalActions.includes(action)||(manager.getState().user?.id||null)!==owner))throw Error();
    if(action==='saveAvatar'){
     if(typeof args[0]!=='string'||args[0].length>699052)throw Error();
     args[0]=new Blob([Uint8Array.from(atob(args[0]),c=>c.charCodeAt(0))],{type:'image/webp'});
    }
    const value=action==='state'?true:await manager[action](...args);
    post({id,ok:true,rows:{value:value!==false,state:manager.getState()}});
   }catch{post({id,ok:false});}
   return;
  }
  if(method!=='exchange'||typeof id!=='string'||!Array.isArray(entries))return;
  try{await ready;post({id,ok:true,rows:await manager.studyExchange(owner,entries,event.data.seen||{})});}
  catch{post({id,ok:false});}
 });
}

// PKCE and its verifier stay in the same official-origin tab through the redirect.
// The extension accepts this request only from the tab it opened for this flow.
if(parent===window && (location.hash==='#browser-github'||new URL(location.href).searchParams.get('ms_account')==='github')){
 const status=document.querySelector('main');
 status.setAttribute('role','status');
 status.textContent='正在连接 GitHub…';
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const id=crypto.randomUUID();
  function finish(){clearTimeout(timer);document.removeEventListener('mindstellar-study-response',receive);}
  function receive(event){if(event.detail?.id!==id)return;finish();event.detail.ok?resolve(event.detail.result):reject(Error());}
  const timer=setTimeout(()=>{finish();reject(Error());},6000);
  document.addEventListener('mindstellar-study-response',receive);
  document.dispatchEvent(new CustomEvent('mindstellar-study-request',{detail:{id,method,params}}));
 });
 async function authorize(){
  const intent=await send('oauth-intent');
  const callback=new URL(location.href).searchParams.has('ms_account');
  if(!callback)history.replaceState(null,'',location.pathname);
  const last=localStorage.getItem(ACCOUNT_LAST);
  if(callback&&(last||null)!==intent.owner)throw Error();
  if(last!==null)sessionStorage.setItem(ACCOUNT_CURRENT,last);
  const manager=createAccountManager({createClient,config:window.MindStellarAccountConfig,storage:localStorage,tabStorage:sessionStorage,events:window});
  const restored=await manager.start();
  const {user}=manager.getState();
  const resume=intent.action==='loginGitHub'&&!intent.adding&&user;
  if(callback||resume){
   if(!restored||!user)throw Error();
   await send('select',{user:{id:user.id,name:user.name,email:user.email}});
   status.textContent='授权完成，正在返回侧边栏。';
   await send('oauth-finish',{success:true});return;
  }
  if((user?.id||null)!==intent.owner)throw Error();
  if(!await manager[intent.action](intent.identityId))throw Error();
 }
 void authorize().catch(()=>{
  status.textContent='GitHub 授权未完成，请返回侧边栏重试。';
  void send('oauth-finish',{success:false}).catch(()=>{});
 });
}
