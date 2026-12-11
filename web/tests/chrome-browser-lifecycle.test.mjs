import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {spawn,execFile} from 'node:child_process';
import {mkdtempSync,writeFileSync,existsSync} from 'node:fs';
import {rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {startChrome} from './helpers/chrome-browser.mjs';
const remove=path=>rm(path,{recursive:true,force:true,maxRetries:10,retryDelay:100});
async function ownedProcesses(profile,known=[]){
 if(process.platform!=='win32')return [];
 const value=profile.replaceAll("'","''"),ids=known.map(Number).join(',');
 const command='$items=@(Get-CimInstance Win32_Process -Filter "Name=\'chrome.exe\' OR Name=\'node.exe\'" -Property ProcessId,ParentProcessId,CommandLine);$owned=@('+ids+');$owned+=@($items | Where-Object { $_.CommandLine -and $_.CommandLine.Contains(\''+value+'\') } | ForEach-Object ProcessId);do{$before=$owned.Count;$owned=@($owned+@($items | Where-Object { $owned -contains $_.ParentProcessId } | ForEach-Object ProcessId) | Select-Object -Unique)}while($before -ne $owned.Count);ConvertTo-Json -Compress -InputObject @($items | Where-Object { $owned -contains $_.ProcessId } | ForEach-Object ProcessId)';
 const execute=exe=>promisify(execFile)(exe,['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,timeout:10000});
 let result;try{result=await execute('pwsh.exe');}catch(error){if(error.code!=='ENOENT')throw error;result=await execute('powershell.exe');}const {stdout}=result;
 return JSON.parse(stdout.trim());
}
// Real-process cases include several bounded Windows WMI snapshots; allow their combined budget.
 test('normal real Chrome closes and removes its own profile while keeping screenshots',{timeout:60000},async()=>{
 let browser,closed=false;
 try{
  browser=await startChrome();
  await browser.run('document.body.innerHTML="<input id=field><button id=action>测试</button>";document.querySelector("#action").onclick=()=>document.body.dataset.clicked="1"');
  await browser.fill('#field','输入');await browser.click('#action');await browser.waitFor('document.body.dataset.clicked==="1"');assert.equal(await browser.run('document.querySelector("#field").value'),'输入');
  const shot=fileURLToPath(new URL('../../tmp/chrome-lifecycle-proof.png',import.meta.url));await browser.screenshot(shot);const processes=await ownedProcesses(browser.profile);assert.ok(processes.length>1,'capture the live Chrome process tree');await browser.close();closed=true;
  assert.equal(existsSync(browser.profile),false,'normal close must reclaim its profile');assert.ok((await readFile(shot)).length>100);assert.equal((await ownedProcesses(browser.profile,processes)).length,0);await browser.close();
 }finally{if(!closed)await browser?.close();if(browser?.profile)await remove(browser.profile);}
});
function simulated({spawnError,noPort,httpError,socketError,cdpError,hangClose,throwSpawn,killIneffective}={}){
 const record={kills:0,closedSockets:0};
 const launch=(_exe,args)=>{
  record.profile=args.find(a=>a.startsWith('--user-data-dir=')).slice(16);
  if(throwSpawn)throw throwSpawn;
  const child=new EventEmitter();record.child=child;child.exitCode=null;child.signalCode=null;
  child.kill=()=>{record.kills++;if(killIneffective)return false;if(child.exitCode===null&&child.signalCode===null){child.signalCode='SIGTERM';child.emit('exit',null,'SIGTERM');child.emit('close',null,'SIGTERM');}return true;};
  if(spawnError)queueMicrotask(()=>child.emit('error',spawnError));else if(!noPort)writeFileSync(join(record.profile,'DevToolsActivePort'),'12345\n');return child;
 };
 class Socket{
  constructor(){record.socket=this;this.readyState=1;queueMicrotask(()=>socketError?this.onerror?.(socketError):this.onopen?.());}
  send(data){const message=JSON.parse(data);if(message.method==='never answered'||message.method==='Browser.close'&&hangClose)return;queueMicrotask(()=>{this.onmessage?.({data:JSON.stringify({id:message.id,...(cdpError&&message.method==='Runtime.enable'?{error:{message:'initialization failed'}}:{result:{}})})});if(message.method==='Browser.close')record.child.kill();});}
  close(){record.closedSockets++;this.readyState=3;this.onclose?.();}
 }
 const options={spawn:launch,fetch:async()=>{if(httpError)throw httpError;return {ok:true,json:async()=>[{type:'page',webSocketDebuggerUrl:'ws://127.0.0.1:12345'}]};},WebSocket:Socket,startupTimeoutMs:20,closeTimeoutMs:20};
 return {record,options};
}
for(const [name,mode]of [['spawn error',{spawnError:new Error('spawn ENOENT')}],['synchronous spawn failure',{throwSpawn:new Error('spawn failed')}],['missing debugging port',{noPort:true}],['DevTools HTTP failure',{httpError:new Error('HTTP fixture failed')}],['WebSocket failure',{socketError:new Error('socket fixture failed')}],['CDP initialization failure',{cdpError:true}]]){
 test(name+' reclaims only the profile it created',async()=>{
  const {record,options}=simulated(mode);try{await assert.rejects(startChrome(options),error=>{const expected=mode.spawnError||mode.throwSpawn||mode.httpError||mode.socketError;if(expected)assert.equal(error,expected);return true;});assert.equal(existsSync(record.profile),false);if(record.child&&!mode.spawnError)assert.ok(record.child.signalCode!==null||record.child.exitCode!==null);}finally{if(record.profile)await remove(record.profile);}
 });
}
test('unresponsive Browser.close is bounded and cleanup is idempotent',async()=>{
 const {record,options}=simulated({hangClose:true});const neighbor=mkdtempSync(join(tmpdir(),'mindstellar-formal-qa-'));let b;
 try{b=await startChrome(options);const pending=b.call('never answered');pending.catch(()=>{});const started=Date.now();await Promise.all([b.close(),b.close()]);assert.ok(Date.now()-started<5000);assert.equal(existsSync(b.profile),false);assert.equal(existsSync(neighbor),true);assert.equal(record.kills,1);await assert.rejects(pending);await b.close();await assert.rejects(b.call('Runtime.enable'),/closed/);}finally{await b?.close();await remove(neighbor);if(record.profile)await remove(record.profile);}
});
test('three real test failures in a row leave no profiles or owned Chrome processes',{timeout:90000},async()=>{
 for(let i=0;i<3;i++){let b;const error=new Error('test body failed '+i);try{await assert.rejects((async()=>{b=await startChrome();try{b.processes=await ownedProcesses(b.profile);throw error;}finally{await b.close();}})(),e=>e===error);assert.equal(existsSync(b.profile),false);assert.equal((await ownedProcesses(b.profile,b.processes)).length,0);}finally{await b?.close();if(b?.profile)await remove(b.profile);}}
});
test('real Chrome initialization failure terminates the process tree and removes profile',{timeout:60000},async()=>{
 let profile,child;const original=new Error('injected WebSocket constructor failure');
 try{await assert.rejects(startChrome({spawn:(exe,args,options)=>{profile=args.find(a=>a.startsWith('--user-data-dir=')).slice(16);return child=spawn(exe,args,options);},WebSocket:class{constructor(){throw original;}}}),e=>e===original);assert.equal(existsSync(profile),false);assert.ok(child.exitCode!==null||child.signalCode!==null);assert.equal((await ownedProcesses(profile)).length,0);}finally{child?.kill();if(profile)await remove(profile);}
});

test('failed shutdown is bounded and keeps the profile until its process can exit',async()=>{
 const {record,options}=simulated({hangClose:true,killIneffective:true});let browser;
 try{browser=await startChrome(options);const started=Date.now();await assert.rejects(browser.close(),/process did not exit/);assert.ok(Date.now()-started<5000);assert.equal(existsSync(browser.profile),true,'never delete a profile belonging to a live process');await assert.rejects(browser.close(),/process did not exit/);}finally{if(record.profile)await remove(record.profile);}
});
test('immutable startup errors preserve both the original failure and cleanup failure',async()=>{
 const original=Object.freeze(new Error('immutable HTTP failure'));const {record,options}=simulated({httpError:original,killIneffective:true});
 try{await assert.rejects(startChrome(options),error=>{assert.ok(error instanceof AggregateError);assert.equal(error.cause,original);assert.equal(error.errors[0],original);assert.match(error.errors[1].message,/process did not exit/);return true;});assert.equal(existsSync(record.profile),true);}finally{if(record.profile)await remove(record.profile);}
});
test('Windows descendants are reclaimed even when their root exits first',{skip:process.platform!=='win32',timeout:60000},async()=>{
 const {record,options}=simulated();options.startupTimeoutMs=3000;let browser,child,profile,descendant,unrelated,forced=false,verified=false;
 const childCode='setInterval(()=>{},1000)';const marker='mindstellar-lifecycle-orphan-'+randomUUID();
 const parentCode='const {spawn}=require("node:child_process"),fs=require("node:fs"),path=require("node:path");const profile=process.argv[1];const child=spawn(process.execPath,["-e",'+JSON.stringify(childCode)+','+JSON.stringify(marker)+'],{windowsHide:true,stdio:"ignore"});fs.writeFileSync(path.join(profile,"child-pid"),String(child.pid));process.send({pid:child.pid});fs.writeFileSync(path.join(profile,"DevToolsActivePort"),"12345\\n");setInterval(()=>{},1000);';
 options.spawn=(_exe,args)=>{profile=args.find(a=>a.startsWith('--user-data-dir=')).slice(16);record.profile=profile;record.child=child=spawn(process.execPath,['-e',parentCode,profile],{windowsHide:true,stdio:['ignore','ignore','ignore','ipc']});child.on('message',message=>descendant=message.pid);return child;};
 try{
  browser=await startChrome(options);descendant=Number((await readFile(join(profile,'child-pid'),'utf8')).trim());assert.ok((await ownedProcesses(profile)).includes(descendant));unrelated=spawn(process.execPath,['-e',childCode,profile],{windowsHide:true,stdio:'ignore'});
  // The simulated Browser.close kills only the real root, leaving its child alive.
  await browser.close();assert.equal(existsSync(profile),false);assert.equal((await ownedProcesses('not-a-profile',[child.pid,descendant])).length,0);assert.doesNotThrow(()=>process.kill(unrelated.pid,0),'a separate process merely mentioning the profile must survive');verified=true;
 }finally{
  try{await browser?.close();}catch{}child?.kill();if(descendant&&(await ownedProcesses(marker)).includes(descendant))try{process.kill(descendant);forced=true;}catch(error){if(error.code!=='ESRCH')throw error;}unrelated?.kill();if(profile)await remove(profile);
  if(verified)assert.equal(forced,false,'helper must reclaim the descendant without test teardown assistance');
 }
});

test('early startup root exit still reclaims its real Windows descendant',{skip:process.platform!=='win32',timeout:60000},async()=>{
 const {record,options}=simulated();options.startupTimeoutMs=3000;let child,profile,descendant;
 const childCode='setInterval(()=>{},1000)';const marker='mindstellar-lifecycle-orphan-'+randomUUID();
 const parentCode='const {spawn}=require("node:child_process");const child=spawn(process.execPath,["-e",'+JSON.stringify(childCode)+','+JSON.stringify(marker)+'],{windowsHide:true,stdio:"ignore"});process.send({pid:child.pid},()=>process.exit(1));';
 options.spawn=(_exe,args)=>{profile=args.find(a=>a.startsWith('--user-data-dir=')).slice(16);record.profile=profile;record.child=child=spawn(process.execPath,['-e',parentCode,profile],{windowsHide:true,stdio:['ignore','ignore','ignore','ipc']});child.on('message',message=>descendant=message.pid);return child;};
 try{await assert.rejects(startChrome(options),/exited before startup/);assert.equal(existsSync(profile),false);assert.ok(descendant);assert.equal((await ownedProcesses('not-a-profile',[child.pid,descendant])).length,0);}finally{
  child?.kill();if(descendant&&(await ownedProcesses(marker)).includes(descendant))try{process.kill(descendant);}catch(error){if(error.code!=='ESRCH')throw error;}if(profile)await remove(profile);
 }
});


test('Windows process snapshot tolerates slow shell startup while keeping a bounded deadline',{skip:process.platform!=='win32',timeout:15000},async()=>{
 const {record,options}=simulated();const snapshots=[];const launch=options.spawn;
 options.spawn=(...args)=>{const child=launch(...args);child.pid=2147483646;return child;};
 options.execFile=(_exe,args,execution,callback)=>{
  const script=Buffer.from(args.at(-1),'base64').toString('utf16le');snapshots.push({script,execution});
  const delay=snapshots.length===1?3100:0;
  setTimeout(()=>delay>execution.timeout?callback(Object.assign(new Error('process snapshot timed out'),{killed:true})):callback(null,'[]'),Math.min(delay,execution.timeout));
 };
 let browser;
 try{
  browser=await startChrome(options);await browser.close();
  assert.equal(existsSync(record.profile),false);assert.equal(snapshots.length,3);
  for(const {execution} of snapshots){assert.equal(execution.windowsHide,true);assert.ok(execution.timeout>3100&&execution.timeout<=15000,'shell startup and WMI must share a generous but bounded deadline');}
 }finally{try{await browser?.close();}finally{if(record.profile)await remove(record.profile);}}
});
test('Windows verified owned tree exit reclaims profile despite delayed Node exit event',{skip:process.platform!=='win32'},async()=>{
 const {record,options}=simulated({hangClose:true,killIneffective:true});const launch=options.spawn;
 options.spawn=(...args)=>{const child=launch(...args);child.pid=2147483646;return child;};
 let snapshots=0;
 options.execFile=(_exe,args,execution,callback)=>{const script=Buffer.from(args.at(-1),'base64').toString('utf16le');snapshots++;callback(null,script.includes('if($true -and')?'[]':JSON.stringify([{id:2147483646,born:'639283418327880710'}]));};
 const browser=await startChrome(options);
 try{await browser.close();assert.equal(existsSync(record.profile),false);assert.equal(record.kills,0,'never signal a stale Node PID after OS exit proof');assert.equal(snapshots,3);await browser.close();}
 finally{if(existsSync(record.profile))await remove(record.profile);}
});
test('Windows snapshot failure preserves profile without an unverified fallback kill',{skip:process.platform!=='win32'},async()=>{
 const {record,options}=simulated({hangClose:true});const launch=options.spawn;let snapshots=0;
 options.spawn=(...args)=>{const child=launch(...args);child.pid=2147483646;return child;};
 options.execFile=(_exe,args,execution,callback)=>{snapshots++;if(snapshots===1)callback(null,JSON.stringify([{id:2147483646,born:'639283418327880710'}]));else callback(Object.assign(new Error('snapshot permission denied'),{code:'EACCES'}));};
 const browser=await startChrome(options);
 try{await assert.rejects(browser.close(),/snapshot.*EACCES/);assert.equal(existsSync(record.profile),true);assert.equal(record.kills,0,'unknown Windows identity must not receive a fallback signal');}
 finally{await remove(record.profile);}
});

