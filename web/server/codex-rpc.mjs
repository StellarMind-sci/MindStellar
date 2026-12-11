import {spawn} from 'node:child_process';
import {EventEmitter} from 'node:events';
import {mkdir,writeFile,lstat} from 'node:fs/promises';
import path from 'node:path';
import {AdvisorError} from '../modules/ai-provider-client.mjs';

const SETTINGS = [
 'cli_auth_credentials_store = "keyring"',
 'approval_policy = "on-request"', 'approvals_reviewer = "user"',
 'sandbox_mode = "read-only"', 'web_search = "disabled"',
 'project_doc_max_bytes = 0',
 '[features]', 'respect_system_proxy = true', 'shell_tool = false', 'unified_exec = false',
 'multi_agent = false', 'shell_snapshot = false', 'view_image = false',
 'apps = false', 'memories = false', 'plugins = false', 'remote_plugin = false'
].join('\n')+'\n';
export function codexEnvironment(home,environment=process.env){
 const allowed=new Set(['PATH','PATHEXT','SYSTEMROOT','WINDIR','TEMP','TMP','COMSPEC','USERPROFILE','HOME','APPDATA','LOCALAPPDATA','PROGRAMFILES','PROGRAMFILES(X86)','HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','NO_PROXY']);
 const env=Object.fromEntries(Object.entries(environment).filter(([key])=>allowed.has(key.toUpperCase())));
 env.CODEX_HOME=home;env.NO_PROXY='127.0.0.1,localhost,::1';return env;
}
export function codexFailure(error){
 // Project only known error categories. App Server error text may include private inputs.
 const info=error?.codexErrorInfo??error?.data?.codexErrorInfo;
 const status=info?.httpConnectionFailed?.httpStatusCode??info?.responseStreamConnectionFailed?.httpStatusCode;
 const text=typeof error?.message==='string'?error.message.toLowerCase():'';
 const code=info==='usageLimitExceeded'?'provider_quota_exhausted':
  info==='unauthorized'||status===401?'chatgpt_login_required':
  status===403?'provider_permission_denied':status===429?'provider_rate_limited':
  text.includes('keyring')||text.includes('credential store')?'codex_keyring_unavailable':
  text.includes('address already in use')||text.includes('port 1455')?'codex_login_port_busy':
  text.includes('model')&&(text.includes('not found')||text.includes('not supported'))?'provider_model_not_found':
  'codex_request_failed';
 return new AdvisorError(code,502);
}
export async function createCodexRpc({home,executable='codex.exe',spawnProcess=spawn,timeoutMs=45000,closeTimeoutMs=2000,signal}){
 signal?.throwIfAborted();
 home=path.resolve(home);
 await mkdir(path.join(home,'workspace'),{recursive:true,mode:0o700});
 if((await lstat(home)).isSymbolicLink()||(await lstat(path.join(home,'workspace'))).isSymbolicLink())throw new AdvisorError('codex_profile_invalid');
 const configPath=path.join(home,'config.toml');
 try{if((await lstat(configPath)).isSymbolicLink())throw new AdvisorError('codex_profile_invalid');}catch(error){if(error.code!=='ENOENT')throw error;}
 await writeFile(configPath,SETTINGS,{mode:0o600});
 if(/\.(cmd|bat|ps1)$/i.test(executable))throw new AdvisorError('codex_executable_invalid');
 const rpc=new EventEmitter(),pending=new Map();let sequence=0,buffer='',closing=false,dead=false;
 const child=spawnProcess(executable,['app-server','--listen','stdio://'],{
  cwd:path.join(home,'workspace'),env:codexEnvironment(home),windowsHide:true,stdio:['pipe','pipe','pipe'],shell:false
 });
 const fail=error=>{if(dead)return;dead=true;for(const item of pending.values()){item.cleanup();item.reject(error);}pending.clear();rpc.emit('failure',error);};
 const send=message=>{if(closing||dead||!child.stdin.writable)throw new AdvisorError('codex_process_closed');child.stdin.write(JSON.stringify(message)+'\n');};
 const retire=error=>{fail(error);child.kill();};
 rpc.request=(method,params={},options={})=>new Promise((resolve,reject)=>{
  const signal=options.signal;
  if(signal?.aborted){reject(new DOMException('Cancelled','AbortError'));return;}
  if(dead||closing){reject(new AdvisorError('codex_process_closed'));return;}
  const id=++sequence;
  const abort=()=>retire(new DOMException('Cancelled','AbortError'));
  const timer=setTimeout(()=>retire(new AdvisorError('codex_request_timeout')),options.timeoutMs??timeoutMs);
  const cleanup=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);};
  pending.set(id,{resolve,reject,cleanup});signal?.addEventListener('abort',abort,{once:true});
  try{send({id,method,params});}catch(error){cleanup();pending.delete(id);reject(error);}
 });
 rpc.respond=(id,result)=>send({id,result});
 rpc.respondError=(id)=>send({id,error:{code:-32601,message:'MindStellar does not authorize this operation'}});
 child.stdout.setEncoding('utf8');
 child.stdout.on('data',chunk=>{
  buffer+=chunk;if(Buffer.byteLength(buffer)>4*1024*1024){fail(new AdvisorError('codex_response_invalid'));child.kill();return;}
  let split;while((split=buffer.indexOf('\n'))>=0){
   const line=buffer.slice(0,split);buffer=buffer.slice(split+1);if(!line.trim())continue;
   try{
    const message=JSON.parse(line);
    if(message.method&&message.id!==undefined){
     if(message.method==='item/tool/call'&&rpc.listenerCount('request'))rpc.emit('request',message);
     else if(['item/commandExecution/requestApproval','item/fileChange/requestApproval'].includes(message.method))rpc.respond(message.id,{decision:'decline'});
     else if(['execCommandApproval','applyPatchApproval'].includes(message.method))rpc.respond(message.id,{decision:'denied'});
     else if(message.method==='item/permissions/requestApproval')rpc.respond(message.id,{permissions:{},scope:'turn'});
     else if(message.method==='mcpServer/elicitation/request')rpc.respond(message.id,{action:'decline',content:null});
     else rpc.respondError(message.id);
    }else if(message.id!==undefined){
     const item=pending.get(message.id);if(!item)continue;pending.delete(message.id);item.cleanup();
     if(message.error)item.reject(codexFailure(message.error));else item.resolve(message.result);
    }else if(message.method)rpc.emit('notification',message.method,message.params??{});
   }catch{fail(new AdvisorError('codex_response_invalid'));child.kill();return;}
  }
 });
 child.stderr.resume();child.stdin.on('error',()=>fail(new AdvisorError('codex_process_closed')));
 child.on('error',()=>fail(new AdvisorError('codex_not_found')));
 child.on('exit',()=>fail(new AdvisorError('codex_process_closed')));
 rpc.close=async()=>{
  if(closing)return;closing=true;fail(new AdvisorError('codex_process_closed'));
  if(child.exitCode!==null)return;
  await new Promise(resolve=>{const done=()=>{clearTimeout(timer);child.off('close',done);resolve();};const timer=setTimeout(()=>{child.kill();done();},closeTimeoutMs);child.once('close',done);child.stdin.end();});
 };
 Object.defineProperty(rpc,'closed',{get:()=>closing||dead});rpc.home=home;
 try{await rpc.request('initialize',{clientInfo:{name:'mindstellar_web',title:'知星 MindStellar',version:'1.0.0'},capabilities:{experimentalApi:true}},{signal});send({method:'initialized',params:{}});}
 catch(error){await rpc.close();throw error;}
 return rpc;
}

