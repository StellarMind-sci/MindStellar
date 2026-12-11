import {validatePluginPackage,parsePluginPackage,sha256Text,PLUGIN_PACKAGE_MAX_BYTES,PluginPackageError} from './plugin-packages.mjs';

const messages={
 community_login_required:'请先登录账号再操作公开插件。',
 community_confirmation_required:'请先确认将此插件公开给所有用户。',
 community_identity_taken:'此插件标识已由其他作者使用，请修改插件标识后再发布。',
 community_not_owner:'只有发布此插件的账号可以修改或撤回。',
 community_conflict:'公开版本已变化，请刷新市场后重试。',
 community_not_found:'此插件已撤回或不存在，请刷新市场。',
 community_invalid_package:'插件包格式不正确，请检查后重新发布。',
 community_package_too_large:'插件包超过 32 MB，请缩小后再发布。',
 community_integrity_mismatch:'插件校验失败，请刷新后重新下载。',
 community_quota_exceeded:'公开插件最多 50 个、合计 128 MB，请缩小插件包后重试。',
 community_invalid_request:'插件请求无效，请刷新后重试。',
 community_unavailable:'公开插件市场尚未开放，请稍后再试。',
 session_changed:'账号已切换，请重新操作。'
};
function fail(code){const error=new Error(messages[code]);error.code=code;throw error;}
function safeError(error){
 if(error?.name==='AbortError'||error instanceof PluginPackageError)return error;
 const code=Object.keys(messages).find(key=>error?.code===key||error?.message===key);
 if(code){const result=new Error(messages[code]);result.code=code;return result;}
 if(['PGRST202','42883'].includes(error?.code)){const result=new Error(messages.community_unavailable);result.code='community_unavailable';return result;}
 return new Error('暂时无法连接公开插件市场，请检查网络并刷新后重试。');
}
function id(value){if(typeof value!=='string'||value.length>64||!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(value))fail('community_invalid_request');return value;}
function digest(value){if(typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value))fail('community_invalid_request');return value;}
function item(value){
 if(!value||typeof value.name!=='string'||typeof value.version!=='string'||typeof value.description!=='string'
 ||!Array.isArray(value.tags)||value.tags.some(tag=>typeof tag!=='string')||!Number.isInteger(value.bytes)||value.bytes<1||value.bytes>PLUGIN_PACKAGE_MAX_BYTES
 ||typeof value.isOwner!=='boolean'||typeof value.published!=='boolean'||!Number.isFinite(Date.parse(value.publishedAt))||!Number.isFinite(Date.parse(value.updatedAt)))fail('community_invalid_request');
 return {id:id(value.id),name:value.name,version:value.version,description:value.description,tags:[...value.tags],sha256:digest(value.sha256),bytes:value.bytes,
  publishedAt:value.publishedAt,updatedAt:value.updatedAt,isOwner:value.isOwner,published:value.published};
}
const abort=signal=>{if(signal?.aborted)throw new DOMException('安装已取消','AbortError');};

// Capture the selected account before any asynchronous validation or hashing.
export function createCommunityPlugins({getContext}={}){
 const run=async(authenticated,work)=>{try{const context=getContext?.(authenticated);if(!context)fail('community_unavailable');return await work(context);}catch(error){throw safeError(error);}};
 return {
  list({mine=false,limit=50,after=''}={}){return run(mine,async context=>{
   if(typeof mine!=='boolean'||!Number.isInteger(limit)||limit<1||limit>100||typeof after!=='string'||after.length>64)fail('community_invalid_request');
   const data=await context.request('community_plugin_catalog',{p_mine:mine,p_limit:limit,p_after:after});
   if(!Array.isArray(data?.items)||data.items.length>limit||typeof data.nextCursor!=='string')fail('community_invalid_request');
   if(data.nextCursor)id(data.nextCursor);
   return {items:data.items.map(item),nextCursor:data.nextCursor};
  });},
  publish(pkg,{confirmPublic=false,expectedSha256}={}){return run(true,async context=>{
   if(confirmPublic!==true)fail('community_confirmation_required');
   const value=validatePluginPackage(pkg),text=JSON.stringify(value),hash=await sha256Text(text);
   const saved=item(await context.request('community_plugin_publish',{p_package_text:text,p_sha256:hash,p_confirm_public:true,p_expected_sha256:expectedSha256===undefined?null:digest(expectedSha256)}));
   if(saved.id!==value.manifest.id||saved.sha256!==hash||!saved.isOwner||!saved.published)fail('community_invalid_request');
   return saved;
  });},
  withdraw(pluginId,{expectedSha256}={}){return run(true,async context=>{
   const key=id(pluginId),saved=item(await context.request('community_plugin_withdraw',{p_id:key,p_expected_sha256:digest(expectedSha256)}));
   if(saved.id!==key||!saved.isOwner||saved.published)fail('community_invalid_request');return saved;
  });},
  download(pluginId,{expectedSha256,signal}={}){return run(false,async context=>{
   abort(signal);const key=id(pluginId),hash=digest(expectedSha256);
   const result=await context.request('community_plugin_download',{p_id:key,p_expected_sha256:hash},{signal});
   abort(signal);
   if(typeof result?.packageText!=='string'||new TextEncoder().encode(result.packageText).byteLength>PLUGIN_PACKAGE_MAX_BYTES)fail('community_invalid_package');
   if(result.sha256!==hash||await sha256Text(result.packageText)!==hash)fail('community_integrity_mismatch');
   abort(signal);return parsePluginPackage(result.packageText,{expectedId:key});
  });}
 };
}

export function createCommunityContext({client,owner=null,assertCurrent=()=>{}}){
 assertCurrent();
 return {async request(name,args,{signal}={}){
  assertCurrent();abort(signal);
  if(owner){const result=await client.auth.getSession();if(result.error)throw result.error;
   if(result.data?.session?.user?.id!==owner)fail('session_changed');}
  assertCurrent();abort(signal);
  let query=client.rpc(name,args);if(signal)query=query.abortSignal(signal);
  const result=await query;assertCurrent();abort(signal);
  if(result.error)throw result.error;return result.data;
 }};
}
