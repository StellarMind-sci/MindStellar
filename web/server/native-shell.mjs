import {spawn} from 'node:child_process';
import {access,mkdir,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {AdvisorError} from '../modules/ai-provider-client.mjs';

const sourcePath=fileURLToPath(new URL('./native-shell.cs',import.meta.url));
let compilation;
function run(executable,args,{input,timeout=15000,signal}={}) {
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(new AdvisorError('cancelled'));return;}
  const child=spawn(executable,args,{windowsHide:true,shell:false,stdio:['pipe','pipe','pipe']});let output='',errors='',settled=false;
  const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);error?reject(error):resolve(value);};
  const abort=()=>{child.kill();finish(new AdvisorError('cancelled'));};
  const timer=setTimeout(()=>{child.kill();finish(new AdvisorError('native_shell_timeout'));},timeout);
  signal?.addEventListener('abort',abort,{once:true});
  child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');
  child.stdout.on('data',chunk=>{output+=chunk;if(output.length>1024*1024){child.kill();finish(new AdvisorError('native_shell_failed'));}});
  child.stderr.on('data',chunk=>{if(errors.length<8192)errors+=chunk;});
  child.once('error',()=>finish(new AdvisorError('native_shell_unavailable')));
  child.once('close',code=>finish(code===0?null:new AdvisorError('native_shell_failed'),output));
  child.stdin.on('error',()=>{});child.stdin.end(input??'');
 });
}
export function warmupNativeShell(){
 if(process.platform!=='win32')return Promise.reject(new AdvisorError('native_shell_unavailable'));
 if(!compilation)compilation=(async()=>{
  const source=await readFile(sourcePath);const digest=createHash('sha256').update(source).digest('hex').slice(0,24);
  const directory=path.join(os.tmpdir(),'MindStellar-native',digest);const executable=path.join(directory,'MindStellar-native.exe');
  try{await access(executable);return executable;}catch{}
  await mkdir(directory,{recursive:true});
  const framework=path.join(process.env.WINDIR??'C:\\Windows','Microsoft.NET','Framework64','v4.0.30319');
  await run(path.join(framework,'csc.exe'),['/nologo','/target:exe','/optimize+','/out:'+executable,'/reference:System.Windows.Forms.dll','/reference:System.Web.Extensions.dll',sourcePath],{timeout:30000});
  return executable;
 })().catch(error=>{compilation=null;throw error;});
 return compilation;
}
async function invoke(operation,options={}){
 if(options.signal?.aborted)throw new AdvisorError('cancelled');
 const executable=await warmupNativeShell();
 const output=await run(executable,[],{input:JSON.stringify({operation,path:options.path,selectFile:options.selectFile}),signal:options.signal,timeout:operation.startsWith('choose')?10*60*1000:15000});
 let response;try{response=JSON.parse(output.replace(/^\uFEFF/,''));}catch{throw new AdvisorError('native_shell_failed');}
 if(!response.ok)throw new AdvisorError('native_shell_failed');return response.result;
}
export const chooseDirectory=(options={})=>invoke('chooseDirectory',options);
export const chooseFiles=(options={})=>invoke('chooseFiles',options);
export const openPath=(filename,options={})=>invoke('open',{...options,path:path.resolve(filename)});
export const revealPath=(filename,options={})=>invoke('reveal',{...options,path:path.resolve(filename)});
