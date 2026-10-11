import { mkdir, readFile, writeFile, rename, unlink, lstat } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

// Windows current-user DPAPI, invoked via inbox PowerShell. No packages and no plaintext fallback.
const PREFIX = "Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $e=[Text.Encoding]::UTF8.GetBytes('MindStellar.Advisor.v1'); ";
function dpapi(input, operation) {
  if (process.platform!=='win32') return Promise.reject(new Error('windows_dpapi_required'));
  const script = PREFIX + `$r=[Security.Cryptography.ProtectedData]::${operation}($b,$e,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($r))`;
  return new Promise((resolve,reject)=>{
    const child=spawn('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:['pipe','pipe','pipe']});
    let output=''; const timer=setTimeout(()=>{child.kill();reject(new Error('vault_unavailable'));},15000);
    child.stdout.on('data',c=>{output+=c; if(output.length>8*1024*1024) child.kill();});
    child.stderr.resume(); child.on('error',()=>{clearTimeout(timer);reject(new Error('vault_unavailable'));});
    child.on('close',code=>{clearTimeout(timer);if(code!==0)reject(new Error('vault_unavailable'));else resolve(Buffer.from(output.trim(),'base64'));});
    child.stdin.on('error',()=>{}); child.stdin.end(input.toString('base64'));
  });
}
export function createDpapiVault({ dataDir = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(),'AppData','Local'), 'MindStellar','Advisor') } = {}) {
  const directory=path.resolve(dataDir), filename=path.join(directory,'advisor.dpapi'), temporary=path.join(directory,'advisor.dpapi.tmp');
  let chain=Promise.resolve();
  const serial = action => { const result=chain.then(action);chain=result.catch(()=>{});return result; };
  async function check() {
    await mkdir(directory,{recursive:true,mode:0o700});
    const stat=await lstat(directory);if(stat.isSymbolicLink())throw new Error('vault_path_invalid');
    for(const file of [filename,temporary])try{if((await lstat(file)).isSymbolicLink())throw new Error('vault_path_invalid');}catch(e){if(e.code!=='ENOENT')throw e;}
  }
  return Object.freeze({
    save(value) { return serial(async()=>{
      await check();const plaintext=Buffer.from(JSON.stringify(value));
      try {const encrypted=await dpapi(plaintext,'Protect');await writeFile(temporary,encrypted,{mode:0o600,flag:'w'});await rename(temporary,filename);}finally{plaintext.fill(0);}
    }); },
    load() { return serial(async()=>{
      await check();let encrypted;try{encrypted=await readFile(filename);}catch(e){if(e.code==='ENOENT')return null;throw new Error('vault_unavailable');}
      const plaintext=await dpapi(encrypted,'Unprotect');try{return JSON.parse(plaintext.toString('utf8'));}finally{plaintext.fill(0);}
    }); },
    clear() { return serial(async()=>{
      await check();for(const file of [filename,temporary])try{await unlink(file);}catch(e){if(e.code!=='ENOENT')throw new Error('vault_clear_failed');}
    }); }
  });
}

