const PENDING='mindstellar-account-github-pending';
const VERIFIERS='mindstellar-account-github-verifiers';
const KEY='mindstellar-account-github';
const read=(storage,key)=>{try{return JSON.parse(storage.getItem(key)||'null');}catch{throw {code:'storage_unavailable'};}};

// Only PKCE verifiers survive navigation. Sessions and provider credentials stay in memory
// until the manager verifies the owner and transfers the Supabase session to its account slot.
export function createAccountOAuth({createClient,config,tabStorage,navigation=globalThis.window,now=Date.now,randomBytes=()=>crypto.getRandomValues(new Uint8Array(32))}){
 let generation=0;
 function cancel(){++generation;tabStorage.removeItem(PENDING);tabStorage.removeItem(VERIFIERS);}
 function client(nonce,ticket=generation){
  const storageKey=KEY+'-'+nonce;
  const memory=new Map();
  const isVerifier=key=>key.startsWith(storageKey+'-')&&key.endsWith('-code-verifier');
  const storage={
   getItem:key=>isVerifier(key)?(read(tabStorage,VERIFIERS)||{})[key]??null:memory.get(key)??null,
   setItem(key,value){if(isVerifier(key)){if(ticket!==generation)throw {code:'oauth_cancelled'};tabStorage.setItem(VERIFIERS,JSON.stringify({...read(tabStorage,VERIFIERS),[key]:value}));}else memory.set(key,value);},
   removeItem(key){if(isVerifier(key)){const values=read(tabStorage,VERIFIERS)||{};delete values[key];if(Object.keys(values).length)tabStorage.setItem(VERIFIERS,JSON.stringify(values));else tabStorage.removeItem(VERIFIERS);}else memory.delete(key);}
  };
  return createClient(config.url,config.publishableKey,{auth:{storage,storageKey,persistSession:true,autoRefreshToken:false,detectSessionInUrl:false,flowType:'pkce'}});
 }
 return {
  cancel,
  async begin({owner=null,epoch=null,session=null}={}){
   cancel();const ticket=generation,current=new URL(navigation.location.href);
   if(!['https:','http:'].includes(current.protocol))throw {code:'oauth_unavailable'};
   const nonce=Array.from(randomBytes()).map(x=>x.toString(16).padStart(2,'0')).join('');
   const redirect=new URL(current.origin+current.pathname);redirect.searchParams.set('ms_account','github');redirect.searchParams.set('ms_state',nonce);
   const pending={nonce,createdAt:now(),returnUrl:current.origin+current.pathname,flowId:null,owner,epoch};
   tabStorage.setItem(PENDING,JSON.stringify(pending));const temporary=client(nonce);
   try{
    if(owner){
     if(session?.user?.id!==owner)throw {code:'session_changed'};
     const attached=await temporary.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token});if(attached.error)throw attached.error;
     const verified=await temporary.auth.getUser();if(verified.error||verified.data?.user?.id!==owner)throw {code:'session_changed'};
     if(ticket!==generation)throw {code:'oauth_cancelled'};
    }
    const result=await temporary.auth[owner?'linkIdentity':'signInWithOAuth']({provider:'github',options:{redirectTo:redirect.href,skipBrowserRedirect:true}});
    if(result.error)throw result.error;
    if(ticket!==generation)throw {code:'oauth_cancelled'};
    const destination=new URL(result.data?.url),expected=new URL(config.url);
    if(owner?destination.origin!=='https://github.com'||destination.pathname!=='/login/oauth/authorize':destination.origin!==expected.origin||destination.pathname!=='/auth/v1/authorize'||destination.searchParams.get('provider')!=='github'||destination.searchParams.get('code_challenge_method')!=='s256')throw {code:'oauth_unavailable'};
    pending.flowId=result.data.flowId||null;tabStorage.setItem(PENDING,JSON.stringify(pending));return destination.href;
   }catch(error){if(ticket===generation)cancel();throw error;}finally{temporary.auth.stopAutoRefresh?.();}
  },
  takeCallback(){
   if(!navigation?.location?.href)return null;
   const callback=new URL(navigation.location.href);if(callback.searchParams.get('ms_account')!=='github')return null;
   const params=new URLSearchParams(callback.search),fragment=new URLSearchParams(callback.hash.slice(1));
   for(const key of ['ms_account','ms_state','code','error','error_code','error_description','sb_flow_id'])callback.searchParams.delete(key);
   if(fragment.has('error')||fragment.has('access_token'))callback.hash='';
   navigation.history.replaceState(null,'',callback.href);
   let used=false;
   return async(validateContext=()=>{})=>{
    if(used)throw {code:'oauth_expired'};used=true;const ticket=generation;
    try{
     const pending=read(tabStorage,PENDING);
     if(!pending||!(/^[a-f0-9]{64}$/).test(pending.nonce)||pending.nonce!==params.get('ms_state')||pending.returnUrl!==callback.origin+callback.pathname||!Number.isFinite(pending.createdAt)||now()-pending.createdAt>600000||now()<pending.createdAt)throw {code:'oauth_expired'};
     validateContext(pending);
     if(['identity_already_exists','email_exists'].includes(params.get('error_code')||fragment.get('error_code')))throw {code:'identity_already_exists'};
     if(params.has('error')||fragment.has('error'))throw {code:(params.get('error')||fragment.get('error'))==='access_denied'?'oauth_cancelled':'oauth_failed'};
     const code=params.get('code');if(!code||code.length>4096)throw {code:'oauth_failed'};
     const temporary=client(pending.nonce),result=await temporary.auth.exchangeCodeForSession(code,pending.flowId?{flowId:pending.flowId}:undefined);
     if(result.error){temporary.auth.stopAutoRefresh?.();throw {code:'oauth_failed'};}
     return temporary;
    }finally{if(ticket===generation)cancel();}
   };
  }
 };
}
