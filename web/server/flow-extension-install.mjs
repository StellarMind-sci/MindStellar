import {spawn} from 'node:child_process';
import {access,realpath,lstat} from 'node:fs/promises';
import path from 'node:path';
import {openPath} from './native-shell.mjs';

// Only fixed browser executables and management URLs. No user-supplied path or URL.
export function createFlowExtensionInstaller({webRoot,platform=process.platform,env=process.env,exists=access,resolvePath=realpath,stat=lstat,openDirectory=openPath,launch=spawn}={}){
 return async ({browser}={})=>{
  if(platform!=='win32'||!['chrome','edge'].includes(browser))throw Error('flow_install_unavailable');
  const directory=path.resolve(webRoot,'browser-extension');
  if((await stat(directory)).isSymbolicLink()||await resolvePath(directory)!==directory)throw Error('flow_install_unavailable');
  await exists(path.join(directory,'manifest.json'));
  const suffix=browser==='edge'?['Microsoft','Edge','Application','msedge.exe']:['Google','Chrome','Application','chrome.exe'];
  let executable;
  for(const root of [env.ProgramFiles,env['ProgramFiles(x86)'],env.LOCALAPPDATA].filter(Boolean)){
   const candidate=path.join(root,...suffix);try{await exists(candidate);executable=candidate;break;}catch{}
  }
  if(!executable)throw Error('flow_install_unavailable');
  await openDirectory(directory);
  await new Promise((resolve,reject)=>{const child=launch(executable,[browser==='edge'?'edge://extensions/':'chrome://extensions/'],{shell:false,windowsHide:true,stdio:'ignore'});child.once('error',reject);child.once('spawn',()=>{child.unref();resolve();});});
  return {directory,browser,opened:true};
 };
}

