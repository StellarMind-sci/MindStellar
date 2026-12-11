import {fileURLToPath} from 'node:url';
import {spawn,execFile} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname,basename} from 'node:path';

function bounded(promise,ms,message){
  let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),ms);})]).finally(()=>clearTimeout(timer));
}

let windowsShell='pwsh.exe';
// Includes PowerShell cold start and WMI scheduling under concurrent browser suites.
const windowsProcessTimeoutMs=15000;
// Keep creation times as well as PIDs so an unrelated process reusing a PID is never stopped.
async function windowsTree(profile,rootPid,known=[],terminate=false,startedAt,exitedAt,executeProcess=execFile){
  const script=String.raw`
$ErrorActionPreference='Stop'
$profile='PROFILE'
$rootId=ROOTPID
$rootStarted=[DateTime]::Parse('ROOTSTART').ToUniversalTime().Ticks
$rootEnded='ROOTEND'
$known=@(ConvertFrom-Json -InputObject 'KNOWN')
$items=@(Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,CreationDate,CommandLine,Name)
$owned=@($items | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($profile) -and ($_.ProcessId -eq $rootId -or $_.Name -in @('chrome.exe','chromium.exe','chrome_crashpad_handler.exe','msedge.exe','msedge_crashpad_handler.exe')) })
# A parent may exit before its first snapshot or before writing DevToolsActivePort.
# Only use its observed lifetime when the PID no longer identifies a live process.
if($rootEnded -and @($items | Where-Object { $_.ProcessId -eq $rootId }).Count -eq 0){
  $end=[DateTime]::Parse($rootEnded).ToUniversalTime().Ticks+[TimeSpan]::TicksPerMillisecond
  $owned+=@($items | Where-Object { $_.ParentProcessId -eq $rootId -and $_.CreationDate.ToUniversalTime().Ticks -ge $rootStarted -and $_.CreationDate.ToUniversalTime().Ticks -le $end })
}
foreach($entry in $known){$owned+=@($items | Where-Object { $_.ProcessId -eq $entry.id -and $_.CreationDate.ToUniversalTime().Ticks.ToString() -eq $entry.born })}
do {
  $before=$owned.Count
  $ids=@($owned | ForEach-Object ProcessId)
  $owned=@($owned+@($items | Where-Object { $ids -contains $_.ParentProcessId }) | Sort-Object ProcessId -Unique)
} while($before -ne $owned.Count)
# CIM can retain a terminated process while Windows has already signalled its handle.
# Keep the CIM PID/birth ownership guard, then consult the OS for liveness.
function Test-OwnedAlive($entry,$snapshot){
  if(@($snapshot | Where-Object { $_.ProcessId -eq $entry.id -and $_.CreationDate.ToUniversalTime().Ticks.ToString() -eq $entry.born }).Count -eq 0){return $false}
  $handle=$null
  try{$handle=[System.Diagnostics.Process]::GetProcessById([int]$entry.id);return !$handle.HasExited}
  catch [System.ArgumentException]{return $false}
  finally{if($handle){$handle.Dispose()}}
}
$identities=@($owned | ForEach-Object { @{id=$_.ProcessId;born=$_.CreationDate.ToUniversalTime().Ticks.ToString()} })
if(TERMINATE -and $identities.Count -gt 0){
  foreach($entry in ($identities | Sort-Object born -Descending)){
    $live=Get-CimInstance Win32_Process -Filter ('ProcessId='+$entry.id)
    if($live -and $live.CreationDate.ToUniversalTime().Ticks.ToString() -eq $entry.born){try{$null=Invoke-CimMethod -InputObject $live -MethodName Terminate}catch{}}
  }
  $deadline=[DateTime]::UtcNow.AddSeconds(1)
  do {
    $items=@(Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,CreationDate,CommandLine,Name)
    $remaining=@($identities | Where-Object { Test-OwnedAlive $_ $items })
    if($remaining.Count -eq 0){break}
    Start-Sleep -Milliseconds 50
  } while([DateTime]::UtcNow -lt $deadline)
  $identities=$remaining
}
ConvertTo-Json -Compress -InputObject @($identities)
`.replace('PROFILE',profile.replaceAll("'","''")).replace('ROOTPID',String(rootPid)).replace('ROOTSTART',startedAt.toISOString()).replace('ROOTEND',exitedAt?.toISOString()??'').replace('KNOWN',JSON.stringify(known).replaceAll("'","''")).replace('TERMINATE',terminate?'$true':'$false');
  const execute=exe=>new Promise((resolve,reject)=>{const started=Date.now();executeProcess(exe,['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{windowsHide:true,timeout:windowsProcessTimeoutMs},(error,output,stderr)=>{if(error){error.message='Windows owned-process '+(terminate?'termination':'snapshot')+' failed: '+JSON.stringify({code:error.code,killed:error.killed,signal:error.signal,durationMs:Date.now()-started,stderr});reject(error);}else resolve(output);});});
  let stdout;try{stdout=await execute(windowsShell);}catch(error){if(windowsShell!=='pwsh.exe'||error.code!=='ENOENT')throw error;windowsShell='powershell.exe';stdout=await execute(windowsShell);}
  const processes=JSON.parse(stdout.trim());if(terminate&&processes.length)throw new Error('Isolated Chrome process tree did not exit');return processes;
}

// Optional dependencies exercise startup failures without launching unrelated processes.
export async function startChrome({spawn:launch=spawn,execFile:executeProcess=execFile,fetch:request=globalThis.fetch,WebSocket:Socket=globalThis.WebSocket,startupTimeoutMs=15000,closeTimeoutMs=1000,profile:existingProfile,preserveProfile=false,executablePath,headless=true}={}){
  const profileRoot=resolve(tmpdir()),prefix='mindstellar-formal-qa-',profile=existingProfile?resolve(existingProfile):mkdtempSync(join(profileRoot,prefix));
  if(dirname(profile)!==profileRoot||!basename(profile).startsWith(prefix))throw new Error('Chrome profile boundary mismatch');
  let processHandle,socket,launchError,exited=false,resolveExit,closePromise,closing=false,sequence=0,rejectOpen,processTree=[],rootIdentity,processStartedAt,processExitedAt;
  const exit=new Promise(resolve=>resolveExit=resolve),pending=new Map(),exceptions=[],downloads=[];
  const markExited=()=>{exited=true;processExitedAt=new Date();resolveExit(true);};
  const rejectPending=()=>{for(const item of pending.values())item.reject(new Error('Isolated Chrome connection closed'));pending.clear();};
  const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
    if(closing||socket?.readyState!==1){reject(new Error('Isolated Chrome connection closed'));return;}
    const id=++sequence;pending.set(id,{resolve,reject});try{socket.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));}catch(error){pending.delete(id);reject(error);}
  });
  async function waitForExit(ms){
    if(!processHandle||exited)return true;let timer;try{return await Promise.race([exit,new Promise(resolve=>timer=setTimeout(()=>resolve(false),ms))]);}finally{clearTimeout(timer);}
  }
  function close(){return closePromise??=(async()=>{
    const windows=process.platform==='win32'&&Number.isInteger(processHandle?.pid);let shutdownError;
    // Snapshot descendants before Browser.close can make their parent disappear.
    if(windows)try{processTree=await windowsTree(profile,processHandle.pid,processTree,false,processStartedAt,processExitedAt,executeProcess);}catch(error){shutdownError=error;}
    const graceful=socket?.readyState===1?bounded(call('Browser.close'),closeTimeoutMs,'Chrome close timed out').catch(()=>{}):Promise.resolve();
    closing=true;await graceful;try{socket?.close();}catch{}rejectPending();
    try{
      if(windows&&shutdownError)throw shutdownError;
      await waitForExit(200);
      if(windows&&!shutdownError){
        const known=rootIdentity&&!processTree.some(p=>p.id===rootIdentity.id&&p.born===rootIdentity.born)?[...processTree,rootIdentity]:processTree;
        await windowsTree(profile,processHandle.pid,known,true,processStartedAt,processExitedAt,executeProcess);
        // A successful, birth-guarded Windows check proves the captured root and
        // every owned descendant exited, even if Node has not delivered 'exit'.
        if(rootIdentity)markExited();
      }
      if(processHandle&&!exited)processHandle.kill();
      if(!await waitForExit(3000))throw new Error('Isolated Chrome process did not exit');
    }catch(error){shutdownError??=error;}
    // Never delete a profile while its owning process might still be running.
    if(shutdownError)throw shutdownError;
    if(dirname(profile)!==profileRoot||!basename(profile).startsWith(prefix))throw new Error('Chrome profile cleanup boundary mismatch');
    if(!preserveProfile)await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100});
  })();}
  try{
    const executable=executablePath||process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
    if(existingProfile)await rm(join(profile,'DevToolsActivePort'),{force:true});
    processStartedAt=new Date();processHandle=launch(executable,[...(headless?['--headless=new']:['--window-size=1280,900']),'--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
    processHandle.once('exit',markExited);processHandle.on('error',error=>{launchError=error;if(!processHandle.pid)markExited();});
    if(process.platform==='win32'&&Number.isInteger(processHandle.pid)){processTree=await windowsTree(profile,processHandle.pid,[],false,processStartedAt,processExitedAt,executeProcess);rootIdentity=processTree.find(p=>p.id===processHandle.pid);}
    const portFile=join(profile,'DevToolsActivePort'),deadline=Date.now()+startupTimeoutMs;let port;
    while(!port&&Date.now()<deadline){
      if(launchError)throw launchError;if(exited)throw new Error('Isolated Chrome exited before startup');
      try{const candidate=readFileSync(portFile,'utf8').split('\n')[0];if(/^\d+$/.test(candidate)&&Number(candidate)>0&&Number(candidate)<=65535)port=candidate;}
      catch(error){if(!['ENOENT','EBUSY','EACCES'].includes(error.code))throw error;}
      if(!port)await new Promise(resolve=>setTimeout(resolve,Math.min(100,Math.max(1,deadline-Date.now()))));
    }
    if(launchError)throw launchError;if(!port)throw new Error('Isolated Chrome failed to start');
    const tabs=await bounded((async()=>{const response=await request('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(startupTimeoutMs)});if(!response.ok)throw new Error('Chrome DevTools HTTP request failed: '+response.status);return response.json();})(),startupTimeoutMs,'Chrome DevTools HTTP request timed out');
    const target=tabs.find(t=>t.type==='page');if(!target?.webSocketDebuggerUrl)throw new Error('Chrome DevTools page target missing');
    socket=new Socket(target.webSocketDebuggerUrl);
    socket.onclose=()=>{rejectPending();rejectOpen?.(new Error('Isolated Chrome connection closed'));};
    socket.onmessage=({data})=>{
      const message=JSON.parse(data);
      if(message.method==='Runtime.exceptionThrown')exceptions.push(message.params.exceptionDetails);
      if(message.method==='Browser.downloadWillBegin')downloads.push(message.params);
      if(message.id){const item=pending.get(message.id);pending.delete(message.id);if(item)message.error?item.reject(new Error(JSON.stringify(message.error))):item.resolve(message.result);}
    };
    await bounded(new Promise((resolve,reject)=>{rejectOpen=reject;socket.onopen=resolve;socket.onerror=event=>reject(event instanceof Error?event:event.error||new Error('Chrome WebSocket connection failed'));}),startupTimeoutMs,'Chrome WebSocket connection timed out');rejectOpen=null;
    const run=async expression=>{const output=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(output.exceptionDetails)throw new Error(JSON.stringify(output.exceptionDetails));return output.result.value;};
    const waitFor=async(expression,description=expression)=>{
      for(let i=0;i<120;i++){try{if(await run(expression))return;}catch(error){if(!/Inspected target navigated|Execution context was destroyed|Cannot find context/.test(error.message))throw error;}await new Promise(r=>setTimeout(r,50));}
      throw new Error('Timed out waiting for '+description);
  };

    for(const [method,params]of [['Runtime.enable',{}],['Page.enable',{}],['Network.enable',{}],['Browser.setDownloadBehavior',{behavior:'deny',eventsEnabled:true}],['Network.setBlockedURLs',{urls:['https://*','http://*']}],['Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false}]])await bounded(call(method,params),startupTimeoutMs,'Chrome CDP initialization timed out: '+method);
    return {call,run,waitFor,exceptions,downloads,profile,
      async click(selector){await run('(()=>{const el=document.querySelector('+JSON.stringify(selector)+');if(!el)throw new Error("Missing selector: "+'+JSON.stringify(selector)+');el.click()})()');},
      async fill(selector,value){await run('(()=>{const el=document.querySelector('+JSON.stringify(selector)+');el.value='+JSON.stringify(value)+';el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));})()');},
      async screenshot(path){await new Promise(r=>setTimeout(r,230));const shot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});mkdirSync(dirname(path instanceof URL?fileURLToPath(path):path),{recursive:true});writeFileSync(path,Buffer.from(shot.data,'base64'));},
      close
    };
  }catch(error){
    try{await close();}catch(cleanupError){
      if(error&&typeof error==='object'&&Object.isExtensible(error)&&!Object.hasOwn(error,'cleanupError'))Object.defineProperty(error,'cleanupError',{value:cleanupError});
      else throw new AggregateError([error,cleanupError],'Chrome startup and cleanup failed',{cause:error});
    }
    throw error;
  }
}
