import { spawn } from 'node:child_process';
import { mkdtempSync,existsSync,readFileSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
export async function startChrome() {
  const profile=mkdtempSync(join(tmpdir(),'mindstellar-formal-qa-'));
  const executable=process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const processHandle=spawn(executable,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
  const portFile=join(profile,'DevToolsActivePort');
  let port;
  for(let i=0;i<150&&!port;i++){
    try{const candidate=readFileSync(portFile,'utf8').split('\n')[0];if(/^\d+$/.test(candidate)&&Number(candidate)>0)port=candidate;}
    catch(error){if(!['ENOENT','EBUSY','EACCES'].includes(error.code)){processHandle.kill();throw error;}}
    if(!port)await new Promise(r=>setTimeout(r,100));
  }
  if(!port){processHandle.kill();throw new Error('Isolated Chrome failed to start');}
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let sequence=0;const pending=new Map(),exceptions=[],downloads=[];
  socket.onclose=()=>{for(const item of pending.values())item.reject(new Error('Isolated Chrome connection closed'));pending.clear();};
  socket.onmessage=({data})=>{
    const message=JSON.parse(data);
    if(message.method==='Runtime.exceptionThrown')exceptions.push(message.params.exceptionDetails);
    if(message.method==='Browser.downloadWillBegin')downloads.push(message.params);
    if(message.id){const item=pending.get(message.id);pending.delete(message.id);if(item)message.error?item.reject(new Error(JSON.stringify(message.error))):item.resolve(message.result);}
  };
  const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
  const run=async expression=>{const output=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(output.exceptionDetails)throw new Error(JSON.stringify(output.exceptionDetails));return output.result.value;};
  const waitFor=async(expression,description=expression)=>{
    for(let i=0;i<120;i++){if(await run(expression))return;await new Promise(r=>setTimeout(r,50));}
    throw new Error('Timed out waiting for '+description);
  };
  await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
  await call('Browser.setDownloadBehavior',{behavior:'deny',eventsEnabled:true});
  await call('Network.setBlockedURLs',{urls:['https://*','http://*']});
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  return {call,run,waitFor,exceptions,downloads,profile,
    async click(selector){await run('(()=>{const el=document.querySelector('+JSON.stringify(selector)+');if(!el)throw new Error("Missing selector: "+'+JSON.stringify(selector)+');el.click()})()');},
    async fill(selector,value){await run('(()=>{const el=document.querySelector('+JSON.stringify(selector)+');el.value='+JSON.stringify(value)+';el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));})()');},
    async screenshot(path){await new Promise(r=>setTimeout(r,230));const shot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(path,Buffer.from(shot.data,'base64'));},
    async close(){try{await call('Browser.close');}catch{}socket.close();processHandle.kill();}
  };
}
