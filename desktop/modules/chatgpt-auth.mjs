import { createServer } from 'node:http';
import { randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createLocalJWKSet, jwtVerify } from 'jose';
import { secureProviderFetch } from './network.mjs';
import { AdvisorError } from '../../web/modules/ai-provider-client.mjs';

const ISSUER='https://auth.openai.com',RESOURCE='https://api.openai.com/v1';
const TOKEN=ISSUER+'/api/accounts/oauth/token';
const random=()=>randomBytes(32).toString('base64url');
const equal=(a,b)=>{const x=Buffer.from(String(a??'')),y=Buffer.from(String(b??''));return x.length===y.length&&timingSafeEqual(x,y);};
function browser(url){return new Promise((resolve,reject)=>{const p=spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,stdio:'ignore'});p.once('error',()=>reject(new AdvisorError('chatgpt_browser_failed')));p.once('exit',code=>code===0?resolve():reject(new AdvisorError('chatgpt_browser_failed')));});}
function official(value){const url=new URL(value);if(url.origin!==ISSUER||url.username||url.password||url.hash)throw new AdvisorError('chatgpt_discovery_invalid');return url.href;}
function tokens(value,previous={}){
  if(typeof value.access_token!=='string'||!value.access_token||/[\r\n]/.test(value.access_token)||String(value.token_type).toLowerCase()!=='bearer'||!Number.isFinite(value.expires_in)||value.expires_in<=0)throw new AdvisorError('chatgpt_token_invalid');
  for(const key of ['refresh_token','id_token'])if(value[key]!==undefined&&(typeof value[key]!=='string'||!value[key]||/[\r\n]/.test(value[key])))throw new AdvisorError('chatgpt_token_invalid');
  return {accessToken:value.access_token,refreshToken:value.refresh_token??previous.refreshToken,idToken:value.id_token??previous.idToken,scopes:typeof value.scope==='string'?value.scope.split(/\s+/):previous.scopes??[],expiresAt:Date.now()+value.expires_in*1000};
}
function clearSession(account){for(const key of ['accessToken','refreshToken','idToken','expiresAt','scopes'])delete account[key];account.scopes=[];}

// One local runtime owns the adapter; its injected vault atomically protects all registrations.
export function createChatGptAuth({vault,fetch:fetcher=secureProviderFetch,openBrowser=browser,onAuthenticated=()=>{}}={}){
  let pending=null,state='idle',error=null,chain=Promise.resolve(),version=0,closed=false;
  const serial=fn=>{const work=chain.then(fn);chain=work.catch(()=>{});return work;};
  const read=async()=>await vault.load()??{hostId:'urn:uuid:'+randomUUID(),accounts:[],activeAccountId:null};
  async function remote(url,options={},signal,acceptError=false){let result;try{result=await fetcher(url,{...options,signal:signal?AbortSignal.any([signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000),redirect:'error'});}catch{if(signal?.aborted)throw signal.reason;throw new AdvisorError('chatgpt_network_failed',502);}if(!acceptError&&!result.ok)throw new AdvisorError(result.status===400||result.status===401?'chatgpt_login_required':'chatgpt_network_failed',502);return result;}
  async function discovery(signal){const value=await(await remote(ISSUER+'/.well-known/openid-configuration',{},signal)).json();if(value.issuer!==ISSUER)throw new AdvisorError('chatgpt_discovery_invalid');return value;}
  async function exchange(params,signal){
    const response=await remote(TOKEN,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params).toString()},signal,true);
    let value;try{value=await response.json();}catch{throw new AdvisorError('chatgpt_token_invalid');}
    if(!response.ok){
      const code=typeof value.error==='string'?value.error:value.error?.code;
      if(code==='invalid_client')throw new AdvisorError('chatgpt_client_invalid',response.status);
      const unusable=params.grant_type==='refresh_token'&&['invalid_grant','invalid_refresh_token','token_expired','refresh_token_expired','refresh_token_invalidated','refresh_token_invalid','refresh_token_reused'].includes(code);
      const error=new AdvisorError(unusable||params.grant_type==='authorization_code'&&code==='invalid_grant'?'chatgpt_login_required':'chatgpt_network_failed',response.status);error.refreshUnusable=unusable;throw error;
    }
    return value;
  }
  async function identity(token,clientId,signal){const meta=await discovery(signal),jwks=await(await remote(official(meta.jwks_uri),{},signal)).json();return (await jwtVerify(token,createLocalJWKSet(jwks),{issuer:ISSUER,audience:clientId,algorithms:['RS256'],requiredClaims:['exp','iat','sub'],maxTokenAge:'1h',clockTolerance:5})).payload;}
  function stopAttempt(reason=new AdvisorError('cancelled',499)){version++;if(pending){clearTimeout(pending.timer);pending.controller.abort(reason);pending.server.close();pending=null;}}
  async function status(){const data=await serial(read);return {status:state,error,activeAccountId:data.activeAccountId,accounts:data.accounts.map(a=>({id:a.id,label:a.label,planEnabled:Boolean(a.accessToken&&a.scopes.includes('chatgpt.tokens.use.direct')),signedIn:Boolean(a.refreshToken||a.accessToken)})),manageUsageUrl:'https://chatgpt.com/settings/usage'};}
  async function begin({accountId}={}){
    if(closed)throw new AdvisorError('chatgpt_closed');
    stopAttempt();state='pending';error=null;const epoch=version;
    const data=await serial(async()=>{const data=await read();await vault.save(data);return data;});
    const previous=accountId?data.accounts.find(a=>a.id===accountId):null;if(accountId&&!previous)throw new AdvisorError('chatgpt_account_missing');
    // Only an unfinished initial registration may supply a retry client, not a saved account.
    const retryClientId=data.accounts.some(a=>a.clientId===data.registeredClientId)?null:data.registeredClientId??null;
    const attempt={state:random(),nonce:random(),verifier:random(),clientId:previous?.clientId??retryClientId,used:false,controller:new AbortController()};
    const server=createServer(async(req,res)=>{
      const reply=(code,text)=>{res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'"});res.end(text);};
      try{
        if(req.method!=='GET'||req.headers.host!==new URL(attempt.redirect).host||req.url.length>16000)return reply(400,'Invalid callback');
        const callback=new URL(req.url,attempt.redirect);
        if(callback.pathname!=='/auth/callback'||!equal(callback.searchParams.get('state'),attempt.state)||attempt.used||epoch!==version)return reply(400,'Invalid authorization state');
        attempt.used=true;
        if(callback.searchParams.has('error'))throw new AdvisorError('chatgpt_authorization_denied');
        const received=callback.searchParams.get('client_id');const clientId=attempt.clientId??received;
        if(!clientId||clientId==='dynamic_agent_client'||!/^[a-zA-Z0-9_-]{1,256}$/.test(clientId)||(attempt.clientId&&received&&received!==attempt.clientId))throw new AdvisorError('chatgpt_client_invalid');
        const code=callback.searchParams.get('code');if(!code||code.length>8192)throw new AdvisorError('chatgpt_code_invalid');
        // A registration survives invalid_grant; a fresh code must reuse its issued client.
        await serial(async()=>{if(epoch!==version||closed)throw new AdvisorError('cancelled');const current=await read();current.registeredClientId=clientId;await vault.save(current);});
        const value=await exchange({grant_type:'authorization_code',client_id:clientId,code,code_verifier:attempt.verifier,redirect_uri:attempt.redirect,resource:RESOURCE},attempt.controller.signal);
        const payload=await identity(value.id_token,clientId,attempt.controller.signal);
        if(!equal(payload.nonce,attempt.nonce)||typeof payload.sub!=='string'||!payload.sub||(previous&&(previous.subject!==payload.sub||previous.issuer!==payload.iss)))throw new AdvisorError('chatgpt_identity_invalid');
        const grant=tokens(value);
        await serial(async()=>{
          if(epoch!==version||closed)throw new AdvisorError('cancelled');
          const current=await read(),before=structuredClone(current);
          if(epoch!==version||closed)throw new AdvisorError('cancelled');
          let account=current.accounts.find(a=>a.clientId===clientId&&a.subject===payload.sub&&a.issuer===payload.iss);
          if(!account){account={id:randomUUID(),clientId,subject:payload.sub,issuer:payload.iss,label:`${typeof payload.email==='string'?payload.email.slice(0,200):'ChatGPT'} · ${current.accounts.length+1}`};current.accounts.push(account);}
          Object.assign(account,grant);current.activeAccountId=account.id;await vault.save(current);
          // Vault writes cannot be aborted. Restore the prior selection/tokens before releasing this serial slot.
          if(epoch!==version||closed){await vault.save(before);throw new AdvisorError('cancelled');}
          state='connected';error=null;
          reply(200,'授权完成，请返回知星 MindStellar。');
          try{onAuthenticated();}catch{}
        });
      }catch(e){if(epoch===version){state='failed';error=e instanceof AdvisorError?e.code:'chatgpt_identity_invalid';}reply(400,'授权未完成，请返回知星重新登录。');}
      finally{if(attempt.used){clearTimeout(attempt.timer);server.close();if(pending===attempt)pending=null;}}
    });
    server.headersTimeout=10000;server.requestTimeout=10000;attempt.server=server;
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    if(epoch!==version||closed){server.close();throw new AdvisorError('cancelled');}
    attempt.redirect=`http://127.0.0.1:${server.address().port}/auth/callback`;pending=attempt;
    attempt.timer=setTimeout(()=>{if(pending===attempt){state='expired';error='chatgpt_login_expired';stopAttempt(new AdvisorError(error));}},5*60000);attempt.timer.unref();
    const params={client_id:attempt.clientId??'dynamic_agent_client',ext_agent_host_id:data.hostId,response_type:'code',redirect_uri:attempt.redirect,scope:'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct',resource:RESOURCE,state:attempt.state,nonce:attempt.nonce,code_challenge_method:'S256',code_challenge:createHash('sha256').update(attempt.verifier).digest('base64url')};
    if(!attempt.clientId)params.agent_name_hint='MindStellar';else if(previous?.idToken)params.id_token_hint=previous.idToken;
    const signal=attempt.controller.signal;let abort;
    const cancelled=new Promise((_,reject)=>{abort=()=>reject(signal.reason);signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();});
    try{
      await Promise.race([Promise.resolve().then(()=>{if(signal.aborted)throw signal.reason;return openBrowser(ISSUER+'/api/accounts/authorize?'+new URLSearchParams(params),{signal});}),cancelled]);
      if(epoch!==version||closed)throw signal.reason??new AdvisorError('cancelled',499);
    }catch(e){
      if(epoch!==version||closed)throw signal.reason??new AdvisorError('cancelled',499);
      if(state==='connected')return {status:state};
      if(pending===attempt){state='failed';error='chatgpt_browser_failed';stopAttempt();}throw new AdvisorError('chatgpt_browser_failed');
    }finally{signal.removeEventListener('abort',abort);}
    return {status:state};
  }
  async function credential(accountId){return serial(async()=>{
    if(closed)throw new AdvisorError('chatgpt_closed');
    const data=await read();const account=data.accounts.find(a=>a.id===accountId);
    if(!account?.accessToken)throw new AdvisorError('chatgpt_login_required');
    if(!account.scopes.includes('chatgpt.tokens.use.direct'))throw new AdvisorError('chatgpt_plan_permission_required');
    if(account.expiresAt-Date.now()<60000){
      if(!account.refreshToken)throw new AdvisorError('chatgpt_login_required');
      let value;try{value=await exchange({grant_type:'refresh_token',client_id:account.clientId,refresh_token:account.refreshToken,resource:RESOURCE});}catch(e){if(e.refreshUnusable){clearSession(account);if(data.activeAccountId===account.id){data.activeAccountId=null;state='signed_out';error='chatgpt_login_required';}await vault.save(data);}throw e;}
      const grant=tokens(value,account);
      if(value.id_token){try{const payload=await identity(value.id_token,account.clientId);if(payload.sub!==account.subject||payload.iss!==account.issuer)throw new Error('identity mismatch');}catch{throw new AdvisorError('chatgpt_identity_invalid');}}
      // Account selection/cancelling OAuth must not discard a server-rotated refresh token.
      Object.assign(account,grant);await vault.save(data);
    }
    if(closed)throw new AdvisorError('cancelled',499);
    if(!account.scopes.includes('chatgpt.tokens.use.direct'))throw new AdvisorError('chatgpt_plan_permission_required');
    return {apiKey:account.accessToken};
  });}
  async function select({accountId}){stopAttempt();return serial(async()=>{const data=await read();const account=data.accounts.find(a=>a.id===accountId);if(!account?.accessToken)throw new AdvisorError('chatgpt_login_required');data.activeAccountId=accountId;await vault.save(data);state='connected';error=null;return {activeAccountId:accountId};});}
  async function signOut({accountId}={}){
    stopAttempt();return serial(async()=>{const data=await read();const account=data.accounts.find(a=>a.id===(accountId??data.activeAccountId));let confirmed=true;
      if(account?.refreshToken){confirmed=false;for(let i=0;i<3;i++){try{const meta=await discovery();const response=await remote(official(meta.revocation_endpoint),{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token:account.refreshToken,token_type_hint:'refresh_token',client_id:account.clientId}).toString()});confirmed=response.status===200;if(confirmed)break;}catch{}if(i<2)await new Promise(resolve=>setTimeout(resolve,200*2**i));}}
      if(account){clearSession(account);if(data.activeAccountId===account.id)data.activeAccountId=null;await vault.save(data);}
      state='signed_out';return {signedOut:true,remoteRevocationConfirmed:confirmed};
    });
  }
  return Object.freeze({begin,status,credential,select,signOut,async cancel(){stopAttempt();state='cancelled';return {status:state};},async close(){closed=true;stopAttempt();await chain;}});
}
