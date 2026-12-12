import {warmupNativeShell} from './native-shell.mjs';
import {createKnowledgeFilesystem} from './knowledge-filesystem.mjs';
import {createLocalDirectoryHost} from './local-directory-host.mjs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {access} from 'node:fs/promises';
import {createPersonalServer} from './personal-server.mjs';
import {createDpapiVault} from './vault.mjs';
import {secureProviderFetch} from './network.mjs';
import {createCodexAccounts,createCodexProvider} from './codex-accounts.mjs';
import {createAdvisorConnection} from '../modules/ai-advisor-connection.mjs';
import {createProviderClient} from '../modules/ai-provider-client.mjs';
import {ADVISOR_ERRORS} from '../modules/ai-advisor-errors.mjs';

const directory=path.dirname(fileURLToPath(import.meta.url));
export async function findCodexExecutable(){
 if(process.env.MINDSTELLAR_CODEX_PATH)return process.env.MINDSTELLAR_CODEX_PATH;
 const candidates=[
  path.join(process.env.LOCALAPPDATA??'','Programs','OpenAI','Codex','bin','codex.exe'),
  ...(process.env.PATH??'').split(path.delimiter).filter(Boolean).map(p=>path.join(p,'codex.exe'))
 ];
 for(const candidate of candidates){try{await access(candidate);return candidate;}catch{}}
 return 'codex.exe';
}
export function openBrowser(url,spawnProcess=spawn){
 const parsed=new URL(url);
 if(!(['auth.openai.com','chatgpt.com','auth0.openai.com'].includes(parsed.hostname)&&parsed.protocol==='https:')&&!(parsed.hostname==='127.0.0.1'&&parsed.protocol==='http:'))throw new Error('browser_url_invalid');
 return new Promise((resolve,reject)=>{
  const child=spawnProcess('rundll32.exe',['url.dll,FileProtocolHandler',parsed.href],{windowsHide:true,stdio:'ignore',shell:false});
  child.once('error',reject);child.once('spawn',()=>{child.unref();resolve();});
 });
}
export async function startWebServer({
 dataDir=process.env.MINDSTELLAR_DATA_DIR??path.join(process.env.LOCALAPPDATA??os.homedir(),'MindStellarWeb'),
 port=Number(process.env.MINDSTELLAR_PORT??18765),open=false,auth:providedAuth,provider:providedProvider,vault:providedVault,searchWeb,downloadDocument,knowledgeFilesystem:providedFilesystem,localDirectory:providedDirectory
}={}){
 if(process.platform!=='win32'&&!providedVault)throw new Error('当前版本使用 Windows 安全凭据存储。');
 const auth=providedAuth??createCodexAccounts({
  root:path.join(dataDir,'codex-profiles'),vault:createDpapiVault({dataDir:path.join(dataDir,'accounts')}),
  executable:await findCodexExecutable(),openBrowser
 });
 const provider=providedProvider??createCodexProvider({auth,fallback:createProviderClient({fetch:secureProviderFetch})});
 const connection=createAdvisorConnection({auth,provider,fetch:secureProviderFetch,vault:providedVault??createDpapiVault({dataDir:path.join(dataDir,'connections')}),persistent:true,runtime:'local-web'});
 let server;
 try{
  await connection.request({action:'status'});
  server=await createPersonalServer({connection:{async request(message){
   const result=await connection.request(message);
   return message.action==='status'?{...result,webEntryUrl:server?.entryUrl,authProvider:'codex-app-server'}:result;
  }},webRoot:path.resolve(directory,'..'),port,knowledgeFilesystem:providedFilesystem===false?undefined:providedFilesystem??createKnowledgeFilesystem({dataDir}),localDirectory:providedDirectory===false?undefined:providedDirectory??(process.platform==='win32'?createLocalDirectoryHost({dataDir}):undefined),...(searchWeb?{searchWeb}:{}),...(downloadDocument?{downloadDocument}:{})});
 }catch(error){await connection.close();throw error;}
 let closing;
 const close=()=>closing??=(async()=>{await server.close();await connection.close();})();
 if(!providedAuth)void warmupNativeShell().catch(()=>{});
 if(open)try{await openBrowser(server.entryUrl);}catch{console.error('浏览器未自动打开，请使用上方本机地址。');}
 return {entryUrl:server.entryUrl,close};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const server=await startWebServer({open:process.argv.includes('--open')});
  console.log('知星网页版已启动：'+server.entryUrl);
  console.log('ChatGPT 使用 Codex App Server 独立登录；关闭服务后模型连接暂停。');
  for(const event of ['SIGINT','SIGTERM'])process.once(event,()=>{void server.close().then(()=>process.exit(0));});
 }catch(error){console.error(ADVISOR_ERRORS[error.code??error.message]??'网页版服务启动失败，请检查端口 18765 是否被占用及安全存储是否可用。');process.exitCode=1;}
}
