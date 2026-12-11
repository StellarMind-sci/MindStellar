import {getProvider,normalizeProviderConfig} from './ai-provider-catalog.mjs';
import {AdvisorError} from './ai-provider-client.mjs';

const clone=value=>structuredClone(value);
const matches=(a,b)=>a&&b&&['providerId','protocol','region','baseUrl','authMode','accountId'].every(key=>a[key]===b[key]);
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);

/** One encrypted vault, independently addressed credential records. No browser persistence. */
export function createConnectionRegistry(options,createSingle){
 let memory=null,root={version:2,activeConnectionId:null,records:[]},closed=false,installed=true;
 const vault=options.vault??{load:async()=>clone(memory),save:async value=>{memory=clone(value);},clear:async()=>{memory=null;}};
 let writes=Promise.resolve(),commands=Promise.resolve();const engines=new Map(),creating=new Set(),retiring=new Set();
 const cancelled=()=>new DOMException('Cancelled','AbortError');
 const row=id=>root.records.find(item=>item.connectionId===id);
 const serial=operation=>{const result=commands.then(operation);commands=result.catch(()=>{});return result;};
 function persist(change){const result=writes.then(async()=>{const next=clone(root);change(next);await vault.save(next);root=next;});writes=result.catch(()=>{});return result;}
 const ready=(async()=>{
  const saved=await vault.load();
  if(saved?.version===2&&Array.isArray(saved.records)){
   const ids=new Set();
   for(const item of saved.records){if(!validId(item.connectionId)||ids.has(item.connectionId)||!item.record?.config)throw new AdvisorError('vault_unavailable');normalizeProviderConfig(item.record.config);ids.add(item.connectionId);}
   root=clone(saved);root.activeConnectionId=row(saved.activeConnectionId)?saved.activeConnectionId:root.records[0]?.connectionId??null;
  }else if(saved?.config){
   const connectionId=crypto.randomUUID();normalizeProviderConfig(saved.config);
   root={version:2,activeConnectionId:connectionId,records:[{connectionId,record:clone(saved),models:[],modelsObservedAt:null}]};await vault.save(clone(root));
  }
 })();
 // Engine close must not close a shared, multi-account authorization controller.
 const auth=options.auth?{...options.auth,close:async()=>{}}:null;
 function engine(id){
  if(retiring.has(id))throw cancelled();
  if(!engines.has(id))engines.set(id,createSingle({...options,auth,backgroundEnabled:id===root.activeConnectionId,vault:{
   load:async()=>clone(row(id)?.record??null),
   save:(value,write={})=>persist(next=>{
    if(closed||retiring.has(id))throw cancelled();
    let item=next.records.find(item=>item.connectionId===id);
    if(!item){if(!write.create||!creating.has(id))throw cancelled();item={connectionId:id,models:[],modelsObservedAt:null};next.records.push(item);}
    if(item.record&&!matches(item.record.config,value.config)){item.models=[];item.modelsObservedAt=null;}
    item.record=clone(value);if(write.activate)next.activeConnectionId=id;
   }),
   clear:()=>persist(next=>{next.records=next.records.filter(item=>item.connectionId!==id);if(next.activeConnectionId===id)next.activeConnectionId=next.records[0]?.connectionId??null;})
  }}));
  return engines.get(id);
 }
 async function activate(id){if(!row(id)||retiring.has(id))throw cancelled();if(root.activeConnectionId!==id)await persist(next=>{next.activeConnectionId=id;});for(const [key,value] of engines)value.setActive(key===id);}
 function resolve(payload){
  const id=payload.connectionId??payload.config?.connectionId;
  if(id!==undefined){if(!validId(id)||!row(id))throw new AdvisorError('configuration_mismatch');if(retiring.has(id))throw cancelled();if(payload.config&&!matches(row(id).record.config,normalizeProviderConfig(payload.config)))throw new AdvisorError('configuration_mismatch');return id;}
  if(payload.config){const config=normalizeProviderConfig(payload.config),items=root.records.filter(item=>matches(item.record.config,config));if(items.length!==1)throw new AdvisorError('configuration_mismatch');if(retiring.has(items[0].connectionId))throw cancelled();return items[0].connectionId;}
  if(!root.activeConnectionId)throw new AdvisorError('not_configured');return root.activeConnectionId;
 }
 async function metadata(){
  return Promise.all(root.records.map(async item=>{
   const state=engines.has(item.connectionId)?await engines.get(item.connectionId).request({action:'status'}):{configured:true,connected:false,connectionStatus:'configured',error:null};
   return {connectionId:item.connectionId,config:{...clone(item.record.config),connectionId:item.connectionId},label:getProvider(item.record.config.providerId)?.name??item.record.config.providerId,models:clone(item.models??[]),modelsObservedAt:item.modelsObservedAt??null,credentialStored:Boolean(options.persistent&&(item.record.credential?.apiKey||item.record.config.authMode==='chatgpt')),connectionStatus:state.connectionStatus,connected:state.connected,error:state.error,diagnostic:state.diagnostic??null};
  }));
 }
 async function status(){
  const connections=await metadata(),active=connections.find(item=>item.connectionId===root.activeConnectionId);
  const state=active?await engine(active.connectionId).request({action:'status'}):{runtimeAvailable:true,runtime:options.runtime??'browser',configured:false,connected:false,connectionStatus:'disconnected',error:null,backgroundRunning:false,supportsSubscription:Boolean(options.auth)};
  return {...state,installed,config:active?.config??null,connections,activeConnectionId:root.activeConnectionId};
 }
 async function remove(id,disconnect=true){
  const value=disconnect?engine(id):engines.get(id);if(value)await value.request({action:'status'});
  retiring.add(id);let result={};
  try{
   if(disconnect)result=await value.request({action:'disconnect'});
   else await persist(next=>{next.records=next.records.filter(item=>item.connectionId!==id);if(next.activeConnectionId===id)next.activeConnectionId=next.records[0]?.connectionId??null;});
   await engines.get(id)?.close();engines.delete(id);for(const [key,connection] of engines)connection.setActive(key===root.activeConnectionId);return result;
  }catch(error){retiring.delete(id);await engines.get(id)?.close().catch(()=>{});engines.delete(id);throw error;}
 }
 async function request({action,payload={}}={}){
  await ready;if(closed)throw new AdvisorError('advisor_runtime_closed');
  if(typeof action!=='string'||!payload||typeof payload!=='object'||Array.isArray(payload))throw new AdvisorError('request_invalid');
  if(payload.signal?.aborted)throw new DOMException('Cancelled','AbortError');
  if(action==='status')return status();
  if(action==='connections')return {connections:await metadata(),activeConnectionId:root.activeConnectionId};
  if(action==='configure')return serial(async()=>{
   const config=normalizeProviderConfig(payload.config),requested=payload.config?.connectionId;
   if(requested!==undefined&&(!validId(requested)||!row(requested)))throw new AdvisorError('configuration_mismatch');
   const hasKey=typeof payload.credential==='string'?Boolean(payload.credential):Boolean(payload.credential?.apiKey);
   const candidates=requested===undefined&&!hasKey?root.records.filter(item=>matches(item.record.config,config)):[];
   if(candidates.length>1)throw new AdvisorError('configuration_mismatch');
   const id=requested??candidates[0]?.connectionId??crypto.randomUUID(),isNew=!row(id);if(isNew)creating.add(id);
   try{const result=await engine(id).request({action,payload:{...payload,config}});installed=true;await activate(id);return {...result,connectionId:id,config:{...result.config,connectionId:id}};}
   catch(error){if(isNew&&!row(id)){await engines.get(id)?.close().catch(()=>{});engines.delete(id);}throw error;}
   finally{creating.delete(id);}
  });
  if(action==='selectConnection')return serial(async()=>{
   const id=resolve({connectionId:payload.connectionId}),item=row(id);
   if(payload.model!==undefined&&payload.model!==item.record.config.model){normalizeProviderConfig({...item.record.config,model:payload.model});await engine(id).request({action:'selectModel',payload:{model:payload.model,signal:payload.signal}});}
   await activate(id);return status();
  });
  if(action==='disconnect')return serial(async()=>{const id=resolve(payload);await remove(id);return {connected:false,...await status()};});
  if(action==='uninstall')return serial(async()=>{
   let remoteRevocationConfirmed=true;
   for(const id of root.records.map(item=>item.connectionId)){const subscription=row(id)?.record.config.authMode==='chatgpt',result=await remove(id);if(subscription&&result.remoteRevocationConfirmed!==true)remoteRevocationConfirmed=false;}
   if(options.auth){await options.auth.cancel?.();for(const account of (await options.auth.status()).accounts){const result=await options.auth.signOut({accountId:account.id});if(result?.remoteRevocationConfirmed!==true)remoteRevocationConfirmed=false;}}
   await vault.clear();root={version:2,activeConnectionId:null,records:[]};installed=false;return {connected:false,uninstalled:true,credentialsRevoked:true,remoteRevocationConfirmed};
  });
  if(action.startsWith('auth')){
   if(!options.auth)throw new AdvisorError('chatgpt_runtime_required');
   if(action==='authBegin')return options.auth.begin(payload);if(action==='authStatus')return options.auth.status(payload);if(action==='authCancel')return options.auth.cancel(payload);
   if(action==='authSelect')return serial(async()=>{const result=await options.auth.select(payload),item=root.records.find(item=>item.record.config.authMode==='chatgpt'&&item.record.config.accountId===payload.accountId);if(item)await activate(item.connectionId);return result;});
   if(action==='authSignOut')return serial(async()=>{const accountId=payload.accountId??(await options.auth.status()).activeAccountId,result=await options.auth.signOut({...payload,accountId});for(const id of root.records.filter(item=>item.record.config.authMode==='chatgpt'&&item.record.config.accountId===accountId).map(item=>item.connectionId))await remove(id,false);return result;});
   throw new AdvisorError('action_unsupported');
  }
  if(action==='modelCatalog'){
   if(payload.refresh)for(const id of root.records.map(item=>item.connectionId))try{await request({action:'listModels',payload:{connectionId:id,signal:payload.signal}});}catch(error){if(error.name==='AbortError')throw error;}
   const groups=[];
   for(const item of root.records){const config=item.record.config;let group=groups.find(group=>group.providerId===config.providerId);if(!group){group={providerId:config.providerId,name:getProvider(config.providerId)?.name??config.providerId,models:[]};groups.push(group);}const models=item.models?.length?item.models:config.model?[{id:config.model,name:config.model,source:'manual'}]:[];for(const model of models)group.models.push({...clone(model),connectionId:item.connectionId,connectionLabel:config.authMode==='chatgpt'?'ChatGPT 套餐':config.region==='cn'?'中国区 API':'API / 本地',observedAt:item.modelsObservedAt??null});}
   return {groups,activeConnectionId:root.activeConnectionId};
  }
  const id=resolve(payload),result=await engine(id).request({action,payload});
  if(action==='listModels')await persist(next=>{const item=next.records.find(item=>item.connectionId===id);if(!item)return;item.models=(result.models??result??[]).filter(model=>typeof model==='string'||typeof model?.id==='string').map(model=>typeof model==='string'?{id:model,name:model}:{id:model.id,name:String(model.name??model.id),source:'discovered'});item.modelsObservedAt=new Date().toISOString();});
  return result;
 }
 return Object.freeze({request,async close(){closed=true;await ready;await commands;for(const value of engines.values())await value.close();await writes;await options.auth?.close();}});
}
