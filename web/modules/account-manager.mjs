import {exchangeStudyRecords} from './study-record-sync.mjs';
import {createSessionStore,sessionKey,accountLock,ACCOUNT_INDEX} from './account-session-store.mjs';
import {createAccountServiceClient,accountMessage} from './account-service-client.mjs';
import {requestPluginLibrary} from './account-plugin-repository.mjs';
import {createCommunityPlugins,createCommunityContext} from './community-plugins.mjs';
import {createAccountOAuth} from './account-oauth.mjs';
import {canUnlinkIdentity} from './account-identities.mjs';
const sessionIdentity=session=>{try{const body=session?.access_token?.split('.')[1];return JSON.parse(atob(body.replace(/-/g,'+').replace(/_/g,'/'))).session_id||null;}catch{return null;}};
const sameSession=(a,b)=>!!a&&!!b&&(a.access_token===b.access_token||a.refresh_token===b.refresh_token||!!sessionIdentity(a)&&sessionIdentity(a)===sessionIdentity(b));
const check=result=>{if(result?.error)throw result.error;return result?.data;};
export function createAccountManager({createClient,config,storage=globalThis.localStorage,tabStorage=globalThis.sessionStorage,events=globalThis.window,now=Date.now,randomBytes=()=>crypto.getRandomValues(new Uint8Array(32)),fetch=globalThis.fetch,url=globalThis.URL,navigation=globalThis.window}){
 const store=createSessionStore(storage,tabStorage),service=createAccountServiceClient({config,fetch}),clients=new Map(),listeners=new Set();
 const oauth=createAccountOAuth({createClient,config,tabStorage,navigation,now,randomBytes});
 let state={status:'loading',user:null,accounts:[],busy:false,message:'',flow:null,deletion:null},generation=0,disposed=false,temporary=null,recoveryOwner=null,logoutOwner=null,activeEpoch=null,logoutEpoch=null,retryClient=null,retryOwner=null,avatar=null,flowDeadline=0,flowTimer=null,restorePending=false;
 let restoreTimer=null,restoreAttempts=0;
 const snapshot=()=>structuredClone(state);
 function emit(patch={}){if(disposed)return;if(Object.hasOwn(patch,'user'))syncRefresh(patch.user?.id);state={...state,...patch};for(const fn of listeners){try{fn(snapshot());}catch{}}}
 function accounts(){const id=state.user?.id;return store.read().map(x=>({id:x.id,email:x.email,name:x.name,needsLogin:x.needsLogin,current:x.id===id}));}
 function refreshAccounts(){emit({accounts:accounts()});}
 function releaseAvatar(){if(avatar){url.revokeObjectURL(avatar);avatar=null;}}
 const valid=ticket=>!disposed&&ticket===generation;
 const requireUser=()=>{if(!state.user||state.status!=='signed-in')throw {status:401};return state.user.id;};
 function sdk(id){if(clients.has(id))return clients.get(id).client;const client=createClient(config.url,config.publishableKey,{auth:{persistSession:true,autoRefreshToken:false,detectSessionInUrl:false,storage,storageKey:sessionKey(id),lock:(name,_timeout,fn)=>accountLock('sdk:'+name,fn)}});
 const subscription=client.auth.onAuthStateChange?.((event)=>{if(event==='SIGNED_OUT')queueMicrotask(()=>reconcile().catch(()=>{}));})?.data?.subscription;
 clients.set(id,{client,subscription});return client;}
 function newTemporary(){return createClient(config.url,config.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'mindstellar-account-flow-'+Array.from(randomBytes()).map(x=>x.toString(16).padStart(2,'0')).join('')}});}
 function syncRefresh(activeId){for(const [id,{client}] of clients){const task=id===activeId?client.auth.startAutoRefresh?.():client.auth.stopAutoRefresh?.();Promise.resolve(task).catch(()=>{});}}
 async function retireSession(session){if(!session?.access_token||!session.refresh_token)return false;const cleanup=newTemporary();try{check(await cleanup.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token}));const verified=check(await cleanup.auth.getUser())?.user;if(verified?.id!==session.user?.id)return false;check(await cleanup.auth.signOut({scope:'local'}));return true;}catch(error){return error?.status===401||error?.code==='refresh_token_not_found';}finally{cleanup.auth.stopAutoRefresh?.();}}
 async function discard(client){if(!client)return;client.auth.stopAutoRefresh?.();try{const s=check(await client.auth.getSession())?.session;if(!s)return;const existing=clients.get(s.user.id)?.client||sdk(s.user.id),saved=check(await existing.auth.getSession())?.session;
 // Never revoke a session already transferred into its durable slot.
 if(saved?.access_token!==s.access_token&&saved?.refresh_token!==s.refresh_token&&!(sessionIdentity(saved)&&sessionIdentity(saved)===sessionIdentity(s)))await client.auth.signOut({scope:'local'});
 }catch{}}
 function clearFlow(){oauth.cancel();clearTimeout(flowTimer);flowTimer=null;flowDeadline=0;const previous=temporary;temporary=null;recoveryOwner=null;retryClient=null;retryOwner=null;void discard(previous);emit({flow:null});}
 function cancelFlow(){++generation;clearFlow();emit({busy:false,message:''});}
 function armFlow(){clearTimeout(flowTimer);flowDeadline=now()+600000;flowTimer=setTimeout(()=>{cancelFlow();emit({message:'验证已超时，请重新开始。'});},600000);flowTimer.unref?.();}
 async function run(action,work){if(disposed||state.busy)return false;if(state.flow&&flowDeadline&&now()>=flowDeadline){cancelFlow();emit({message:'验证已超时，请重新开始。'});return false;}const ticket=generation;emit({busy:action,message:''});try{const result=await work(ticket);return valid(ticket)&&result!==false;}catch(error){if(valid(ticket))emit({...(action==='start'&&state.status==='loading'?{status:'signed-out'}:{}),message:accountMessage(error)});return false;}finally{if(valid(ticket))emit({busy:false});}}
 function email(value){const normalized=String(value||'').trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized))throw {code:'invalid_email'};return normalized;}
 function otp(value){const length=config.otpLength||6,legacyActive=!config.legacyOtpUntil||now()<Date.parse(config.legacyOtpUntil),maximum=legacyActive?(config.legacyOtpMaxLength||length):length;if(!new RegExp('^[0-9]{'+length+','+maximum+'}$').test(String(value)))throw {code:'invalid_otp'};return String(value);}
 function password(value){if(Array.from(String(value)).length<6)throw {code:'invalid_password'};return String(value);}
 function ensureFlow(kind='login',target=''){if(!state.flow){temporary=newTemporary();armFlow();emit({flow:{kind,step:'email',email:target,resendAt:0}});}else if(state.flow.email!==target){emit({flow:{...state.flow,email:target,step:'email',resendAt:0}});}if(!temporary)temporary=newTemporary();return temporary;}
 async function profile(client,id){const value=await service.call(client,id,'profile.get');if(value.lifecycle!=='active')throw {code:'deleting'};const user=check(await client.auth.getUser())?.user;if(user?.id!==id)throw {status:401};return {...value,email:user.email||'',identities:(user.identities||[]).filter(x=>!x.user_id||x.user_id===id).map(x=>({id:x.identity_id||null,provider:x.provider,email:x.identity_data?.email||''})),emailVerified:!!user.email_confirmed_at};}
 async function loadAvatar(value,client){
 if(!value.avatar_path)return null;
 try{const result=await client.storage.from('account-avatars').download(value.avatar_path);return !result.error&&result.data?url.createObjectURL(result.data):null;}catch{return null;}
 }
 function publishProfile(value,nextAvatar){
 restorePending=false;restoreAttempts=0;clearTimeout(restoreTimer);releaseAvatar();avatar=nextAvatar;activeEpoch=store.read().find(x=>x.id===value.id)?.epoch;
 emit({status:'signed-in',user:{id:value.id,email:value.email||'',name:value.display_name||'',avatarUrl:avatar,revision:value.revision,identities:value.identities||[],emailVerified:!!value.emailVerified}});refreshAccounts();
 }
 async function present(value,client,ticket,select=false){
 if(!valid(ticket))return false;if(!value.identities){const user=check(await client.auth.getUser())?.user;if(user?.id!==value.id)throw {status:401};value={...value,email:user.email||'',identities:(user.identities||[]).filter(x=>!x.user_id||x.user_id===value.id).map(x=>({id:x.identity_id||null,provider:x.provider,email:x.identity_data?.email||''})),emailVerified:!!user.email_confirmed_at};}const nextAvatar=await loadAvatar(value,client);
 if(!valid(ticket)){if(nextAvatar)url.revokeObjectURL(nextAvatar);return false;}
 if(select){try{store.select(value.id,{remember:true});}catch(error){if(nextAvatar)url.revokeObjectURL(nextAvatar);throw error;}}
 publishProfile(value,nextAvatar);return true;
 }
 async function activate(client,ticket,guard=()=>{}){
 const session=check(await client.auth.getSession())?.session;if(!session)throw {status:401};
 const id=session.user.id,value=await profile(client,id);
 if(!valid(ticket)){await discard(client);return false;}
 // Network and image decoding finish before any persistent credential is changed.
 let preparedAvatar=await loadAvatar(value,client),committed=false,replaced=null;
 try{
 if(!valid(ticket))return false;
 return await accountLock('slot:'+id,async()=>{
 if(!valid(ticket))return false;
 guard();const durable=sdk(id),previous=store.current();
 await durable.auth.stopAutoRefresh?.();
 replaced=check(await durable.auth.getSession())?.session;
 return store.transaction(async (records,write)=>{
 guard();const old=records.find(x=>x.id===id);if(!old&&records.length>=5)throw {code:'account_limit'};
 const row={id,email:value.email||'',name:value.display_name||'',needsLogin:false,epoch:(old?.epoch||0)+1};
 const next=[...records.filter(x=>x.id!==id),row];
 let touchedCredentials=false,indexWritten=false;
 try{
 if(!valid(ticket))return false;
 store.select(previous);write(next);indexWritten=true;
 touchedCredentials=true;check(await durable.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token}));
 if(!valid(ticket))throw {code:'cancelled'};
 store.select(id,{remember:true});
 // No asynchronous work remains between selecting the account and publishing it.
 committed=true;publishProfile(value,preparedAvatar);preparedAvatar=null;
 clearTimeout(flowTimer);flowTimer=null;flowDeadline=0;temporary=null;recoveryOwner=null;
 if(retryOwner===id)retryClient=durable;emit({flow:null,deletion:null});
 return true;
 }catch(error){
 // Restore through the SDK while holding the same owner/index locks as handoff.
 // A failing setSession may have written before rejecting, so it also rolls back.
 let restored=true;
 if(touchedCredentials){
 try{if(replaced)check(await durable.auth.setSession({access_token:replaced.access_token,refresh_token:replaced.refresh_token}));else store.clearSession(id);}
 catch{
 try{restored=sameSession(check(await durable.auth.getSession())?.session,replaced);}catch{restored=false;}
 if(!restored){store.clearSession(id);if(state.user?.id===id){releaseAvatar();emit({status:'signed-out',user:null});}}
 }
 }
 if(indexWritten)write(restored?records:records.map(record=>record.id===id?{...record,needsLogin:true}:record));
 if(valid(ticket))store.select(restored?previous:(previous===id?null:previous));
 if(!restored){refreshAccounts();throw {code:'storage_unavailable'};}
 if(error.code==='cancelled')return false;
 throw error;
 }finally{if(!committed)syncRefresh(state.user?.id);}
 });
 });
 }finally{
 if(preparedAvatar)url.revokeObjectURL(preparedAvatar);
 if(!committed){syncRefresh(disposed?null:state.user?.id);await discard(client);}
 else if(replaced&&!sameSession(replaced,session)){const revoked=await retireSession(replaced);if(!revoked&&valid(ticket))emit({message:'登录已更新，旧登录状态的远端撤销尚未确认。'});}
 }
 }

 async function reconcile(){
 if(disposed)return;const owner=state.user?.id;
 if(owner){
  // The SDK may remove an invalid session and emit SIGNED_OUT before the pending
  // getUser call rejects. Persist that invalidation under the same index lock as
  // session handoff, rechecking storage so a replacement login is never erased.
  if(!storage.getItem(sessionKey(owner)))await store.transaction((rows,write)=>{if(storage.getItem(sessionKey(owner)))return;const row=rows.find(x=>x.id===owner);if(row&&!row.needsLogin)write(rows.map(x=>x.id===owner?{...x,needsLogin:true}:x));store.forget(owner);});
  if(disposed)return;const row=store.read().find(x=>x.id===owner);
  if(state.user?.id===owner&&(!row||row.needsLogin||!storage.getItem(sessionKey(owner)))){++generation;restorePending=false;releaseAvatar();clearFlow();store.select(null);emit({status:'signed-out',user:null,busy:false,message:'登录状态已退出，请重新登录。'});}
 }
 refreshAccounts();
 }
 const onOnline=()=>{if(restorePending&&!state.busy&&!state.flow&&['offline','signed-out'].includes(state.status))void api.start();};
 function retryRestore(){
  clearTimeout(restoreTimer);
  if(disposed||!restorePending||events?.navigator?.onLine===false||restoreAttempts>=5)return;
  restoreTimer=setTimeout(()=>{if(!disposed&&restorePending&&!state.busy&&!state.flow)onOnline();},Math.min(8000,500*2**restoreAttempts++));
  restoreTimer.unref?.();
 }
 const onStorage=event=>{if(event.key===ACCOUNT_INDEX||event.key?.startsWith('mindstellar-account-v2-session-'))void reconcile().catch(()=>{emit({message:'无法读取登录状态，请刷新后重试。'});});};
 async function invalidate(id,remove=false,localOnly=false,expectedEpoch=null){return accountLock('slot:'+id,async()=>{if(expectedEpoch!==null&&store.read().find(x=>x.id===id)?.epoch!==expectedEpoch)throw {code:'session_changed'};if(!localOnly)check(await sdk(id).auth.signOut({scope:'local'}));sdk(id).auth.stopAutoRefresh?.();store.clearSession(id);if(remove)await store.remove(id);else await store.invalidate(id);});}
 async function deletionResult(result,owner,ticket){if(!valid(ticket))return false;if(!['pending','completed','unknown'].includes(result.status))throw {code:'invalid_response'};if(result.status==='completed'){await invalidate(owner,true,true);store.clearReceipt();if(!valid(ticket))return false;store.select(null);releaseAvatar();emit({status:'signed-out',user:null,deletion:null,flow:null,message:'账号已注销。本机资料已保留。'});refreshAccounts();}else if(result.status==='pending'){emit({status:'deleting',user:null,deletion:{...(state.deletion||{}),status:'pending'},message:'账号正在注销，请稍后检查进度。'});}else{emit({status:'deleting',user:null,message:'尚未确认注销结果，请重试查询。'});}return true;}
 async function save(action,payload,ticket){
 if(!valid(ticket))return false;
 const owner=requireUser(),client=sdk(owner),expectedRevision=state.user.revision;
 let value;
 try{value=await service.call(client,owner,action,{...payload,expected_revision:expectedRevision});}
 catch(error){
 if((error.code==='revision_conflict'||error.status===409&&error.code!=='deleting')&&valid(ticket)&&state.user?.id===owner){
 // Refresh authority only; the caller keeps its draft and must explicitly save again.
 const fresh=await profile(client,owner);
 if(!valid(ticket)||state.user?.id!==owner)return false;
 await store.upsert(fresh);await present(fresh,client,ticket);
 }
 throw error;
 }
 if(!valid(ticket)||state.user?.id!==owner)return false;
 await store.upsert(value);return present(value,client,ticket);
 }
 function challengeTime(value){
 const parsed=typeof value==='number'?value:typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)?Date.parse(value):NaN;
 if(!Number.isSafeInteger(parsed)||parsed<=now())throw {code:'invalid_response'};
 return parsed;
 }

 let communityPublicClient;
 const communityPlugins=createCommunityPlugins({getContext(authenticated){
   const owner=state.status==='signed-in'?state.user?.id:null,ticket=generation,epoch=owner?store.read().find(row=>row.id===owner)?.epoch:null;
   if(authenticated&&!owner)throw {code:'community_login_required'};
   const assertCurrent=()=>{if(disposed||generation!==ticket||(state.status==='signed-in'?state.user?.id:null)!==owner
    ||owner&&(store.current()!==owner||store.read().find(row=>row.id===owner)?.epoch!==epoch))throw {code:'session_changed'};};
   const client=owner?sdk(owner):(communityPublicClient??=createClient(config.url,config.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'mindstellar-community-public'}}));
   return createCommunityContext({client,owner,assertCurrent});
 }});
 const api={communityPlugins,getState:snapshot,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
 studyExchange(owner,entries,seen={}){
  const guard=()=>{if(disposed||requireUser()!==owner||store.current()!==owner)throw {code:'session_changed'};};
  guard();return exchangeStudyRecords(sdk(owner),owner,entries,guard,seen);
 },
 pluginLibraryRequest(owner,action,payload={}) {
   const assertOwner=()=>{if(disposed||requireUser()!==owner||store.current()!==owner)throw {code:'session_changed'};};
   assertOwner();
   return requestPluginLibrary(sdk(owner),owner,action,payload,assertOwner).then(result=>{
    if(action!=='list')storage.setItem('mindstellar.plugins.changed',JSON.stringify({owner,revision:crypto.randomUUID()}));
    return result;
   });
 },
 start(){return run('start',async ticket=>{
 const callback=oauth.takeCallback();
 const restore=async()=>{const migration=await store.migrate(retireSession);if(!valid(ticket))return false;if(migration)emit({message:migration.revoked?'账号功能已更新，请重新登录。':'账号功能已更新，请重新登录。旧登录状态的远端撤销尚未确认。'});events?.addEventListener?.('storage',onStorage);events?.addEventListener?.('online',onOnline);refreshAccounts();const receipt=store.receipt();if(receipt){emit({status:'deleting',deletion:{status:'pending',challengeId:'',expiresAt:0,resendAt:0}});return deletionResult(await service.call(null,null,'delete.status',{receipt:receipt.receipt}),receipt.owner,ticket);}
 const id=store.resume({fallback:!callback}),row=store.read().find(x=>x.id===id);if(!row||row.needsLogin){restorePending=false;store.select(null);emit({status:'signed-out'});return true;}try{const value=await profile(sdk(id),id);if(!valid(ticket))return false;store.rememberInitialSelection(id);return await present(value,sdk(id),ticket);}catch(error){if(!valid(ticket))return false;const invalid=error.status===401||['refresh_token_not_found','refresh_token_already_used','session_not_found'].includes(error.code);restorePending=!invalid;if(!invalid)retryRestore();if(invalid){store.select(null);store.forget(id);await store.invalidate(id);}
 const offline=!invalid&&(events?.navigator?.onLine===false||error instanceof TypeError||error?.name==='AuthRetryableFetchError'||error?.status>=500||error?.message==='offline');
 if(offline&&store.current()===id&&storage.getItem(sessionKey(id))){
  activeEpoch=row.epoch;emit({status:'offline',user:{id,email:row.email,name:row.name},message:'正在使用本机账号缓存，联网后将同步。'});refreshAccounts();return false;
 }
 emit({status:'signed-out',user:null});refreshAccounts();throw error;}};
 if(!callback)return restore();
 try{await restore();}catch{if(!valid(ticket))return false;}
 if(!valid(ticket))return false;
 if(store.receipt()){oauth.cancel();throw {code:'oauth_deleting'};}
 let linking=null;
 const validateLink=pending=>{if(!pending.owner)return;linking=pending;if(!valid(ticket)||state.user?.id!==pending.owner||store.current()!==pending.owner||store.read().find(x=>x.id===pending.owner)?.epoch!==pending.epoch)throw {code:'session_changed'};};
 const client=await callback(validateLink);
 if(!valid(ticket)){await discard(client);return false;}
 temporary=client;
 try{if(linking){validateLink(linking);const user=check(await client.auth.getUser())?.user;if(user?.id!==linking.owner)throw {code:'identity_already_exists'};validateLink(linking);}const done=await activate(client,ticket,()=>{if(linking)validateLink(linking);});if(done&&linking)emit({message:'GitHub 已关联，可用于登录此账号。'});return done;}finally{await discard(client);if(temporary===client)temporary=null;}
 });},
 loginGitHub(){if(state.busy)return Promise.resolve(false);cancelFlow();return run('loginGitHub',async ticket=>{
 if(state.status==='deleting'||state.status==='logout-pending')throw {code:'oauth_unavailable'};
 const destination=await oauth.begin();if(!valid(ticket))return false;
 try{navigation.location.assign(destination);}catch(error){oauth.cancel();throw error;}return true;
 });},
 linkGitHub(){if(state.busy)return Promise.resolve(false);cancelFlow();return run('linkGitHub',async ticket=>{
 const owner=requireUser(),epoch=activeEpoch,client=sdk(owner),session=check(await client.auth.getSession())?.session;
 if(check(await client.auth.getUser())?.user?.id!==owner)throw {status:401};
 const guard=()=>{if(!valid(ticket)||state.user?.id!==owner||store.current()!==owner||store.read().find(x=>x.id===owner)?.epoch!==epoch)throw {code:'session_changed'};};guard();
 const destination=await oauth.begin({owner,epoch,session});try{guard();navigation.location.assign(destination);}catch(error){oauth.cancel();throw error;}return true;
 });},
 unlinkIdentity(identityId){return run('unlinkIdentity',async ticket=>{
  const owner=requireUser(),epoch=activeEpoch,client=sdk(owner);
  return accountLock('identity:'+owner,async()=>{
   const guard=()=>{if(!valid(ticket)||state.user?.id!==owner||store.current()!==owner||store.read().find(x=>x.id===owner)?.epoch!==epoch)throw {code:'session_changed'};};
   guard();const user=check(await client.auth.getUser())?.user;if(user?.id!==owner)throw {status:401};guard();
   const identities=(user.identities||[]).filter(x=>!x.user_id||x.user_id===owner),identity=identities.find(x=>x.identity_id===identityId);
   if(!identity||!canUnlinkIdentity({...user,identities},identityId))throw {code:'last_login_method'};
   check(await client.auth.unlinkIdentity(identity));guard();const value=await profile(client,owner);guard();
   await store.transaction(async(rows,write)=>{guard();write(rows.map(row=>row.id===owner?{...row,email:value.email}:row));});
   await present(value,client,ticket);emit({message:'登录方式已解绑。'});return true;
  });
 });},
 async replaceGitHub(identityId){const owner=state.user?.id;if(!owner||!await this.unlinkIdentity(identityId)||state.user?.id!==owner)return false;return this.linkGitHub();},
 sendEmailChange(address){return run('sendEmailChange',async ticket=>{
 const owner=requireUser(),target=email(address),client=sdk(owner);if(state.flow?.kind==='email-change'&&state.flow.resendAt>now())throw {code:'cooldown'};
 const currentUser=check(await client.auth.getUser())?.user;if(currentUser?.id!==owner)throw {status:401};if(!valid(ticket))return false;
 const oldEmail=(currentUser.email||'').toLowerCase();
 if(target===oldEmail)throw {code:'same_email'};
 check(await client.auth.updateUser({email:target}));if(!valid(ticket)||state.user?.id!==owner)return false;
 const previous=temporary;temporary=newTemporary();void discard(previous);armFlow();emit({flow:{kind:'email-change',step:'otp',owner,email:target,oldEmail,verificationEmail:target,confirmation:'new',resendAt:now()+60000},message:'请输入新邮箱收到的验证码。'});return true;
 });},
 verifyEmailChange(token){return run('verifyEmailChange',async ticket=>{
 const flow=state.flow,owner=requireUser(),client=temporary;if(flow?.kind!=='email-change'||flow.owner!==owner||!client)throw {code:'session_changed'};
 const data=check(await client.auth.verifyOtp({email:flow.verificationEmail,token:otp(token),type:'email_change'}));
 if(!valid(ticket)){await discard(client);return false;}
 if(data?.session){if(check(await client.auth.getUser())?.user?.id!==owner){await discard(client);throw {code:'identity_already_exists'};}if(!valid(ticket))return false;const done=await activate(client,ticket);if(done)emit({message:'登录邮箱已更新。'});return done;}
 const fresh=check(await sdk(owner).auth.getUser())?.user;if(!valid(ticket))return false;if(fresh?.id!==owner)throw {code:'session_changed'};
 if(fresh.email?.toLowerCase()===flow.email){const value=await profile(sdk(owner),owner);if(!valid(ticket))return false;await store.upsert(value);await present(value,sdk(owner),ticket);clearFlow();emit({message:'登录邮箱已更新。'});return true;}
 if(!flow.oldEmail)throw {code:'invalid_response'};
 emit({flow:{...flow,verificationEmail:flow.oldEmail,confirmation:'current'},message:'新邮箱已验证，请输入原邮箱收到的验证码。'});return true;
 });},
 beginAdd(){if(disposed)return;cancelFlow();temporary=newTemporary();armFlow();emit({flow:{kind:'add',step:'email',email:'',resendAt:0}});},cancelFlow,
 send(address){return run('send',async ticket=>{const target=email(address),client=ensureFlow(state.user?'add':'login',target);if(state.flow.resendAt>now()&&state.flow.email===target)throw {code:'cooldown'};check(await client.auth.signInWithOtp({email:target,options:{shouldCreateUser:true}}));if(!valid(ticket))return false;emit({flow:{...state.flow,email:target,step:'otp',resendAt:now()+60000},message:'验证码已发送，请查看邮箱。'});return true;});},
 verify(token){return run('verify',async ticket=>{if(!state.flow||!['login','add'].includes(state.flow.kind)||state.flow.step!=='otp')throw {code:'invalid_otp'};const client=temporary;check(await client.auth.verifyOtp({email:state.flow.email,token:otp(token),type:'email'}));if(!valid(ticket)){await discard(client);return false;}return activate(client,ticket);});},
 loginPassword(address,secret){return run('loginPassword',async ticket=>{const target=email(address),client=ensureFlow(state.user?'add':'login',target);const result=await client.auth.signInWithPassword({email:target,password:secret});if(result.error)throw {code:'invalid_credentials'};if(!valid(ticket)){await discard(client);return false;}return activate(client,ticket);});},
 switchAccount(id){if(state.busy)return Promise.resolve(false);cancelFlow();return run('switchAccount',async ticket=>{if(!store.read().some(x=>x.id===id&&!x.needsLogin))throw {status:401};const client=sdk(id);let value;try{value=await profile(client,id);}catch(error){if(error.status===401)await store.invalidate(id);refreshAccounts();throw error;}if(!valid(ticket))return false;return present(value,client,ticket,true);});},
 logout({localOnly=false}={}){const id=state.user?.id||logoutOwner;if(!id)return Promise.resolve(false);++generation;if(state.user)logoutEpoch=activeEpoch;logoutOwner=id;clearFlow();releaseAvatar();emit({status:'logout-pending',user:null,busy:false});return run('logout',async ticket=>{restorePending=false;store.select(null);store.clearDefault();await invalidate(id,false,localOnly,logoutEpoch);if(!valid(ticket))return false;logoutOwner=null;emit({status:'signed-out',message:localOnly?'已清除此设备登录状态，远端撤销尚未确认。':'已退出登录。'});refreshAccounts();return true;});},
 removeAccount(id,{localOnly=false}={}){const current=state.user?.id===id||logoutOwner===id;const removalEpoch=current?(state.user?activeEpoch:logoutEpoch):store.read().find(x=>x.id===id)?.epoch;if(current){++generation;logoutEpoch=removalEpoch;clearFlow();releaseAvatar();logoutOwner=id;emit({status:'logout-pending',user:null,busy:false});}return run('removeAccount',async ticket=>{if(current){restorePending=false;store.select(null);store.clearDefault();}await invalidate(id,true,localOnly,removalEpoch);if(!valid(ticket))return false;if(current){logoutOwner=null;emit({status:'signed-out'});}refreshAccounts();emit({message:localOnly?'已移除此设备记录，远端撤销尚未确认。':'已移除此设备记录。'});return true;});},
 saveName(name){return run('saveName',ticket=>{const value=String(name).trim();if(Array.from(value).length>60)throw {code:'invalid_name'};return save('profile.save',{display_name:value},ticket);});},
 saveAvatar(blob){return run('saveAvatar',async ticket=>{if(blob?.type!=='image/webp'||blob.size>512*1024)throw {code:'invalid_image'};const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(const b of bytes)binary+=String.fromCharCode(b);return save('avatar.save',{image_base64:btoa(binary)},ticket);});},
 removeAvatar(){return run('removeAvatar',ticket=>save('avatar.remove',{},ticket));},
 sendRecovery(address){return run('sendRecovery',async ticket=>{const fixed=state.user&&!['add','recovery'].includes(state.flow?.kind),target=email(fixed?state.user.email:address);if(state.flow?.resendAt>now()&&state.flow.email===target)throw {code:'cooldown'};
 if(!['recovery','password-recovery'].includes(state.flow?.kind)){const old=temporary;temporary=newTemporary();armFlow();void discard(old);recoveryOwner=fixed?state.user.id:null;emit({flow:{kind:fixed?'password-recovery':'recovery',step:'email',email:target,resendAt:0}});}const client=temporary;
 check(await client.auth.resetPasswordForEmail(target));if(!valid(ticket))return false;emit({flow:{...state.flow,email:target,step:'otp',resendAt:now()+60000},message:'若该邮箱已注册，验证码将发送至邮箱。'});return true;});},
 verifyRecovery(token){return run('verifyRecovery',async ticket=>{if(!['recovery','password-recovery'].includes(state.flow?.kind)||state.flow.step!=='otp')throw {code:'invalid_otp'};const client=temporary,data=check(await client.auth.verifyOtp({email:state.flow.email,token:otp(token),type:'recovery'}));if(!valid(ticket)){await discard(client);return false;}const verified=check(await client.auth.getUser());if(!valid(ticket))return false;if(!verified?.user||recoveryOwner&&verified.user.id!==recoveryOwner||data?.session?.user?.id!==verified.user.id)throw {status:401};recoveryOwner=verified.user.id;emit({flow:{...state.flow,step:'password'}});return true;});},
 resetPassword(secret){return run('resetPassword',async ticket=>{if(state.flow?.step!=='password'||!temporary||!recoveryOwner)throw {status:401};const client=temporary,user=check(await client.auth.getUser())?.user;if(user?.id!==recoveryOwner)throw {status:401};if(!valid(ticket))return false;check(await client.auth.updateUser({password:password(secret)}));if(!valid(ticket))return false;const revoked=await client.auth.signOut({scope:'others'});if(!valid(ticket))return false;retryClient=revoked.error?client:null;retryOwner=revoked.error?recoveryOwner:null;emit({flow:{...state.flow,step:'complete'},message:revoked.error?'密码已修改，其他登录状态未完全退出，请重试。':'密码已重置。'});return true;});},
 changePassword(current,secret){return run('changePassword',async ticket=>{
 const owner=requireUser(),target=state.user.email,newPassword=password(secret),client=newTemporary();
 try{const authenticated=await client.auth.signInWithPassword({email:target,password:current});if(authenticated.error)throw {code:'invalid_credentials'};
 if(!valid(ticket))return false;if(check(await client.auth.getUser())?.user?.id!==owner)throw {status:401};if(!valid(ticket))return false;
 check(await client.auth.updateUser({password:newPassword,current_password:current}));if(!valid(ticket))return false;
 // Transfer the newly authenticated session before revoking older sessions.
 if(!await activate(client,ticket))return false;
 const durable=sdk(owner),revoked=await durable.auth.signOut({scope:'others'});if(!valid(ticket))return false;
 retryClient=revoked.error?durable:null;retryOwner=revoked.error?owner:null;
 emit({message:revoked.error?'密码已修改，其他登录状态未完全退出，请重试。':'密码已修改。'});return true;
 }finally{await discard(client);}
 });},
 retryOtherSessions(){return run('retryOtherSessions',async ticket=>{const client=retryClient,owner=retryOwner;if(!client||!owner)throw {status:401};if(check(await client.auth.getUser())?.user?.id!==owner)throw {status:401};if(!valid(ticket))return false;check(await client.auth.signOut({scope:'others'}));if(!valid(ticket))return false;retryClient=null;retryOwner=null;emit({message:'其他登录状态已退出。'});return true;});},
 enterRecovered(){return run('enterRecovered',ticket=>{if(state.flow?.step!=='complete'||!temporary)throw {status:401};return activate(temporary,ticket);});},
 requestDeletion(){return run('requestDeletion',async ticket=>{const owner=requireUser();if(state.deletion?.resendAt>now())throw {code:'cooldown'};const result=await service.call(sdk(owner),owner,'delete.request');if(!valid(ticket))return false;const expiresAt=challengeTime(result.expires_at),resendAt=challengeTime(result.resend_at);if(typeof result.challenge_id!=='string'||!result.challenge_id||resendAt>expiresAt)throw {code:'invalid_response'};emit({deletion:{challengeId:result.challenge_id,expiresAt,resendAt,status:'challenge'}});return true;});},
 confirmDeletion(token){return run('confirmDeletion',async ticket=>{const owner=requireUser();if(!state.deletion?.challengeId)throw {code:'invalid_otp'};const previousUser={...state.user,avatarUrl:null},previousDeletion={...state.deletion};const code=otp(token),receipt=Array.from(randomBytes()).map(x=>x.toString(16).padStart(2,'0')).join('');if(receipt.length!==64)throw {code:'storage_unavailable'};store.saveReceipt({owner,receipt});const challenge=state.deletion.challengeId;releaseAvatar();emit({status:'deleting',user:null,deletion:{...state.deletion,status:'pending'}});try{const result=await service.call(sdk(owner),owner,'delete.confirm',{challenge_id:challenge,otp:code,receipt});if(!valid(ticket))return false;return deletionResult(result,owner,ticket);}catch(error){if(valid(ticket)&&error.status&&error.status<500){store.clearReceipt();emit({status:'signed-in',user:previousUser,deletion:previousDeletion});}throw error;}});},
 resumeDeletion(){return run('resumeDeletion',async ticket=>{const saved=store.receipt();if(!saved)throw {code:'invalid_response'};return deletionResult(await service.call(null,null,'delete.status',{receipt:saved.receipt}),saved.owner,ticket);});},
 dispose(){++generation;clearTimeout(restoreTimer);clearFlow();disposed=true;releaseAvatar();events?.removeEventListener?.('storage',onStorage);events?.removeEventListener?.('online',onOnline);for(const {client,subscription} of clients.values()){subscription?.unsubscribe();client.auth.stopAutoRefresh?.();}listeners.clear();}
 };
 return api;
}
