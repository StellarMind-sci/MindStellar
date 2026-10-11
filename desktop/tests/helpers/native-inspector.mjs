// Test-only access to this spawned process. Never shipped as product IPC.
export async function connectNativeInspector(port,expectedPid){
 let targets;for(let i=0;i<100&&!targets;i++){try{targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();}catch{}if(!targets)await new Promise(resolve=>setTimeout(resolve,50));}
 const url=targets?.find(target=>target.webSocketDebuggerUrl)?.webSocketDebuggerUrl;if(!url)throw new Error('native_inspector_unavailable');
 const socket=new WebSocket(url);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});let sequence=0;const pending=new Map();
 socket.onmessage=({data})=>{const message=JSON.parse(data),operation=pending.get(message.id);if(!operation)return;pending.delete(message.id);clearTimeout(operation.timeout);message.error?operation.reject(new Error(JSON.stringify(message.error))):operation.resolve(message.result);};
 socket.onclose=()=>{for(const operation of pending.values()){clearTimeout(operation.timeout);operation.reject(new Error('native_inspector_closed'));}pending.clear();};
 const call=(method,params)=>new Promise((resolve,reject)=>{const id=++sequence,timeout=setTimeout(()=>{pending.delete(id);reject(new Error('native_inspector_timeout:'+method));},15000);pending.set(id,{resolve,reject,timeout});socket.send(JSON.stringify({id,method,params}));});
 const run=async expression=>{const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.text+': '+result.exceptionDetails.exception?.description);return result.result.value;};
 try{if(await run('process.pid')!==expectedPid)throw new Error('native_inspector_wrong_process');}catch(error){socket.close();throw error;}
 const main='process.mainModule.require("electron").BrowserWindow.getAllWindows()[0]';
 return {close:()=>socket.close(),
  // A fully hidden page suspends rAF between snapshots. Keep this fixture drawable,
  // but transparent, offscreen, unfocusable, absent from the taskbar and input-transparent.
  resize:async(width,height)=>{const safe=await run('(()=>{const window='+main+';window.setOpacity(0);window.setSkipTaskbar(true);window.setFocusable(false);window.setIgnoreMouseEvents(true);window.setMinimumSize(1,1);window.setContentSize('+width+','+height+');window.setPosition(-10000,-10000);window.webContents.setBackgroundThrottling(false);window.showInactive();return window.getOpacity()===0&&window.getBounds().x<=-5000&&!window.isFocused();})()');if(!safe)throw new Error('qa_window_must_remain_invisible_and_unfocused');},
  capture:async()=>{const safe=await run(main+'.getOpacity()===0&&'+main+'.getBounds().x<=-5000&&!'+main+'.isFocused()');if(!safe)throw new Error('qa_capture_revealed_window');const encoded=await run(main+'.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true}).then(image=>image.toPNG().toString("base64"))');return Buffer.from(encoded,'base64');}
 };
}
