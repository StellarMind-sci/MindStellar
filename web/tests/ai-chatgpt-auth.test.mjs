import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import {createAdvisorConnection} from '../modules/ai-advisor-connection.mjs';

const priorAccess = crypto.randomUUID();
const priorRefresh = crypto.randomUUID();
const priorIdToken = crypto.randomUUID();
const initialAccess = crypto.randomUUID();
const initialRefresh = crypto.randomUUID();
const rotatedAccess = crypto.randomUUID();
const rotatedRefresh = crypto.randomUUID();

// Only the remote identity provider and OS vault are replaced. OAuth callback uses real HTTP.
async function harness(options={}) {
  const module=await import('../../desktop/modules/chatgpt-auth.mjs').catch(()=>({}));
  assert.equal(typeof module.createChatGptAuth,'function','local OAuth broker must exist');
  let saved=structuredClone(options.saved??null),url,refreshes=0,revokes=0,failExchange=options.failExchange===true,returns=0,saveGate=null,vaultChain=Promise.resolve();
  const vaultSerial=fn=>{const work=vaultChain.then(fn);vaultChain=work.catch(()=>{});return work;};
  const clientId=options.clientId??'oaiapp_fixture';
  const {privateKey,publicKey}=await generateKeyPair('RS256');
  const jwk={...await exportJWK(publicKey),kid:'fixture',alg:'RS256',use:'sig'};
  const requests=[];
  const fetcher=async(endpoint,init={})=>{
    requests.push({endpoint,init});
    if(endpoint.endsWith('openid-configuration'))return Response.json({issuer:'https://auth.openai.com',jwks_uri:'https://auth.openai.com/jwks',revocation_endpoint:'https://auth.openai.com/revoke'});
    if(endpoint.endsWith('/jwks'))return Response.json({keys:[jwk]});
    if(endpoint.endsWith('/revoke')){revokes++;return new Response('',{status:200});}
    assert.equal(endpoint,'https://auth.openai.com/api/accounts/oauth/token');
    const params=new URLSearchParams(init.body);
    if(params.get('grant_type')==='refresh_token'){
      refreshes++;assert.equal(params.get('refresh_token'),initialRefresh);assert.equal(params.has('scope'),false);assert.equal(params.get('client_id'),clientId);assert.equal(params.get('resource'),'https://api.openai.com/v1');
      if(options.onRefresh)return options.onRefresh(init);
      if(options.refreshError)return Response.json({error:options.refreshError},{status:options.refreshStatus??400});
      if(options.refreshSubject){const token=await new SignJWT({}).setProtectedHeader({alg:'RS256',kid:'fixture'}).setIssuer('https://auth.openai.com').setAudience(clientId).setSubject(options.refreshSubject).setIssuedAt().setExpirationTime('1h').sign(privateKey);return Response.json({access_token:rotatedAccess,refresh_token:rotatedRefresh,id_token:token,token_type:'Bearer',expires_in:3600});}
      return Response.json({access_token:rotatedAccess,refresh_token:rotatedRefresh,token_type:'Bearer',expires_in:3600});
    }
    assert.equal(params.get('client_id'),clientId);
    if(failExchange){failExchange=false;return Response.json({error:'invalid_grant'},{status:400});}
    assert.equal(params.get('redirect_uri'),url.searchParams.get('redirect_uri'));
    assert.equal(createHash('sha256').update(params.get('code_verifier')).digest('base64url'),url.searchParams.get('code_challenge'));
    const token=await new SignJWT({nonce:options.badNonce?'wrong':url.searchParams.get('nonce'),email:'learner@example.test'})
      .setProtectedHeader({alg:'RS256',kid:'fixture'}).setIssuer(options.issuer??'https://auth.openai.com').setAudience(options.audience??clientId).setSubject(options.subject??'user1').setIssuedAt().setExpirationTime(options.expiration??'1h').sign(options.signingKey??privateKey);
    return Response.json({id_token:token,access_token:initialAccess,refresh_token:initialRefresh,token_type:'Bearer',expires_in:options.expires??3600,scope:options.identityOnly?'openid profile email':'openid resource.invoke chatgpt.tokens.use.direct offline_access'});
  };
  const broker=module.createChatGptAuth({vault:{load:()=>vaultSerial(()=>structuredClone(saved)),save:value=>vaultSerial(async()=>{
    const snapshot=structuredClone(value);
    if(saveGate&&snapshot.accounts.some(a=>a.accessToken===initialAccess)){
      const gate=saveGate;saveGate=null;gate.enter();await gate.released;
    }
    saved=snapshot;
  })},fetch:fetcher,openBrowser:async value=>{url=new URL(value);await options.openBrowser?.(value);},onAuthenticated:()=>{returns++;}});
  return {broker,requests,get returns(){return returns;},get url(){return url;},get saved(){return saved;},get refreshes(){return refreshes;},get revokes(){return revokes;},gateCredentialSave(){
    let enter,release;
    const entered=new Promise(resolve=>{enter=resolve;}),released=new Promise(resolve=>{release=resolve;});
    saveGate={enter,released};return {entered,release};
  },async callback(extra={}){
    const callback=new URL(url.searchParams.get('redirect_uri'));
    for(const [key,value]of Object.entries({state:url.searchParams.get('state'),code:'code-fixture',client_id:clientId,...extra}))callback.searchParams.set(key,value);
    return fetch(callback);
  }};
}

function existingRegistration(){return {
  hostId:'urn:uuid:11111111-1111-4111-8111-111111111111',activeAccountId:'account-a',registeredClientId:'oaiapp_account_a',
  accounts:[{id:'account-a',clientId:'oaiapp_account_a',subject:'user1',issuer:'https://auth.openai.com',label:'learner@example.test · 1',accessToken:priorAccess,refreshToken:priorRefresh,idToken:priorIdToken,scopes:['openid','chatgpt.tokens.use.direct'],expiresAt:Date.now()+3600000}]
};}

test('cancellation during the final credential save restores the prior account and never returns focus',async t=>{
  for(const scenario of ['first registration','reauthorization','additional registration'])await t.test(scenario,{timeout:10000},async t=>{
    const initial=scenario==='first registration'?null:existingRegistration();
    if(initial&&scenario==='additional registration')delete initial.registeredClientId;
    const h=await harness({saved:initial,clientId:scenario==='reauthorization'?'oaiapp_account_a':'oaiapp_fixture'});
    let gate;t.after(()=>{gate?.release();return h.broker.close();});
    await h.broker.begin(scenario==='reauthorization'?{accountId:'account-a'}:{});
    const before=structuredClone(h.saved);gate=h.gateCredentialSave();
    const callback=h.callback();await gate.entered;
    assert.deepEqual(await h.broker.cancel(),{status:'cancelled'});
    const statusDuringSave=h.broker.status();gate.release();
    const response=await callback,state=await statusDuringSave;
    assert.deepEqual(h.saved.accounts,before.accounts,'cancelled credentials must not replace or add a registration');
    assert.equal(h.saved.activeAccountId,before.activeAccountId);
    assert.equal(state.activeAccountId,before.activeAccountId);
    assert.equal(state.status,'cancelled');assert.equal(h.returns,0);
    assert.equal(response.status,400);
    assert.deepEqual(state.accounts.map(a=>a.signedIn),initial?[true]:[]);
    if(initial)assert.equal((await h.broker.credential('account-a')).apiKey,priorAccess);
  });
});

test('cancelling while the system browser is opening cannot return a stale pending result',async t=>{
  let enter,release;const entered=new Promise(resolve=>{enter=resolve;}),released=new Promise(resolve=>{release=resolve;});
  const h=await harness({openBrowser:async()=>{enter();await released;}});t.after(()=>{release();return h.broker.close();});
  const begin=h.broker.begin();await entered;const rejected=assert.rejects(begin,e=>e.code==='cancelled');await h.broker.cancel();release();await rejected;
  assert.equal((await h.broker.status()).status,'cancelled');assert.equal(h.returns,0);
});

test('a late browser failure from a replaced attempt cannot close the newer callback listener',async t=>{
  let enter,release,first=true;const entered=new Promise(resolve=>{enter=resolve;}),released=new Promise(resolve=>{release=resolve;});
  const h=await harness({openBrowser:async()=>{if(first){first=false;enter();await released;throw new Error('old browser failure');}}});t.after(()=>{release();return h.broker.close();});
  const old=h.broker.begin();await entered;const rejected=assert.rejects(old);await h.broker.begin();release();await rejected;
  assert.equal((await h.broker.status()).status,'pending');assert.equal((await h.callback()).status,200);assert.equal(h.returns,1);
});

test('authorization expiry aborts a browser-open wait without exposing credentials',async t=>{
  let enter,release;const entered=new Promise(resolve=>{enter=resolve;}),released=new Promise(resolve=>{release=resolve;});
  const h=await harness({openBrowser:async()=>{enter();await released;}});t.after(()=>{release();return h.broker.close();});
  t.mock.timers.enable({apis:['setTimeout']});
  const begin=h.broker.begin();await entered;const rejected=assert.rejects(begin,e=>e.code==='chatgpt_login_expired');t.mock.timers.tick(300000);release();await rejected;
  assert.equal((await h.broker.status()).status,'expired');assert.equal(h.saved.accounts.length,0);
});

test('switching to another saved account cannot discard a rotating refresh result',async t=>{
  let enter,release;const entered=new Promise(resolve=>{enter=resolve;}),released=new Promise(resolve=>{release=resolve;});
  const initial=existingRegistration(),h=await harness({saved:initial,expires:1,onRefresh:async()=>{enter();await released;return Response.json({access_token:rotatedAccess,refresh_token:rotatedRefresh,token_type:'Bearer',expires_in:3600});}});t.after(()=>{release();return h.broker.close();});
  await h.broker.begin();await h.callback();const {activeAccountId}=await h.broker.status();
  const first=h.broker.credential(activeAccountId);const result=first.then(value=>({value}),error=>({error}));await entered;
  const selection=h.broker.select({accountId:'account-a'});release();await selection;
  assert.equal((await result).value?.apiKey,rotatedAccess);assert.equal(h.saved.accounts.find(a=>a.id===activeAccountId).refreshToken,rotatedRefresh);assert.deepEqual(h.saved.accounts[0],initial.accounts[0]);assert.equal(h.saved.activeAccountId,'account-a');
});

test('refresh cannot replace a saved account with a signed ID token for a different subject',async t=>{
  const h=await harness({expires:1,refreshSubject:'other-user'});t.after(()=>h.broker.close());await h.broker.begin();await h.callback();const before=structuredClone(h.saved);
  await assert.rejects(h.broker.credential(before.activeAccountId),e=>e.code==='chatgpt_identity_invalid');assert.deepEqual(h.saved,before);
});

test('malformed rotating refresh tokens cannot replace the existing token set',async t=>{
  const h=await harness({expires:1,onRefresh:async()=>Response.json({access_token:rotatedAccess,refresh_token:{invalid:true},token_type:'Bearer',expires_in:3600})});t.after(()=>h.broker.close());await h.broker.begin();await h.callback();const before=structuredClone(h.saved);
  await assert.rejects(h.broker.credential(before.activeAccountId),e=>e.code==='chatgpt_token_invalid');assert.deepEqual(h.saved,before);
});

test('terminal refresh errors clear only the unusable session while retaining its issued client and other accounts',async t=>{
  for(const code of ['invalid_grant','invalid_refresh_token','token_expired','refresh_token_expired','refresh_token_invalidated','refresh_token_reused'])await t.test(code,async t=>{
    const initial=existingRegistration(),h=await harness({saved:initial,expires:1,refreshError:code});t.after(()=>h.broker.close());
    await h.broker.begin();await h.callback();const id=h.saved.activeAccountId;
    await assert.rejects(h.broker.credential(id),e=>e.code==='chatgpt_login_required');
    assert.deepEqual(h.saved.accounts[0],initial.accounts[0]);const failed=h.saved.accounts.find(a=>a.id===id);
    for(const key of ['accessToken','refreshToken','idToken'])assert.equal(Object.hasOwn(failed,key),false);
    assert.equal(failed.clientId,'oaiapp_fixture');await h.broker.begin({accountId:id});assert.equal(h.url.searchParams.get('client_id'),'oaiapp_fixture');assert.equal(h.url.searchParams.has('id_token_hint'),false);
  });
});

test('transient refresh failure and invalid_client retain existing credentials without pretending the session is revoked',async t=>{
  for(const [code,status]of [['temporary_failure',503],['invalid_client',400]])await t.test(code,async t=>{
    const h=await harness({expires:1,refreshError:code,refreshStatus:status});t.after(()=>h.broker.close());await h.broker.begin();await h.callback();const before=structuredClone(h.saved);
    await assert.rejects(h.broker.credential(before.activeAccountId),e=>e.code===(code==='invalid_client'?'chatgpt_client_invalid':'chatgpt_network_failed'));
    assert.deepEqual(h.saved,before);
  });
});

test('signed JWTs with wrong issuer, audience, expiry or signature never install credentials',async t=>{
  const {privateKey}=await generateKeyPair('RS256');
  for(const options of [{issuer:'https://other.example'},{audience:'another-client'},{expiration:'-1m'},{signingKey:privateKey}])await t.test(Object.keys(options)[0],async t=>{
    const h=await harness(options);t.after(()=>h.broker.close());await h.broker.begin();assert.equal((await h.callback()).status,400);assert.equal(h.saved.accounts.length,0);assert.equal(h.returns,0);
  });
});

test('adding an account ignores a global client already mapped to a saved registration',async t=>{
  const initial=existingRegistration(),h=await harness({saved:initial});t.after(()=>h.broker.close());
  await h.broker.begin({});
  assert.equal(h.url.searchParams.get('client_id'),'dynamic_agent_client');
  assert.equal(h.url.searchParams.get('agent_name_hint'),'MindStellar');
  assert.equal(h.url.searchParams.has('id_token_hint'),false);
  assert.equal(h.url.searchParams.get('ext_agent_host_id'),initial.hostId);
  assert.equal((await h.callback()).status,200);
  assert.deepEqual(h.saved.accounts[0],initial.accounts[0]);assert.equal(h.saved.accounts.length,2);
  const added=h.saved.accounts[1];assert.equal(added.clientId,'oaiapp_fixture');assert.equal(added.subject,'user1');assert.equal(added.issuer,'https://auth.openai.com');
  assert.equal(h.saved.activeAccountId,added.id);
  assert.equal((await h.broker.credential(added.id)).apiKey,initialAccess);
  await h.broker.begin({});assert.equal(h.url.searchParams.get('client_id'),'dynamic_agent_client');
  await h.broker.begin({accountId:'account-a'});
  assert.equal(h.url.searchParams.get('client_id'),'oaiapp_account_a');assert.equal(h.url.searchParams.get('id_token_hint'),priorIdToken);
  assert.equal(h.url.searchParams.has('agent_name_hint'),false);
});

test('an unfinished additional registration retries its own issued client without changing the selected account',async t=>{
  const initial=existingRegistration(),h=await harness({saved:initial,failExchange:true});t.after(()=>h.broker.close());
  await h.broker.begin({});assert.equal(h.url.searchParams.get('client_id'),'dynamic_agent_client');
  const first=h.url;assert.equal((await h.callback()).status,400);
  assert.deepEqual(h.saved.accounts,initial.accounts);assert.equal(h.saved.activeAccountId,'account-a');
  await h.broker.begin({});assert.equal(h.url.searchParams.get('client_id'),'oaiapp_fixture');
  assert.equal(h.url.searchParams.has('agent_name_hint'),false);assert.equal(h.url.searchParams.has('id_token_hint'),false);
  for(const key of ['state','nonce','code_challenge'])assert.notEqual(h.url.searchParams.get(key),first.searchParams.get(key));
  assert.equal((await h.callback()).status,200);assert.deepEqual(h.saved.accounts[0],initial.accounts[0]);
  assert.equal(h.saved.accounts.length,2);assert.equal(h.saved.accounts[1].clientId,'oaiapp_fixture');
  await h.broker.begin({});assert.equal(h.url.searchParams.get('client_id'),'dynamic_agent_client');
});

test('reauthorization rejects a signed token with the wrong identity or nonce without replacing prior credentials',async t=>{
  for(const options of [{subject:'other-user'},{badNonce:true}])await t.test(JSON.stringify(options),async t=>{
    const initial=existingRegistration(),h=await harness({...options,saved:initial,clientId:'oaiapp_account_a'});t.after(()=>h.broker.close());
    await h.broker.begin({accountId:'account-a'});assert.equal((await h.callback()).status,400);
    assert.deepEqual(h.saved.accounts,initial.accounts);assert.equal(h.saved.activeAccountId,'account-a');assert.equal(h.returns,0);
    assert.equal((await h.broker.status()).error,'chatgpt_identity_invalid');
  });
});

test('OAuth registers with PKCE and validates signed identity without returning secrets',async t=>{
  const h=await harness();t.after(()=>h.broker.close());
  const pending=await h.broker.begin();assert.equal(pending.status,'pending');assert.equal(JSON.stringify(pending).includes('auth.openai.com'),false);
  assert.equal(h.url.searchParams.get('client_id'),'dynamic_agent_client');assert.equal(h.url.searchParams.get('agent_name_hint'),'MindStellar');
  assert.equal((await h.callback()).status,200);
  assert.equal(h.returns,1,'successful callback returns focus to the application');
  const state=await h.broker.status();assert.equal(state.status,'connected');assert.equal(state.accounts.length,1);assert.equal(state.accounts[0].planEnabled,true);
  for(const secret of [initialAccess,initialRefresh,'id_token'])assert.equal(JSON.stringify(state).includes(secret),false);
  assert.equal((await h.broker.credential(state.activeAccountId)).apiKey,initialAccess);
  const host=h.url.searchParams.get('ext_agent_host_id');await h.broker.begin({accountId:state.activeAccountId});
  assert.equal(h.url.searchParams.get('client_id'),'oaiapp_fixture');assert.equal(h.url.searchParams.get('ext_agent_host_id'),host);assert.equal(h.url.searchParams.has('agent_name_hint'),false);
});
test('failed token exchange retains the issued application registration for a fresh authorization',async t=>{
 const h=await harness({failExchange:true});t.after(()=>h.broker.close());await h.broker.begin();assert.equal((await h.callback()).status,400);
 assert.equal(h.returns,0);await h.broker.begin();assert.equal(h.url.searchParams.get('client_id'),'oaiapp_fixture');
 assert.equal(h.url.searchParams.has('agent_name_hint'),false);assert.equal((await h.callback()).status,200);assert.equal(h.returns,1);
});

test('wrong state cannot consume authorization; cancelled attempt cannot install credentials',async t=>{
  const h=await harness();t.after(()=>h.broker.close());await h.broker.begin();
  assert.equal((await h.callback({state:'wrong'})).status,400);assert.equal(h.requests.length,0);
  await h.broker.cancel();assert.equal((await h.broker.status()).status,'cancelled');assert.equal(h.saved.accounts.length,0);
});

test('invalid ID-token nonce is rejected; identity-only login cannot infer',async t=>{
  const bad=await harness({badNonce:true});t.after(()=>bad.broker.close());await bad.broker.begin();assert.equal((await bad.callback()).status,400);assert.equal((await bad.broker.status()).accounts.length,0);
  const identity=await harness({identityOnly:true});t.after(()=>identity.broker.close());await identity.broker.begin();await identity.callback();
  const state=await identity.broker.status();assert.equal(state.accounts[0].planEnabled,false);
  await assert.rejects(identity.broker.credential(state.activeAccountId),/chatgpt_plan_permission_required/);
});

test('near-expiry concurrent requests rotate once; sign-out revokes and keeps registration without tokens',async t=>{
  const h=await harness({expires:1});t.after(()=>h.broker.close());await h.broker.begin();await h.callback();const {activeAccountId}=await h.broker.status();
  const credentials=await Promise.all([h.broker.credential(activeAccountId),h.broker.credential(activeAccountId)]);
  assert.equal(h.refreshes,1);assert.deepEqual(credentials.map(x=>x.apiKey),[rotatedAccess,rotatedAccess]);
  await h.broker.signOut({accountId:activeAccountId});assert.equal(h.revokes,1);
  assert.equal(JSON.stringify(h.saved).includes(rotatedAccess),false);assert.equal(JSON.stringify(h.saved).includes(rotatedRefresh),false);
  assert.equal(h.saved.accounts[0].clientId,'oaiapp_fixture');await assert.rejects(h.broker.credential(activeAccountId),/chatgpt_login_required/);
});

test('local fixture E2E signs in, discovers subscription models, completes Responses and keeps unrelated API credentials',async t=>{
  const h=await harness();t.after(()=>h.broker.close());const requests=[];
  const api=createAdvisorConnection({auth:h.broker,persistent:false,runtime:'local',backgroundEnabled:false,fetch:async(url,init)=>{
    requests.push({url,authorization:init.headers.Authorization,body:init.body?JSON.parse(init.body):null});
    if(url.startsWith('https://api.deepseek.com')){assert.equal(init.headers.Authorization,'Bearer independent-api-fixture');return Response.json({choices:[{message:{content:'API OK'}}]});}
    assert.equal(init.headers.Authorization,'Bearer ' + initialAccess);
    if(url==='https://api.openai.com/v1/models')return Response.json({models:[{slug:'plan-slug',display_name:'Plan model',visibility:'list'},{slug:'hidden',display_name:'Internal',visibility:'hidden'}]});
    assert.equal(url,'https://api.openai.com/v1/responses');const body=JSON.parse(init.body);assert.equal(body.store,false);assert.equal(body.stream,true);assert.equal(body.model,'plan-slug');assert.equal(Object.hasOwn(body,'max_output_tokens'),false);
    return new Response('data: '+JSON.stringify({type:'response.completed',response:{status:'completed',output:[{type:'message',content:[{type:'output_text',text:'Subscription OK'}]}],usage:{input_tokens:2,output_tokens:1,total_tokens:3}}})+'\n\n',{headers:{'Content-Type':'text/event-stream'}});
  }});t.after(()=>api.close());
  const apiRecord=await api.request({action:'configure',payload:{config:{providerId:'deepseek',model:'api-slug'},credential:'independent-api-fixture'}});
  assert.equal((await api.request({action:'authBegin'})).status,'pending');assert.equal(h.url.searchParams.get('client_id'),'dynamic_agent_client');assert.equal((await h.callback()).status,200);
  const auth=await api.request({action:'authStatus'});assert.equal(auth.status,'connected');assert.equal(auth.accounts[0].planEnabled,true);
  const config={providerId:'openai',authMode:'chatgpt',accountId:auth.activeAccountId,model:'plan-slug'};
  await api.request({action:'configure',payload:{config}});await api.request({action:'authSelect',payload:{accountId:auth.activeAccountId}});
  assert.deepEqual((await api.request({action:'listModels',payload:{config}})).models,[{id:'plan-slug',name:'Plan model'}]);
  assert.equal((await api.request({action:'chat',payload:{messages:[{role:'user',content:'Hello'}]}})).text,'Subscription OK');
  const state=await api.request({action:'status'});assert.equal(state.supportsSubscription,true);assert.equal(state.connections.length,2);assert.equal(JSON.stringify(state).includes(initialAccess),false);
  await api.request({action:'authSignOut',payload:{accountId:auth.activeAccountId}});assert.equal(h.revokes,1);
  await api.request({action:'selectConnection',payload:{connectionId:apiRecord.connectionId}});assert.equal((await api.request({action:'testConnection'})).ok,true);assert.equal(requests.at(-1).authorization,'Bearer independent-api-fixture');
  assert.equal((await api.request({action:'status'})).connections.length,1);
});
